from __future__ import annotations

import logging
import os
import time
from typing import Optional

from google import genai
from google.genai import types

try:
    from backend.schemas import ExtractedLabel
except ModuleNotFoundError:
    from schemas import ExtractedLabel

logger = logging.getLogger(__name__)


def _fallback_label() -> ExtractedLabel:
    return ExtractedLabel(product_name="Label image needs review", confidence=0)


def _client() -> Optional[genai.Client]:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return None
    return genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=30_000))


def _call_model(client: genai.Client, model: str, front_image: bytes, back_image: Optional[bytes]) -> ExtractedLabel:
    contents: list[object] = [
        """You are extracting an Indian packaged commodity label for a Legal Metrology & FSSAI compliance audit.
Return only structured JSON matching the schema. Read only text visibly present.
Do not guess missing values: use null.
- Keep mfg_date and exp_date as printed on the package (e.g., 24/04/2023 or Apr 2025).
- If expiry is written as 'Best Before X days/months/years from manufacture', set exp_date to null and convert the duration into integer days in best_before_days (e.g., 90 days -> 90, 6 months -> 180, 1 year -> 365).
- Extract MRP and printed_unit_price as numbers without currency symbols.
- Separate net_qty_value from net_qty_unit (e.g., 250 and 'g').
- Extract batch_no, manufacturer name/address, customer_care phone/email, and fssai_no exactly as printed.""",
        types.Part.from_bytes(data=front_image, mime_type="image/jpeg"),
    ]
    if back_image:
        contents.extend([
            "The next image is the BACK label. Combine it with the front image.",
            types.Part.from_bytes(data=back_image, mime_type="image/jpeg"),
        ])
    response = client.models.generate_content(
        model=model,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ExtractedLabel,
            temperature=0,
        ),
    )
    parsed = getattr(response, "parsed", None)
    if parsed is not None:
        return ExtractedLabel.model_validate(parsed)
    if not response.text:
        raise ValueError("Gemini returned an empty extraction")
    return ExtractedLabel.model_validate_json(response.text)


def extract_label(front_image: bytes, back_image: Optional[bytes] = None) -> tuple[ExtractedLabel, str]:
    """Extract a label with Gemini, retrying on transient 503/429 spikes with fallback model."""
    client = _client()
    if client is None:
        return _fallback_label(), "fallback"

    primary = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
    candidates = [primary, "gemini-2.5-flash"] if primary != "gemini-2.5-flash" else [primary]

    for idx, model_name in enumerate(candidates):
        try:
            return _call_model(client, model_name, front_image, back_image), "gemini"
        except Exception as exc:
            logger.warning("Gemini extraction failed on %s: %s", model_name, exc)
            if idx < len(candidates) - 1:
                time.sleep(1.0)
    return _fallback_label(), "fallback"
