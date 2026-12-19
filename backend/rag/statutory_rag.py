from __future__ import annotations

import math
import re
from dataclasses import dataclass

try:
    from backend.schemas import ExtractedLabel, ViolationItem
except ModuleNotFoundError:
    from schemas import ExtractedLabel, ViolationItem


@dataclass(frozen=True)
class StatutoryClause:
    code: str
    citation: str
    rule_text: str
    penalty: str
    keywords: str


STATUTORY_CORPUS: list[StatutoryClause] = [
    StatutoryClause(
        code="EXPIRED_PRODUCT",
        citation="FSSAI (Labelling and Display) Regulations, 2020 — Reg. 2.2.2 & Section 26(2)(ii) FSS Act, 2006",
        rule_text="Every pre-packaged food must carry a valid Date of Manufacture and Use-By / Best-Before date. Selling expired stock is strictly prohibited.",
        penalty="Fine up to Rs. 1,00,000 under Section 58 of the Food Safety and Standards Act, 2006.",
        keywords="expired expiry best before shelf life date manufacture stale food safety",
    ),
    StatutoryClause(
        code="UNIT_PRICE_MISMATCH",
        citation="Legal Metrology (Packaged Commodities) Amendment Rules, 2022 — Rule 6(11)",
        rule_text="Packages must declare an accurate Unit Sale Price (per g/kg/ml/L) consistent with the declared Maximum Retail Price and Net Quantity.",
        penalty="Fine up to Rs. 25,000 for first offence under Section 36(1) of the Legal Metrology Act, 2009.",
        keywords="unit price per gram per kg mismatch arithmetic mrp net quantity",
    ),
    StatutoryClause(
        code="MISSING_MRP",
        citation="Legal Metrology (Packaged Commodities) Rules, 2011 — Rule 6(1)(e)",
        rule_text="Every retail package must conspicuously bear the Maximum Retail Price (MRP) inclusive of all taxes.",
        penalty="Fine up to Rs. 25,000 (first offence) and up to Rs. 50,000 (second offence) under Section 36(1), Legal Metrology Act.",
        keywords="mrp maximum retail price inclusive taxes missing price",
    ),
    StatutoryClause(
        code="MISSING_NET_QTY",
        citation="Legal Metrology (Packaged Commodities) Rules, 2011 — Rule 6(1)(a)",
        rule_text="Every package must declare the net quantity in standard units of weight, measure, or number.",
        penalty="Fine up to Rs. 25,000 under Section 36(1) of the Legal Metrology Act, 2009.",
        keywords="net weight net quantity volume grams milliliters missing",
    ),
    StatutoryClause(
        code="MISSING_EXPIRY",
        citation="FSSAI (Labelling and Display) Regulations, 2020 — Reg. 2.2.2 & LMPC Rule 6(1)(d)",
        rule_text="Pre-packaged commodities intended for human consumption must legibly display month/year of manufacture and expiry or best-before period.",
        penalty="Fine up to Rs. 1,00,000 under Section 58 of the FSS Act, 2006.",
        keywords="missing expiry date best before declaration date marking",
    ),
    StatutoryClause(
        code="MISSING_CUSTOMER_CARE",
        citation="Legal Metrology (Packaged Commodities) Rules, 2011 — Rule 6(2)",
        rule_text="Every package must bear the name, address, telephone number, or e-mail address of the person/office who can be contacted for consumer complaints.",
        penalty="Fine up to Rs. 25,000 under Section 36(1) of the Legal Metrology Act, 2009.",
        keywords="customer care consumer complaint phone email address helpline missing",
    ),
    StatutoryClause(
        code="INVALID_FSSAI",
        citation="FSS (Licensing and Registration of Food Businesses) Regulations, 2011 — Reg. 2.1",
        rule_text="Food labels must display the FSSAI logo and a valid 14-digit licence/registration number starting with a valid state/central code (01–37).",
        penalty="Penalty up to Rs. 5,00,000 for unlicensed/misbranded food under Sections 52 & 63 of the FSS Act, 2006.",
        keywords="fssai licence license 14 digit registration invalid food safety",
    ),
]


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def _tfidf_cosine(query_tokens: list[str], doc_tokens: list[str], idf: dict[str, float]) -> float:
    if not query_tokens or not doc_tokens:
        return 0.0
    q_weights = {t: query_tokens.count(t) * idf.get(t, 1.0) for t in set(query_tokens)}
    d_weights = {t: doc_tokens.count(t) * idf.get(t, 1.0) for t in set(doc_tokens)}
    dot = sum(q_weights[t] * d_weights.get(t, 0.0) for t in q_weights)
    q_norm = math.sqrt(sum(v * v for v in q_weights.values()))
    d_norm = math.sqrt(sum(v * v for v in d_weights.values()))
    return dot / (q_norm * d_norm) if q_norm and d_norm else 0.0


def _build_idf() -> dict[str, float]:
    docs = [_tokenize(f"{c.code} {c.rule_text} {c.keywords}") for c in STATUTORY_CORPUS]
    n = len(docs)
    vocab = {tok for doc in docs for tok in doc}
    return {tok: math.log((n + 1) / (sum(1 for d in docs if tok in d) + 1)) + 1.0 for tok in vocab}


IDF_INDEX = _build_idf()


def retrieve_clause(violation: ViolationItem, label: ExtractedLabel) -> StatutoryClause:
    query = _tokenize(f"{violation.code} {violation.title} {violation.explanation} {label.product_name or ''}")
    best_clause = STATUTORY_CORPUS[0]
    best_score = -1.0
    for clause in STATUTORY_CORPUS:
        doc = _tokenize(f"{clause.code} {clause.rule_text} {clause.keywords}")
        score = _tfidf_cosine(query, doc, IDF_INDEX) + (1.0 if clause.code == violation.code else 0.0)
        if score > best_score:
            best_score = score
            best_clause = clause
    return best_clause


def is_rule_26_exempt(label: ExtractedLabel) -> bool:
    """Rule 26 exemption check for tiny packs under 10g or 10ml."""
    if label.net_qty_value is None or not label.net_qty_unit:
        return False
    unit = label.net_qty_unit.strip().lower()
    if unit in {"g", "gm", "gms", "gram", "grams"}:
        return label.net_qty_value < 10
    if unit in {"kg", "kgs", "kilogram", "kilograms"}:
        return label.net_qty_value * 1000 < 10
    if unit in {"ml", "millilitre", "milliliter", "millilitres", "milliliters"}:
        return label.net_qty_value < 10
    if unit in {"l", "lt", "ltr", "litre", "liter", "litres", "liters"}:
        return label.net_qty_value * 1000 < 10
    return False


def enrich_violations(violations: list[ViolationItem], label: ExtractedLabel) -> list[ViolationItem]:
    enriched: list[ViolationItem] = []
    for violation in violations:
        clause = retrieve_clause(violation, label)
        enriched.append(
            violation.model_copy(
                update={
                    "citation": clause.citation,
                    "explanation": f"{violation.explanation} {clause.rule_text} ({clause.penalty})",
                }
            )
        )
    return enriched