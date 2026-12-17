from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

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