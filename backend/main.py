from __future__ import annotations

import json
import re 
import urllib.error 
import urllib.request

import asyncio
import logging
import os
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

try:
    from backend.core.rule_engine import score_label, validate_label
    from backend.rag.statutory_rag import enrich_violations, is_rule_26_exempt
    from backend.reports.ingram_pdf import generate_ingram_pdf
    from backend.schemas import AuditResponse, ExtractedLabel
    from backend.vision.extractor import extract_label
    from backend.vision.preprocessor import preprocess_for_vision
    from backend.voice.tts_engine import generate_audio_files
except ModuleNotFoundError:
    from core.rule_engine import score_label, validate_label
    from rag.statutory_rag import enrich_violations, is_rule_26_exempt
    from reports.ingram_pdf import generate_ingram_pdf
    from schemas import AuditResponse, ExtractedLabel
    from vision.extractor import extract_label
    from vision.preprocessor import preprocess_for_vision
    from voice.tts_engine import generate_audio_files


ROOT_DIR = Path(__file__).resolve().parent
load_dotenv(ROOT_DIR / ".env")
STATIC_DIR = ROOT_DIR / "static"
(STATIC_DIR / "audio").mkdir(parents=True, exist_ok=True)
(STATIC_DIR / "reports").mkdir(parents=True, exist_ok=True)

app = FastAPI(title="SatyaLabel Compliance Auditor")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
origins = [origin.strip() for origin in os.environ.get("CORS_ORIGINS", "*").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_credentials=origins != ["*"],
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
logger = logging.getLogger(__name__)


@app.get("/health")
@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "satyalabel"}


VIOLATION_TE = {
    "EXPIRED_PRODUCT": "గడువు ముగిసిన ఉత్పత్తి",
    "UNIT_PRICE_MISMATCH": "యూనిట్ ధరలో తేడా",
    "MISSING_MRP": "MRP ముద్రించబడలేదు",
    "MISSING_NET_QTY": "నికర పరిమాణం లేదు",
    "MISSING_EXPIRY": "గడువు తేదీ లేదు",
    "MISSING_CUSTOMER_CARE": "కస్టమర్ కేర్ వివరాలు లేవు",
    "INVALID_FSSAI": "చెల్లని FSSAI లైసెన్స్ నంబర్",
}

VIOLATION_HI = {
    "EXPIRED_PRODUCT": "उत्पाद की समाप्ति तिथि निकल चुकी है",
    "UNIT_PRICE_MISMATCH": "यूनिट मूल्य में अंतर है",
    "MISSING_MRP": "MRP अंकित नहीं है",
    "MISSING_NET_QTY": "शुद्ध मात्रा दर्ज नहीं है",
    "MISSING_EXPIRY": "समाप्ति तिथि गायब है",
    "MISSING_CUSTOMER_CARE": "कस्टमर केयर विवरण नहीं है",
    "INVALID_FSSAI": "अमान्य FSSAI लाइसेंस नंबर",
}


def _summary(score: int, risk: str, violations: list, language: str) -> str:
    if language == "te":
        if not violations:
            return f"లేబుల్ తనిఖీ పూర్తయింది. అనుసరణ స్కోరు 100 కి {score}. ఎటువంటి ఉల్లంఘనలు లేవు, ఈ ప్యాకెట్ సురక్షితంగా ఉంది."
        issues = ", ".join(VIOLATION_TE.get(v.code, v.title) for v in violations)
        return f"హెచ్చరిక! అనుసరణ స్కోరు 100 కి {score}. గుర్తించిన లోపాలు: {issues}. కొనుగోలు చేసే ముందు జాగ్రత్త వహించండి."
    if language == "hi":
        if not violations:
            return f"लेबल जांच पूरी हुई। अनुपालन स्कोर 100 में से {score} है। कोई उल्लंघन नहीं पाया गया, यह पैकेट सुरक्षित है।"
        issues = ", ".join(VIOLATION_HI.get(v.code, v.title) for v in violations)
        return f"सावधान! अनुपालन स्कोर 100 में से {score} है। पाए गए उल्लंघन: {issues}। खरीदने से पहले जांच करें।"
    if not violations:
        return f"Label review complete. Compliance score {score}/100 ({risk}). All Legal Metrology and FSSAI checks passed."
    issues = "; ".join(v.title for v in violations)
    return f"Compliance score {score}/100 ({risk}). Issues flagged: {issues}."



from pydantic import BaseModel as _SpeakBaseModel

class _SpeakRequest(_SpeakBaseModel):
    text: str
    language: str = "te"

@app.post("/api/speak")
async def speak_answer(payload: _SpeakRequest) -> dict[str, str | None]:
    from backend.voice.tts_engine import _make_one
    lang = payload.language if payload.language in {"en", "te", "hi"} else "te"
    fname = f"qa-{uuid.uuid4().hex[:12]}-{lang}.mp3"
    saved = await _make_one(payload.text[:400], lang, fname)
    return {"audio_url": f"/static/audio/{saved}" if saved else None}

@app.post("/api/audit", response_model=AuditResponse)
async def audit_label(front_image: UploadFile = File(...), back_image: UploadFile | None = File(None)) -> AuditResponse:
    front_bytes = await front_image.read()
    if not front_bytes:
        raise HTTPException(status_code=400, detail="Front label image is empty")
    back_bytes = await back_image.read() if back_image else None
    if back_image and not back_bytes:
        back_bytes = None

    processed_front = preprocess_for_vision(front_bytes)
    processed_back = preprocess_for_vision(back_bytes) if back_bytes else None
    extracted, extraction_mode = await asyncio.to_thread(extract_label, processed_front, processed_back)
    exempt = is_rule_26_exempt(extracted)
    violations = enrich_violations(validate_label(extracted, rule_26_exempt=exempt), extracted)
    score, risk = score_label(violations)
    audit_id = uuid.uuid4().hex
    response = AuditResponse(
        compliance_score=score,
        risk_level=risk,
        extracted_fields=extracted,
        violations=violations,
        summary_en=_summary(score, risk.value, violations, "en"),
        summary_te=_summary(score, risk.value, violations, "te"),
        summary_hi=_summary(score, risk.value, violations, "hi"),
        extraction_mode=extraction_mode,
    )
    audio_files = await generate_audio_files(response.summary_te, response.summary_hi, audit_id, response.summary_en)
    response.audio_url = {language: (f"/static/audio/{filename}" if filename else None) for language, filename in audio_files.items()}
    response.pdf_url = f"/static/reports/{generate_ingram_pdf(response, audit_id)}"
    return response


class _BarcodeRequest(_SpeakBaseModel):
    barcode: str

def _parse_quantity(qty_text: str | None) -> tuple[float | None, str | None]:
    if not qty_text:
        return None, None
    match = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", qty_text)
    if not match:
        return None, None
    return float(match.group(1)), match.group(2).lower()

def _fetch_open_food_facts(barcode: str) -> ExtractedLabel | None:
    url = (
        f"https://world.openfoodfacts.org/api/v2/product/{barcode}"
        "?fields=code,product_name,product_name_en,brands,quantity,ingredients_text"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "SatyaLabel/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            print(f"[OFF v2] barcode={barcode} status={resp.status}")
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        print(f"[OFF v2] barcode={barcode} HTTP error={exc.code}: {exc.reason}")
        return None
    except Exception as exc:
        print(f"[OFF v2] barcode={barcode} request error: {exc}")
        return None

    if payload.get("status") != 1 or not payload.get("product"):
        print(f"[OFF v2] barcode={barcode} not found in Open Food Facts")
        return None

    product = payload["product"]
    qty_val, qty_unit = _parse_quantity(product.get("quantity"))
    return ExtractedLabel(
        product_name=product.get("product_name_en") or product.get("product_name"),
        net_qty_value=qty_val,
        net_qty_unit=qty_unit,
        manufacturer=product.get("brands"),
        confidence=0.8,
    )

@app.post("/api/audit/barcode", response_model=AuditResponse)
async def audit_barcode(payload: _BarcodeRequest) -> AuditResponse:
    barcode = payload.barcode.strip()
    if not barcode:
        raise HTTPException(status_code=400, detail="Barcode is required")

    products_path = ROOT_DIR / "data" / "products.json"
    extracted: ExtractedLabel | None = None
    extraction_mode = ""

    if products_path.exists():
        products_data = json.loads(products_path.read_text(encoding="utf-8"))
        if barcode in products_data:
            item = products_data[barcode]
            extracted = ExtractedLabel(
                product_name=item.get("product_name"),
                mrp=item.get("mrp"),
                net_qty_value=item.get("net_qty_value"),
                net_qty_unit=item.get("net_qty_unit"),
                printed_unit_price=item.get("printed_unit_price", item.get("unit_price")),
                mfg_date=item.get("mfg_date"),
                exp_date=item.get("exp_date"),
                best_before_days=item.get("best_before_days"),
                batch_no=item.get("batch_no", item.get("lot_no")),
                fssai_no=item.get("fssai_no"),
                manufacturer=item.get("manufacturer"),
                customer_care=item.get("customer_care"),
                confidence=item.get("confidence", 1.0),
            )
            extraction_mode = "barcode_dataset"

    if extracted is None:
        extracted = await asyncio.to_thread(_fetch_open_food_facts, barcode)
        if extracted is None:
            raise HTTPException(
                status_code=404,
                detail="Barcode not found in dataset or Open Food Facts",
            )
        extraction_mode = "open_food_facts"

    exempt = is_rule_26_exempt(extracted)
    violations = enrich_violations(validate_label(extracted, rule_26_exempt=exempt), extracted)
    score, risk = score_label(violations)
    audit_id = uuid.uuid4().hex
    response = AuditResponse(
        compliance_score=score,
        risk_level=risk,
        extracted_fields=extracted,
        violations=violations,
        summary_en=_summary(score, risk.value, violations, "en"),
        summary_te=_summary(score, risk.value, violations, "te"),
        summary_hi=_summary(score, risk.value, violations, "hi"),
        extraction_mode=extraction_mode,
    )
    audio_files = await generate_audio_files(
        response.summary_te, response.summary_hi, audit_id, response.summary_en
    )
    response.audio_url = {
        language: (f"/static/audio/{filename}" if filename else None)
        for language, filename in audio_files.items()
    }
    response.pdf_url = f"/static/reports/{generate_ingram_pdf(response, audit_id)}"
    return response
