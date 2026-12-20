import sqlite3
from types import SimpleNamespace
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from backend import auth
from backend import main as main_module
from backend.main import app
from backend.schemas import ExtractedLabel
from backend.voice import tts_engine


def _login(client, username):
    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": auth.demo_password(username)},
    )
    assert response.status_code == 200
    body = response.json()
    assert "password" not in body
    assert "password_hash" not in body
    return body


def test_role_access_and_sqlite_audit_logs(tmp_path, monkeypatch):
    database_path = Path(auth.DATABASE_PATH)
    monkeypatch.setattr(auth, "DATABASE_PATH", database_path)

    with TestClient(app) as client:
        consumer = _login(client, "consumer")
        inspector = _login(client, "inspector")
        admin = _login(client, "admin")

        consumer_headers = {"Authorization": f"Bearer {consumer['access_token']}"}
        inspector_headers = {"Authorization": f"Bearer {inspector['access_token']}"}
        admin_headers = {"Authorization": f"Bearer {admin['access_token']}"}

        for path in (
            "/api/auth/me",
            "/api/audit/barcode",
            "/api/chat",
            "/api/speak",
            "/api/dashboard/summary",
            "/api/dashboard/export/csv",
            "/api/dashboard/export/pdf",
            "/api/audit/session/start",
            "/api/admin/audit-logs",
        ):
            assert client.get(path).status_code == 401, path
        assert client.get(
            "/api/auth/me",
            headers={"Authorization": "Bearer malformed"},
        ).status_code == 401
        expired = auth.jwt.encode(
            {"sub": "consumer", "exp": datetime.now(timezone.utc) - timedelta(minutes=1)},
            auth.JWT_SECRET,
            algorithm=auth.JWT_ALGORITHM,
        )
        assert client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {expired}"},
        ).status_code == 401

        assert client.get("/api/auth/me", headers=consumer_headers).json() == {
            "username": "consumer",
            "role": "consumer",
        }
        assert client.post(
            "/api/audit/barcode",
            headers=consumer_headers,
            json={"barcode": ""},
        ).status_code == 422
        assert client.post(
            "/api/audit/barcode",
            headers=consumer_headers,
            json={"barcode": "123456789012345"},
        ).status_code == 422
        assert client.post(
            "/api/chat",
            headers=consumer_headers,
            json={"question": " "},
        ).status_code == 422
        assert client.post(
            "/api/chat",
            headers=consumer_headers,
            json={"question": "x" * 2001},
        ).status_code == 422
        assert client.post(
            "/api/auth/login",
            json={"username": "", "password": "short"},
        ).status_code == 422
        assert client.post(
            "/api/auth/login",
            json={"username": "consumer", "password": "é" * 40},
        ).status_code == 422

        assert client.get(
            "/api/admin/audit-logs",
            headers=consumer_headers,
        ).status_code == 403
        assert client.get(
            "/api/admin/audit-logs",
            headers=inspector_headers,
        ).status_code == 403
        assert client.get(
            "/api/dashboard/summary",
            headers=consumer_headers,
        ).status_code == 403
        assert client.get(
            "/api/dashboard/summary",
            headers=inspector_headers,
        ).status_code == 200
        assert client.get(
            "/api/dashboard/export/csv",
            headers=consumer_headers,
        ).status_code == 403
        assert client.get(
            "/api/dashboard/export/pdf",
            headers=consumer_headers,
        ).status_code == 403
        assert client.post(
            "/api/audit/session/start",
            headers=consumer_headers,
            json={"name": "Consumer batch"},
        ).status_code == 403
        session_response = client.post(
            "/api/audit/session/start",
            headers=inspector_headers,
            json={"name": "Inspector batch"},
        )
        assert session_response.status_code == 200
        assert session_response.json()["session_id"]
        csv_export = client.get("/api/dashboard/export/csv", headers=inspector_headers)
        assert csv_export.status_code == 200
        assert "text/csv" in csv_export.headers["content-type"]
        assert "csv_exported" in csv_export.text
        pdf_export = client.get("/api/dashboard/export/pdf", headers=inspector_headers)
        assert pdf_export.status_code == 200
        assert pdf_export.content.startswith(b"%PDF-")
        admin_response = client.get("/api/admin/audit-logs", headers=admin_headers)
        assert admin_response.status_code == 200
        assert len(admin_response.json()["audit_logs"]) >= 3

        export_response = client.post(
            "/api/audit/export/csv",
            headers=consumer_headers,
            json={"audit_id": "a" * 32},
        )
        assert export_response.status_code == 200
        assert client.post(
            "/api/audit/export/csv",
            headers=inspector_headers,
            json={"audit_id": "a" * 32},
        ).status_code == 200

        monkeypatch.setattr(main_module, "preprocess_for_vision", lambda image: image)
        monkeypatch.setattr(
            main_module,
            "extract_label",
            lambda _front, _back: (
                ExtractedLabel(
                    product_name="Test product",
                    mrp=20,
                    net_qty_value=50,
                    net_qty_unit="g",
                    exp_date="31/12/2030",
                    fssai_no="10012031000164",
                    customer_care="1800-425-4444",
                ),
                "test",
            ),
        )

        async def no_audio(*_args):
            return {"te": None, "hi": None, "en": None}

        monkeypatch.setattr(main_module, "generate_audio_files", no_audio)
        reports_dir = tmp_path / "static" / "reports"
        reports_dir.mkdir(parents=True, exist_ok=True)
        monkeypatch.setattr(main_module, "STATIC_DIR", tmp_path / "static")

        def create_test_pdf(_audit, audit_id):
            filename = f"{audit_id}-ingram-grievance.pdf"
            (reports_dir / filename).write_bytes(b"%PDF-1.4 test")
            return filename

        monkeypatch.setattr(main_module, "generate_ingram_pdf", create_test_pdf)
        audit_response = client.post(
            "/api/audit",
            headers=consumer_headers,
            files={"front_image": ("label.jpg", b"\xff\xd8\xfftest", "image/jpeg")},
        )
        assert audit_response.status_code == 200
        assert audit_response.json()["audit_id"]
        invalid_image = client.post(
            "/api/audit",
            headers=consumer_headers,
            files={"front_image": ("label.txt", b"not an image", "text/plain")},
        )
        assert invalid_image.status_code == 400
        oversized_image = client.post(
            "/api/audit",
            headers=consumer_headers,
            files={
                "front_image": (
                    "label.jpg",
                    b"\xff\xd8\xff" + b"x" * (10 * 1024 * 1024),
                    "image/jpeg",
                )
            },
        )
        assert oversized_image.status_code == 413
        pdf_response = client.get(
            audit_response.json()["pdf_url"],
            headers=consumer_headers,
        )
        assert pdf_response.status_code == 200
        me_response = client.get("/api/auth/me", headers=admin_headers)
        assert me_response.status_code == 200
        assert "password_hash" not in me_response.text
        assert auth.JWT_SECRET not in me_response.text
        logs_response = client.get("/api/admin/audit-logs", headers=admin_headers)
        assert logs_response.status_code == 200
        assert "password_hash" not in logs_response.text
        assert auth.JWT_SECRET not in logs_response.text
        filtered_logs = client.get(
            "/api/admin/audit-logs?role=inspector&action=csv_exported&limit=1",
            headers=admin_headers,
        )
        assert filtered_logs.status_code == 200
        assert len(filtered_logs.json()["audit_logs"]) == 1
        assert filtered_logs.json()["audit_logs"][0]["role"] == "inspector"
        assert filtered_logs.json()["audit_logs"][0]["action"] == "csv_exported"
        assert client.get(
            "/api/admin/audit-logs?limit=501",
            headers=admin_headers,
        ).status_code == 422
        assert client.get(
            "/api/admin/audit-logs?action=unknown",
            headers=admin_headers,
        ).status_code == 422
        all_logs = client.get("/api/admin/audit-logs?limit=500", headers=admin_headers).json()["audit_logs"]
        assert [
            (row["created_at"], row["id"]) for row in all_logs
        ] == sorted(
            ((row["created_at"], row["id"]) for row in all_logs),
            reverse=True,
        )

    with sqlite3.connect(database_path) as connection:
        users = connection.execute(
            "SELECT username, role, password_hash FROM users ORDER BY username"
        ).fetchall()
        user_roles = {(row[0], row[1]) for row in users}
        assert {("admin", "admin"), ("consumer", "consumer"), ("inspector", "inspector")} <= user_roles
        assert all(row[2].startswith("$2") for row in users)
        audit_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(audit_logs)").fetchall()
        }
        assert {"id", "username", "role", "action", "details", "created_at"} <= audit_columns
        audit_actions = {
            row[0]
            for row in connection.execute("SELECT action FROM audit_logs").fetchall()
        }
        assert {
            "login",
            "csv_exported",
            "pdf_exported",
            "session_started",
            "audit_created",
        }.issubset(audit_actions)
        timestamps = connection.execute(
            "SELECT created_at FROM audit_logs ORDER BY id DESC LIMIT 10"
        ).fetchall()
        assert all(
            datetime.fromisoformat(row[0]).utcoffset() == timedelta(0)
            for row in timestamps
        )
        logged_details = " ".join(
            row[0]
            for row in connection.execute("SELECT details FROM audit_logs").fetchall()
        )
        assert all(auth.demo_password(username) not in logged_details for username in ("consumer", "inspector", "admin"))
        assert auth.JWT_SECRET not in logged_details
        assert all(row[2] not in logs_response.text for row in users)
        assert auth.JWT_SECRET not in logs_response.text


def test_login_rate_limit_returns_429(tmp_path, monkeypatch):
    monkeypatch.setattr(auth, "DATABASE_PATH", tmp_path / "ratelimit.db")
    client = TestClient(app, client=("198.51.100.77", 12345))
    with client:
        responses = [
            client.post(
                "/api/auth/login",
                json={"username": "consumer", "password": auth.demo_password("consumer")},
            )
            for _ in range(6)
        ]
    assert [response.status_code for response in responses[:5]] == [200] * 5
    assert responses[5].status_code == 429
    assert responses[5].json() == {
        "detail": "Too many requests. Please wait and try again."
    }


def test_preflight_and_consumer_assistant_routes_are_public(monkeypatch):
    class FakeModels:
        @staticmethod
        def generate_content(*, model, contents):
            assert model == "gemini-3.5-flash-lite"
            assert "Consumer question:" in contents
            return SimpleNamespace(text="Check the package declaration.")

    monkeypatch.setenv("GEMINI_API_KEY", "test-api-key")
    monkeypatch.setattr(
        main_module.genai,
        "Client",
        lambda api_key: SimpleNamespace(models=FakeModels()),
    )

    async def no_audio(_text, _language, _filename):
        return None

    monkeypatch.setattr(tts_engine, "_make_one", no_audio)

    with TestClient(app, client=("198.51.100.91", 12345)) as client:
        origin = (
            "http://localhost:3000"
            if main_module.origins == ["*"]
            else main_module.origins[0]
        )
        for path in ("/api/chat", "/api/dashboard/summary", "/api/admin/audit-logs"):
            response = client.options(
                path,
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            assert response.status_code == 200
            assert response.headers["access-control-allow-origin"] in {origin, "*"}
            assert "POST" in response.headers["access-control-allow-methods"]

        chat_response = client.post(
            "/api/chat",
            json={"question": "How do I check an FSSAI number?"},
        )
        assert chat_response.status_code == 200
        assert chat_response.json()["reply"] == "Check the package declaration."

        speak_response = client.post(
            "/api/speak",
            json={"text": "Check the package declaration.", "language": "en"},
        )
        assert speak_response.status_code == 200
        assert speak_response.json() == {"audio_url": None}

        assert client.get("/api/dashboard/summary").status_code == 401
        assert client.get("/api/admin/audit-logs").status_code == 401
