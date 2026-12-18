from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT_DIR = Path(__file__).resolve().parent
load_dotenv(ROOT_DIR.parent / ".env")
load_dotenv(ROOT_DIR / ".env")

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

STATIC_DIR = ROOT_DIR / "static"
PRODUCTS_DB_PATH = ROOT_DIR / "data" / "products.json"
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


def _load_products_db() -> dict:
    if not PRODUCTS_DB_PATH.exists():
        return {}
    with open(PRODUCTS_DB_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _fetch_open_food_facts_product(code: str) -> dict | None:
    fields = "code,product_name,product_name_en,brands,quantity,ingredients_text"
    url = (
        f"https://world.openfoodfacts.org/api/v2/product/"
        f"{urllib.parse.quote(code, safe='')}?fields={fields}"
    )
    request = urllib.request.Request(url, headers={"User-Agent": "SatyaLabel/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            print(f"Open Food Facts HTTP {response.status}", flush=True)
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        print(f"Open Food Facts HTTP {error.code}: {error.reason}", flush=True)
        if error.code == 404:
            return None
        raise HTTPException(status_code=502, detail="Open Food Facts lookup failed.") from error
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as error:
        print(f"Open Food Facts lookup error: {error}", flush=True)
        raise HTTPException(status_code=502, detail="Open Food Facts lookup failed.") from error

    if not isinstance(data, dict) or data.get("status") != 1:
        api_error = (
            data.get("status_verbose") or data.get("error")
            if isinstance(data, dict)
            else "invalid response"
        )
        print(
            f"Open Food Facts returned no product (API status: "
            f"{data.get('status') if isinstance(data, dict) else 'invalid response'}; error: {api_error or 'not found'})",
            flush=True,
        )
        return None
    product = data.get("product")
    if not isinstance(product, dict):
        raise HTTPException(status_code=502, detail="Open Food Facts returned an invalid product.")
    return product


def _parse_product_quantity(quantity: str | None) -> tuple[float | None, str | None]:
    if not isinstance(quantity, str) or not quantity:
        return None, None
    match = re.match(r"\s*(\d+(?:[.,]\d+)?)\s*([^\d\s]+)?", quantity)
    if not match:
        return None, None
    value = float(match.group(1).replace(",", "."))
    unit = match.group(2)
    return value, unit


def _normalize_date(value: str | None) -> str | None:
    if not value:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y"):
        try:
            return datetime.strptime(value.strip(), fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return value


class _SpeakRequest(BaseModel):
    text: str
    language: str = "te"


class BarcodeRequest(BaseModel):
    barcode: str


@app.post("/api/speak")
async def speak_answer(payload: _SpeakRequest) -> dict[str, str | None]:
    try:
        from backend.voice.tts_engine import _make_one
    except ModuleNotFoundError:
        from voice.tts_engine import _make_one
    lang = payload.language if payload.language in {"en", "te", "hi"} else "te"
    fname = f"qa-{uuid.uuid4().hex[:12]}-{lang}.mp3"
    saved = await _make_one(payload.text[:400], lang, fname)
    return {"audio_url": f"/static/audio/{saved}" if saved else None}


@app.post("/api/audit/barcode", response_model=AuditResponse)
async def audit_by_barcode(payload: BarcodeRequest) -> AuditResponse:
    code = payload.barcode.strip()
    products = _load_products_db()

    extraction_mode = "barcode_dataset"
    if code in products:
        record = products[code]
    else:
        product = await asyncio.to_thread(_fetch_open_food_facts_product, code)
        if product is None:
            raise HTTPException(
                status_code=404,
                detail="Barcode not found in dataset or Open Food Facts",
            )
        net_qty_value, net_qty_unit = _parse_product_quantity(product.get("quantity"))
        record = {
            "product_name": product.get("product_name") or product.get("product_name_en"),
            "manufacturer": product.get("brands"),
            "net_qty_value": net_qty_value,
            "net_qty_unit": net_qty_unit,
        }
        extraction_mode = "open_food_facts"

    if not isinstance(record, dict):
        raise HTTPException(
            status_code=500,
            detail="Product record in SatyaLabel dataset is invalid.",
        )

    extracted = ExtractedLabel(
        product_name=record.get("product_name"),
        mrp=record.get("mrp"),
        net_qty_value=record.get("net_qty_value"),
        net_qty_unit=record.get("net_qty_unit"),
        printed_unit_price=record.get("printed_unit_price", record.get("unit_price")),
        mfg_date=_normalize_date(record.get("mfg_date") or record.get("pkd_date")),
        exp_date=_normalize_date(record.get("exp_date") or record.get("use_by_date")),
        batch_no=record.get("batch_no") or record.get("lot_no"),
        fssai_no=record.get("fssai_no") or record.get("fssai"),
        manufacturer=record.get("manufacturer"),
        customer_care=record.get("customer_care"),
        confidence=record.get("confidence", 0.8 if extraction_mode == "open_food_facts" else 1.0),
    )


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
