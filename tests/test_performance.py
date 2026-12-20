from time import perf_counter

import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.mark.parametrize("path", ["/health", "/api/health"])
def test_health_endpoint_latency(path):
    target_seconds = 1.0
    with TestClient(app) as client:
        for _ in range(5):
            started_at = perf_counter()
            response = client.get(path)
            elapsed = perf_counter() - started_at

            assert response.status_code == 200
            assert response.json()["status"] == "ok"
            assert elapsed < target_seconds, (
                f"{path} took {elapsed:.3f}s; expected under {target_seconds:.1f}s"
            )
