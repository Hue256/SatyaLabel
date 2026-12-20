from fastapi.testclient import TestClient

from backend import auth
from backend import main as main_module
from backend.main import app
from backend.voice import tts_engine


def test_chat_and_speech_preserve_selected_language(monkeypatch):
    observed_prompts = []
    spoken_languages = []

    class FakeModels:
        def generate_content(self, *, model, contents):
            observed_prompts.append(contents)
            return type("Response", (), {"text": "Test reply"})()

    class FakeClient:
        def __init__(self, *, api_key):
            assert api_key == "test-key"
            self.models = FakeModels()

    async def fake_make_one(text, language, filename):
        spoken_languages.append(language)
        return filename

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(main_module.genai, "Client", FakeClient)
    monkeypatch.setattr(tts_engine, "_make_one", fake_make_one)

    with TestClient(app) as client:
        login = client.post(
            "/api/auth/login",
            json={
                "username": "consumer",
                "password": auth.demo_password("consumer"),
            },
        )
        assert login.status_code == 200
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        for language, response_language in (
            ("en", "English"),
            ("te", "Telugu"),
            ("hi", "Hindi"),
        ):
            chat_response = client.post(
                "/api/chat",
                headers=headers,
                json={"question": "What does this label mean?", "language": language},
            )
            assert chat_response.status_code == 200
            assert chat_response.json() == {"reply": "Test reply"}
            assert f"answer only in {response_language}" in observed_prompts[-1]

            speak_response = client.post(
                "/api/speak",
                headers=headers,
                json={"text": "Test speech", "language": language},
            )
            assert speak_response.status_code == 200
            assert speak_response.json()["audio_url"].endswith(f"-{language}.mp3")

    assert spoken_languages == ["en", "te", "hi"]
