from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

try:
    from backend.schemas import AuditResponse
except ModuleNotFoundError:
    from schemas import AuditResponse


REPORT_DIR = Path(__file__).resolve().parents[1] / "static" / "reports"
REPORT_DIR.mkdir(parents=True, exist_ok=True)


def generate_ingram_pdf(audit: AuditResponse, audit_id: str) -> str:
    filename = f"{audit_id}-ingram-grievance.pdf"
    path = REPORT_DIR / filename
    styles = getSampleStyleSheet()
    story = [
        Paragraph("National Consumer Helpline (INGRAM) Grievance Brief", styles["Title"]),
        Paragraph(f"Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')} | Audit ID: {audit_id[:8]}", styles["Normal"]),
        Spacer(1, 6 * mm),
        Paragraph("Subject: Packaged Commodity Statutory Compliance Audit", styles["Heading2"]),
    ]
    fields = audit.extracted_fields
    exp_display = fields.exp_date or (f"Best Before {fields.best_before_days} days from Mfg" if fields.best_before_days else "Not readable")
    data = [
        ["Product Name", fields.product_name or "Not readable"],
        ["Declared MRP", f"Rs. {fields.mrp:.2f}" if fields.mrp is not None else "Not readable"],
        ["Net Quantity", f"{fields.net_qty_value:g} {fields.net_qty_unit or ''}" if fields.net_qty_value is not None else "Not readable"],
        ["Unit Sale Price", f"Rs. {fields.printed_unit_price:.2f}" if fields.printed_unit_price is not None else "Not declared"],
        ["Mfg / Expiry", f"{fields.mfg_date or 'N/A'} / {exp_display}"],
        ["Batch No.", fields.batch_no or "Not readable"],
        ["FSSAI Licence", fields.fssai_no or "Not readable"],
        ["Customer Care", fields.customer_care or "Not readable"],
        ["Compliance Score", f"{audit.compliance_score}/100 ({audit.risk_level.value})"],
    ]
    table = Table(data, colWidths=[42 * mm, 128 * mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#E4E9E6")),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C8C5BD")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (1, 0), (-1, -1), "Helvetica"),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.extend([table, Spacer(1, 7 * mm), Paragraph("Detected Statutory Violations", styles["Heading2"])])
    if audit.violations:
        for violation in audit.violations:
            story.append(Paragraph(f"<b>{violation.code} - {violation.title}</b> [{violation.severity.value}]", styles["Normal"]))
            story.append(Paragraph(f"<b>Citation:</b> {violation.citation}<br/>{violation.explanation}<br/><b>Recommended Action:</b> {violation.remediation}", styles["BodyText"]))
            story.append(Spacer(1, 3 * mm))
    else:
        story.append(Paragraph("No statutory violations were detected in the supplied label images.", styles["BodyText"]))
    SimpleDocTemplate(str(path), pagesize=A4, rightMargin=18 * mm, leftMargin=18 * mm, topMargin=18 * mm, bottomMargin=18 * mm).build(story)
    return filename


def generate_session_pdf(session: dict, items: list[dict]) -> str:
    session_id = str(session["id"])
    filename = f"session-{session_id}-audit.pdf"
    path = REPORT_DIR / filename
    styles = getSampleStyleSheet()
    story = [
        Paragraph("SatyaLabel Store Audit Report", styles["Title"]),
        Paragraph(f"Store: {escape(str(session.get('store_name') or '—'))}", styles["Normal"]),
        Paragraph(f"District: {escape(str(session.get('district') or '—'))}", styles["Normal"]),
        Paragraph(f"Generated (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')}", styles["Normal"]),
        Spacer(1, 6 * mm),
    ]

    if not items:
        story.append(Paragraph("No packs were audited in this session.", styles["BodyText"]))

    for index, item in enumerate(items, start=1):
        product_name = escape(str(item.get("product_name") or "Not readable"))
        status = escape(str(item.get("status") or "manual-check"))
        duplicate_label = "Yes" if item.get("is_duplicate") else "No"
        story.append(Paragraph(f"{index}. {product_name}", styles["Heading2"]))
        fields = [
            ["Status", status],
            ["Compliance score", f"{item.get('compliance_score', '—')}/100"],
            ["Duplicate merged", duplicate_label],
            ["Barcode", item.get("barcode") or "Not readable"],
            ["Brand", item.get("brand") or "Not readable"],
            ["MRP", f"Rs. {item['mrp']:.2f}" if item.get("mrp") is not None else "Not readable"],
            ["Net quantity", item.get("net_qty") or "Not readable"],
            ["Batch number", item.get("batch_no") or "Not readable"],
            ["Expiry", item.get("exp_date") or "Not readable"],
            ["FSSAI number", item.get("fssai_no") or "Not readable"],
        ]
        safe_fields = [
            [Paragraph(escape(str(label)), styles["BodyText"]),
             Paragraph(escape(str(value)), styles["BodyText"])]
            for label, value in fields
        ]
        field_table = Table(safe_fields, colWidths=[42 * mm, 128 * mm])
        field_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#E4E9E6")),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C8C5BD")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(field_table)

        photo_path = item.get("photo_path")
        if photo_path:
            try:
                static_dir = REPORT_DIR.parent.resolve()
                resolved_photo = (static_dir / photo_path).resolve()
                resolved_photo.relative_to(static_dir)
                if resolved_photo.is_file():
                    story.extend([
                        Spacer(1, 3 * mm),
                        Paragraph("Label photo", styles["Heading3"]),
                        Image(str(resolved_photo), width=45 * mm, height=35 * mm, kind="proportional"),
                    ])
            except (OSError, ValueError, TypeError):
                story.append(Paragraph("Label photo unavailable.", styles["BodyText"]))
        else:
            story.append(Paragraph("Label photo unavailable.", styles["BodyText"]))

        story.append(Paragraph("Broken rules and citations", styles["Heading3"]))
        broken_rules = item.get("broken_rules") or []
        if broken_rules:
            for rule in broken_rules:
                if isinstance(rule, dict):
                    code = rule.get("code") or "Rule"
                    title = rule.get("title") or ""
                    citation = rule.get("citation") or "Citation unavailable"
                else:
                    code = str(rule)
                    title = ""
                    citation = "Citation unavailable"
                story.append(Paragraph(
                    f"<b>{escape(str(code))} {escape(str(title))}</b><br/>{escape(str(citation))}",
                    styles["BodyText"],
                ))
        else:
            story.append(Paragraph("No broken rules recorded.", styles["BodyText"]))
        story.append(Spacer(1, 6 * mm))

    SimpleDocTemplate(
        str(path),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    ).build(story)
    return filename