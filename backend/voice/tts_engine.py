from __future__ import annotations

import asyncio
import logging
import re
from pathlib import Path

logger = logging.getLogger(__name__)
VOICE_DIR = Path(__file__).resolve().parents[1] / "static" / "audio"
VOICE_DIR.mkdir(parents=True, exist_ok=True)


def _safe_name(value: str) -> str:
    return re.sub(r"[^a-z0-9_-]", "", value.lower()) or "verdict"


async def _edge_tts(text: str, language: str, output: Path) -> None:
    import edge_tts

    voices = {
        "en": "en-IN-NeerjaNeural",
        "te": "te-IN-ShrutiNeural",
        "hi": "hi-IN-SwaraNeural",
    }
    await edge_tts.Communicate(text, voices.get(language, "en-IN-NeerjaNeural")).save(str(output))


def _gtts(text: str, language: str, output: Path) -> None:
    from gtts import gTTS

    gTTS(text=text, lang=language).save(str(output))


async def _make_one(text: str, language: str, filename: str) -> str | None:
    output = VOICE_DIR / filename
    try:
        await _edge_tts(text, language, output)
    except Exception as exc:
        logger.info("edge-tts unavailable for %s; using gTTS fallback: %s", language, exc)
        try:
            await asyncio.to_thread(_gtts, text, language, output)
        except Exception as fallback_exc:
            logger.warning("Audio generation failed for %s: %s", language, fallback_exc)
            return None
    return filename


async def generate_audio_files(summary_te: str, summary_hi: str, audit_id: str, summary_en: str = "") -> dict[str, str | None]:
    tasks = [
        _make_one(summary_te, "te", f"{_safe_name(audit_id)}-te.mp3"),
        _make_one(summary_hi, "hi", f"{_safe_name(audit_id)}-hi.mp3"),
    ]
    if summary_en:
        tasks.append(_make_one(summary_en, "en", f"{_safe_name(audit_id)}-en.mp3"))
    results = await asyncio.gather(*tasks)
    return {
        "te": results[0],
        "hi": results[1],
        "en": results[2] if summary_en else None,
    }