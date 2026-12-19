from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class RiskLevel(str, Enum):
    GREEN = "GREEN"
    AMBER = "AMBER"
    RED = "RED"


class ExtractedLabel(BaseModel):
    product_name: Optional[str] = None
    mrp: Optional[float] = Field(default=None, ge=0)
    net_qty_value: Optional[float] = Field(default=None, ge=0)
    net_qty_unit: Optional[str] = None
    printed_unit_price: Optional[float] = Field(default=None, ge=0)
    mfg_date: Optional[str] = None
    exp_date: Optional[str] = None
    best_before_days: Optional[int] = Field(default=None, ge=1)
    batch_no: Optional[str] = None
    fssai_no: Optional[str] = None
    manufacturer: Optional[str] = None
    customer_care: Optional[str] = None
    confidence: float = Field(default=0, ge=0, le=1)


class ViolationItem(BaseModel):
    code: str
    severity: RiskLevel
    title: str
    citation: str
    explanation: str
    remediation: str


class AuditResponse(BaseModel):
    audit_id: Optional[str] = None
    compliance_score: int = Field(ge=0, le=100)
    risk_level: RiskLevel
    extracted_fields: ExtractedLabel
    violations: list[ViolationItem] = Field(default_factory=list)
    summary_en: str
    summary_te: str
    summary_hi: str
    audio_url: dict[str, Optional[str]] = Field(default_factory=dict)
    pdf_url: Optional[str] = None
    extraction_mode: str = "gemini"