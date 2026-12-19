from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from typing import Optional

try:
    from backend.schemas import ExtractedLabel, RiskLevel, ViolationItem
except ModuleNotFoundError:
    from schemas import ExtractedLabel, RiskLevel, ViolationItem


DATE_FORMATS = (
    "%d/%m/%Y", "%d/%m/%y",
    "%d-%m-%Y", "%d-%m-%y",
    "%d%b%y", "%d%b%Y",
    "%d %b %y", "%d %b %Y",
    "%d-%b-%y", "%d-%b-%Y",
    "%m/%Y", "%m/%y",
    "%b %Y", "%B %Y", "%b %y", "%B %y",
    "%Y-%m-%d",
)


def _parse_date(value: Optional[str]) -> Optional[date]:
    if not value:
        return None
    clean = value.strip().upper().replace(".", "/")
    for fmt in DATE_FORMATS:
        try:
            parsed = datetime.strptime(clean.title(), fmt)
            return parsed.date().replace(day=1) if "%d" not in fmt else parsed.date()
        except ValueError:
            continue
    match = re.search(r"(20\d{2})", clean)
    return date(int(match.group(1)), 12, 31) if match else None


def resolve_effective_expiry(label: ExtractedLabel) -> Optional[date]:
    explicit = _parse_date(label.exp_date)
    if explicit:
        return explicit
    mfg = _parse_date(label.mfg_date)
    if mfg and label.best_before_days:
        return mfg + timedelta(days=label.best_before_days)
    return None


def _item(code: str, severity: RiskLevel, title: str, explanation: str) -> ViolationItem:
    return ViolationItem(
        code=code,
        severity=severity,
        title=title,
        citation="",
        explanation=explanation,
        remediation="Review the package artwork and correct the printed declaration before sale.",
    )


def validate_label(
    label: ExtractedLabel,
    rule_26_exempt: bool = False,
    reference_date: Optional[date] = None,
) -> list[ViolationItem]:
    violations: list[ViolationItem] = []
    expiry = resolve_effective_expiry(label)
    today = reference_date or date.today()
    if expiry and expiry < today:
        violations.append(
            _item(
                "EXPIRED_PRODUCT",
                RiskLevel.RED,
                "Product is past expiry / best-before date",
                f"Computed shelf-life end date ({expiry.strftime('%d/%m/%Y')}) is earlier than today ({today.strftime('%d/%m/%Y')}).",
            )
        )

    if label.mrp is not None and label.net_qty_value and label.printed_unit_price is not None:
        expected = label.mrp / label.net_qty_value
        if expected and abs(label.printed_unit_price - expected) / expected > 0.02:
            violations.append(
                _item(
                    "UNIT_PRICE_MISMATCH",
                    RiskLevel.AMBER,
                    "Unit price does not reconcile",
                    "Printed unit price differs from MRP divided by net quantity by more than 2%.",
                )
            )

    if not rule_26_exempt and label.mrp is None:
        violations.append(_item("MISSING_MRP", RiskLevel.RED, "MRP is missing", "A packaged commodity must declare the Maximum Retail Price inclusive of all taxes."))
    if not rule_26_exempt and label.net_qty_value is None:
        violations.append(_item("MISSING_NET_QTY", RiskLevel.RED, "Net quantity is missing", "The package does not show a readable net quantity in standard weight/volume units."))
    if not rule_26_exempt and expiry is None:
        violations.append(_item("MISSING_EXPIRY", RiskLevel.RED, "Expiry declaration is missing", "The package does not show a readable expiry or best-before date."))
    if not rule_26_exempt and not label.customer_care:
        violations.append(_item("MISSING_CUSTOMER_CARE", RiskLevel.AMBER, "Consumer care contact missing", "Packages must print the name, address, telephone number, or email for consumer complaints."))

    fssai = re.sub(r"\D", "", label.fssai_no or "")
    if fssai and (len(fssai) != 14 or not 1 <= int(fssai[:2]) <= 37):
        violations.append(_item("INVALID_FSSAI", RiskLevel.RED, "FSSAI number looks invalid", "The FSSAI licence must be 14 digits starting with a valid state/central code (01–37)."))
    return violations


def score_label(violations: list[ViolationItem]) -> tuple[int, RiskLevel]:
    score = 100
    for violation in violations:
        score -= 30 if violation.severity == RiskLevel.RED else 15
    score = max(0, score)
    level = RiskLevel.GREEN if score >= 85 else RiskLevel.AMBER if score >= 60 else RiskLevel.RED
    return score, level