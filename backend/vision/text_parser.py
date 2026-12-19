from __future__ import annotations

import re

try:
    from backend.schemas import ExtractedLabel
except ModuleNotFoundError:
    from schemas import ExtractedLabel


_MRP_RE = re.compile(
    r"\b(?:M\s*\.?\s*R\s*\.?\s*P\s*\.?|"
    r"Maximum\s+Retail\s+Price(?:\s*\(\s*MRP\s*\))?)"
    r"\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*[:\-]?\s*"
    r"([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
    re.IGNORECASE,
)
_QUANTITY_RE = re.compile(
    r"\bnet\s*(?:wt\.?|weight|qty\.?|quantity|content)\s*[:\-]?\s*"
    r"([0-9][0-9,]*(?:\.[0-9]+)?)\s*"
    r"(kg|kgs|kilograms?|g|gm|gms|grams?|ml|millilit(?:er|re)s?|"
    r"l|ltr|lit(?:er|re)s?)\b",
    re.IGNORECASE,
)
_DATE_TOKEN = (
    r"(?:\d{1,2}\s*(?:[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}|[A-Za-z]{3}\s*\d{2,4})"
    r"|[A-Za-z]{3,9}\s+\d{4})"
)
_EXPIRY_RE = re.compile(
    rf"\b(?:use\s*by|best\s*before|expiry|exp\.?)\s*(?:date)?\s*[:\-]?\s*"
    rf"({_DATE_TOKEN})",
    re.IGNORECASE,
)
_FSSAI_RE = re.compile(r"\bFSSAI\b[^\d]{0,32}((?:\d[\s-]*){14})", re.IGNORECASE)
_CUSTOMER_CARE_RE = re.compile(
    r"^\s*(?:consumer|customer)\s*care\s*[:\-]\s*(.+?)\s*$",
    re.IGNORECASE | re.MULTILINE,
)


def _canonical_unit(unit: str) -> str:
    normalized = unit.lower()
    if normalized in {"kg", "kgs", "kilogram", "kilograms"}:
        return "kg"
    if normalized in {"g", "gm", "gms", "gram", "grams"}:
        return "g"
    if normalized in {"ml", "milliliter", "milliliters", "millilitre", "millilitres"}:
        return "ml"
    return "L"


def parse_label_text(raw_ocr_text: str) -> ExtractedLabel:
    """Extract common declarations from OCR text without guessing absent fields."""
    if not isinstance(raw_ocr_text, str):
        raise TypeError("raw_ocr_text must be a string")

    mrp_match = _MRP_RE.search(raw_ocr_text)
    quantity_match = _QUANTITY_RE.search(raw_ocr_text)
    expiry_match = _EXPIRY_RE.search(raw_ocr_text)
    fssai_match = _FSSAI_RE.search(raw_ocr_text)
    customer_care_match = _CUSTOMER_CARE_RE.search(raw_ocr_text)
    product_name = next(
        (line.strip() for line in raw_ocr_text.splitlines() if line.strip()),
        None,
    )

    return ExtractedLabel(
        product_name=product_name,
        mrp=float(mrp_match.group(1).replace(",", "")) if mrp_match else None,
        net_qty_value=(
            float(quantity_match.group(1).replace(",", "")) if quantity_match else None
        ),
        net_qty_unit=_canonical_unit(quantity_match.group(2)) if quantity_match else None,
        exp_date=expiry_match.group(1).strip() if expiry_match else None,
        fssai_no=(
            re.sub(r"\D", "", fssai_match.group(1)) if fssai_match else None
        ),
        customer_care=customer_care_match.group(1) if customer_care_match else None,
    )
