import json
import re
from datetime import date, datetime
from pathlib import Path

import pytest
from sklearn.metrics import f1_score, precision_score, recall_score

from backend.core.rule_engine import validate_label
from backend.rag.statutory_rag import (
    STATUTORY_CORPUS,
    enrich_violations,
    is_rule_26_exempt,
    retrieve_clause,
)
from backend.schemas import ExtractedLabel
from backend.vision.text_parser import parse_label_text


DATA_DIR = Path(__file__).parent / "data"
REFERENCE_DATE = date(2026, 1, 1)
METRICS = {}
EXEMPTION_CASES_PASSED = 0
DATE_FORMATS = (
    "%d/%m/%Y",
    "%d/%m/%y",
    "%d-%m-%Y",
    "%d-%m-%y",
    "%d%b%y",
    "%d%b%Y",
    "%d %b %y",
    "%d %b %Y",
    "%d-%b-%y",
    "%d-%b-%Y",
    "%Y-%m-%d",
)


def _read_dataset(filename):
    with (DATA_DIR / filename).open(encoding="utf-8") as dataset_file:
        return json.load(dataset_file)


def _normalise_date(value):
    cleaned = value.strip().upper().replace(".", "/").title()
    for date_format in DATE_FORMATS:
        try:
            return datetime.strptime(cleaned, date_format).date().isoformat()
        except ValueError:
            continue
    raise ValueError(f"Unsupported expiry date in evaluation data: {value!r}")


def _normalise_value(field, label):
    if field == "mrp":
        return f"{float(label.mrp):.2f}" if label.mrp is not None else "<missing>"
    if field == "net_quantity":
        if label.net_qty_value is None or label.net_qty_unit is None:
            return "<missing>"
        return f"{float(label.net_qty_value):.3f} {label.net_qty_unit.strip().lower()}"
    if field == "expiry_date":
        return _normalise_date(label.exp_date) if label.exp_date else "<missing>"
    if field == "fssai_number":
        return re.sub(r"\D", "", label.fssai_no or "") or "<missing>"
    raise ValueError(f"Unknown evaluation field: {field}")


def _ground_truth_value(field, ground_truth):
    if field == "mrp":
        return f"{float(ground_truth['mrp']):.2f}"
    if field == "net_quantity":
        return (
            f"{float(ground_truth['net_qty_value']):.3f} "
            f"{ground_truth['net_qty_unit'].strip().lower()}"
        )
    if field == "expiry_date":
        return _normalise_date(ground_truth["expiry_date"])
    if field == "fssai_number":
        return re.sub(r"\D", "", ground_truth["fssai_number"])
    raise ValueError(f"Unknown evaluation field: {field}")


def _label_with_expected_violations(record):
    label = ExtractedLabel.model_validate(record["label"])
    exempt = is_rule_26_exempt(label)
    violations = validate_label(
        label,
        rule_26_exempt=exempt,
        reference_date=REFERENCE_DATE,
    )
    return label, violations


def _boundary_controls():
    valid_common = {
        "product_name": "Boundary-test packaged food",
        "mrp": 20,
        "net_qty_value": 50,
        "net_qty_unit": "g",
        "exp_date": "31JUL27",
        "fssai_no": "10012031000164",
        "customer_care": "1800-425-4444",
    }
    under_tolerance = ExtractedLabel(
        **valid_common,
        printed_unit_price=0.4076,
    )
    over_tolerance = ExtractedLabel(
        **valid_common,
        printed_unit_price=0.4084,
    )
    non_exempt_missing_fields = ExtractedLabel(
        product_name="12 g snack pack without declarations",
        net_qty_value=12,
        net_qty_unit="g",
    )
    return [
        ("boundary-1.9-percent", under_tolerance, []),
        ("boundary-2.1-percent", over_tolerance, ["UNIT_PRICE_MISMATCH"]),
        (
            "boundary-12g-not-exempt",
            non_exempt_missing_fields,
            ["MISSING_CUSTOMER_CARE", "MISSING_EXPIRY", "MISSING_MRP"],
        ),
    ]


@pytest.fixture(scope="session", autouse=True)
def print_r2_summary():
    yield
    rows = [
        ("MRP extraction F1", METRICS.get("mrp_f1", "n/a"), ">= 0.900"),
        ("Net quantity extraction F1", METRICS.get("net_quantity_f1", "n/a"), ">= 0.900"),
        ("Expiry date extraction F1", METRICS.get("expiry_date_f1", "n/a"), ">= 0.900"),
        ("FSSAI number extraction F1", METRICS.get("fssai_number_f1", "n/a"), ">= 0.900"),
        ("Violation precision", METRICS.get("violation_precision", "n/a"), ">= 0.950"),
        ("Violation recall", METRICS.get("violation_recall", "n/a"), "reported"),
        ("Small-pack false violations", METRICS.get("small_pack_false_violations", "n/a"), "0"),
        ("RAG citations verified", METRICS.get("rag_citations", "n/a"), "all"),
    ]
    name_width = max(len("Metric"), *(len(row[0]) for row in rows))
    result_width = max(len("Result"), *(len(row[1]) for row in rows))
    target_width = max(len("Target"), *(len(row[2]) for row in rows))
    print("\nR2 Evaluation Summary")
    print(f"+-{'-' * name_width}-+-{'-' * result_width}-+-{'-' * target_width}-+")
    print(
        f"| {'Metric':<{name_width}} | {'Result':<{result_width}} | "
        f"{'Target':<{target_width}} |"
    )
    print(f"+-{'-' * name_width}-+-{'-' * result_width}-+-{'-' * target_width}-+")
    for name, result, target in rows:
        print(
            f"| {name:<{name_width}} | {result:<{result_width}} | "
            f"{target:<{target_width}} |"
        )
    print(f"+-{'-' * name_width}-+-{'-' * result_width}-+-{'-' * target_width}-+")


def test_extraction_f1_thresholds():
    records = _read_dataset("eval_50.json")
    assert len(records) == 50
    assert all(record.get("raw_ocr_text", "").strip() for record in records)

    fields = ("mrp", "net_quantity", "expiry_date", "fssai_number")
    truth = {field: [] for field in fields}
    predictions = {field: [] for field in fields}
    for record in records:
        ground_truth = record["ground_truth"]
        assert re.fullmatch(r"\d{14}", ground_truth["fssai_number"])
        assert "extracted" not in record
        parsed = parse_label_text(record["raw_ocr_text"])
        assert re.fullmatch(r"\d{14}", parsed.fssai_no or "")
        for field in fields:
            truth[field].append(_ground_truth_value(field, ground_truth))
            predictions[field].append(_normalise_value(field, parsed))

    raw_text = "\n".join(record["raw_ocr_text"] for record in records)
    assert "M.R.P. ₹" in raw_text
    assert "Net Wt" in raw_text
    assert "08/04/27" in raw_text
    assert "31JUL27" in raw_text

    scores = {}
    for field in fields:
        labels = sorted(set(truth[field]) | set(predictions[field]))
        scores[field] = f1_score(
            truth[field],
            predictions[field],
            labels=labels,
            average="micro",
            zero_division=0,
        )
        assert scores[field] >= 0.90, (
            f"{field} extraction F1 was {scores[field]:.3f}; expected >= 0.90"
        )
    METRICS.update({f"{field}_f1": f"{scores[field]:.3f}" for field in fields})


def test_violation_precision_and_recall():
    compliant_records = _read_dataset("eval_50.json")
    synthetic_records = _read_dataset("synthetic_20.json")
    assert len(synthetic_records) == 20
    expected_by_case = []
    predicted_by_case = []

    for record in compliant_records:
        label = parse_label_text(record["raw_ocr_text"])
        assert not is_rule_26_exempt(label), (
            f"{record['id']} should be a full-size compliant negative control"
        )
        violations = validate_label(
            label,
            rule_26_exempt=False,
            reference_date=REFERENCE_DATE,
        )
        assert not violations, (
            f"Compliant negative control {record['id']} produced "
            f"{[violation.code for violation in violations]}"
        )
        expected_by_case.append(set())
        predicted_by_case.append({violation.code for violation in violations})

    for record in synthetic_records:
        label, violations = _label_with_expected_violations(record)
        expected = set(record["expected_violations"])
        predicted = {violation.code for violation in violations}
        assert predicted == expected, (
            f"{record['id']} detected {sorted(predicted)}, expected {sorted(expected)}"
        )
        expected_by_case.append(expected)
        predicted_by_case.append(predicted)

    for case_id, label, expected in _boundary_controls():
        exempt = is_rule_26_exempt(label)
        if case_id == "boundary-12g-not-exempt":
            assert not exempt
        violations = validate_label(
            label,
            rule_26_exempt=exempt,
            reference_date=REFERENCE_DATE,
        )
        predicted = {violation.code for violation in violations}
        assert predicted == set(expected), (
            f"{case_id} detected {sorted(predicted)}, expected {sorted(expected)}"
        )
        expected_by_case.append(set(expected))
        predicted_by_case.append(predicted)

    all_codes = sorted(set().union(*expected_by_case, *predicted_by_case))
    expected_matrix = [
        [int(code in case_codes) for code in all_codes]
        for case_codes in expected_by_case
    ]
    predicted_matrix = [
        [int(code in case_codes) for code in all_codes]
        for case_codes in predicted_by_case
    ]
    precision = precision_score(
        expected_matrix,
        predicted_matrix,
        average="micro",
        zero_division=0,
    )
    recall = recall_score(
        expected_matrix,
        predicted_matrix,
        average="micro",
        zero_division=0,
    )
    assert precision >= 0.95, f"Violation precision {precision:.3f} is below 0.950"
    assert recall >= 0.95, f"Violation recall {recall:.3f} is below 0.950"
    METRICS["violation_precision"] = f"{precision:.3f}"
    METRICS["violation_recall"] = f"{recall:.3f}"


@pytest.mark.parametrize(
    "record",
    _read_dataset("exemptions.json"),
    ids=lambda record: record["id"],
)
def test_rule26_small_pack_exemptions(record):
    global EXEMPTION_CASES_PASSED

    label = ExtractedLabel.model_validate(
        {
            "product_name": record["product"],
            "net_qty_value": record["net_qty_value"],
            "net_qty_unit": record["net_qty_unit"],
            "fssai_no": record["fssai_no"],
        }
    )
    assert is_rule_26_exempt(label), f"{record['id']} should be Rule 26 exempt"
    violations = validate_label(
        label,
        rule_26_exempt=True,
        reference_date=REFERENCE_DATE,
    )
    assert not violations, (
        f"{record['id']} produced false violations: "
        f"{[violation.code for violation in violations]}"
    )
    EXEMPTION_CASES_PASSED += 1
    METRICS["small_pack_false_violations"] = "0"


def test_rag_clause_verifier():
    corpus_by_code = {clause.code: clause for clause in STATUTORY_CORPUS}
    expected_domains = {
        "EXPIRED_PRODUCT": ("FSSAI",),
        "UNIT_PRICE_MISMATCH": ("Legal Metrology",),
        "MISSING_MRP": ("Legal Metrology",),
        "MISSING_NET_QTY": ("Legal Metrology",),
        "MISSING_EXPIRY": ("FSSAI", "LMPC"),
        "MISSING_CUSTOMER_CARE": ("Legal Metrology",),
        "INVALID_FSSAI": ("FSS (Licensing",),
    }
    labels_and_violations = [
        _label_with_expected_violations(record)
        for record in _read_dataset("synthetic_20.json")
    ]
    boundary_label = _boundary_controls()[-1][1]
    labels_and_violations.append(
        (
            boundary_label,
            validate_label(
                boundary_label,
                reference_date=REFERENCE_DATE,
            ),
        )
    )

    verified = 0
    for label, violations in labels_and_violations:
        for violation in violations:
            clause = retrieve_clause(violation, label)
            assert clause.code == violation.code
            assert clause.code in corpus_by_code
            assert clause.rule_text.strip(), f"{clause.code} has no statutory text"
            assert clause.penalty.strip(), f"{clause.code} has no statutory penalty"
            for domain in expected_domains[violation.code]:
                assert domain.lower() in clause.citation.lower(), (
                    f"{clause.code} citation does not match {domain}: {clause.citation}"
                )
            enriched = enrich_violations([violation], label)[0]
            assert enriched.citation == clause.citation
            assert enriched.citation in {item.citation for item in STATUTORY_CORPUS}
            verified += 1

    assert verified > 0
    assert set(expected_domains).issubset(corpus_by_code)
    assert EXEMPTION_CASES_PASSED == len(_read_dataset("exemptions.json"))
    METRICS["rag_citations"] = f"{verified}/{verified}"
