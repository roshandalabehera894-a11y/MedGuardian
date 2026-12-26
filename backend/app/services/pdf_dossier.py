from __future__ import annotations

import hashlib
import io
from datetime import datetime, timezone
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.agent.safety_guard import CLINICAL_SAFETY_NOTICE


def _esc(text: Any) -> str:
    s = str(text or "")
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def generate_audit_pdf_dossier(state: dict[str, Any]) -> tuple[bytes, str]:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"MedGuardian Audit Dossier - {state.get('audit_id', '')}",
        author="MedGuardian Autonomous Medical Safety & Billing Auditor",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("MGTitle", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#0F172A"), spaceAfter=4)
    subtitle_style = ParagraphStyle("MGSub", parent=styles["Normal"], fontSize=9.5, textColor=colors.HexColor("#475569"), spaceAfter=10)
    h2_style = ParagraphStyle("MGH2", parent=styles["Heading2"], fontSize=12.5, textColor=colors.HexColor("#1D4ED8"), spaceBefore=12, spaceAfter=6)
    body_style = ParagraphStyle("MGBody", parent=styles["Normal"], fontSize=9.5, leading=13.5, textColor=colors.HexColor("#1E293B"))
    notice_style = ParagraphStyle("MGNotice", parent=styles["Normal"], fontSize=8.5, leading=12, textColor=colors.HexColor("#7C2D12"), backColor=colors.HexColor("#FEF3C7"), borderPadding=8)

    story: list[Any] = []
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    audit_id = state.get("audit_id", "N/A")
    safety_status = state.get("safety_status", "REVIEW_NEEDED")
    bill_summary = state.get("bill_summary") or {}
    generic_savings = sum(float(g.get("estimated_monthly_savings_inr") or 0) for g in state.get("generic_alternatives", []))

    story.append(Paragraph("MedGuardian — Patient Safety &amp; Medical Bill Audit Dossier", title_style))
    story.append(
        Paragraph(
            f"Audit ID: <b>{_esc(audit_id)}</b> &nbsp;|&nbsp; Generated: <b>{now_str}</b> "
            f"&nbsp;|&nbsp; Agent Iterations: <b>{state.get('iteration_count', 1)}/{state.get('max_iterations', 3)}</b>",
            subtitle_style,
        )
    )
    story.append(Paragraph(_esc(state.get("clinical_safety_notice") or CLINICAL_SAFETY_NOTICE), notice_style))
    story.append(Spacer(1, 8))

    kpi_data = [
        ["Safety Alert Level", "Verifiable Bill Discrepancy", "Est. Monthly Generic Savings"],
        [
            safety_status.replace("_", " "),
            f"INR {bill_summary.get('total_disputable_inr', 0):,.2f}",
            f"INR {generic_savings:,.2f} / mo",
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[62 * mm, 58 * mm, 58 * mm])
    kpi_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 9),
            ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 1), (-1, 1), 11),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(kpi_table)
    story.append(Spacer(1, 8))

    story.append(Paragraph("1. Medication Safety, Interactions &amp; Cumulative Dose Audit", h2_style))
    interactions = state.get("drug_interactions", [])
    duplicates = state.get("duplicate_ingredient_alerts", [])

    if not interactions and not duplicates:
        story.append(Paragraph("No high-risk drug-drug interactions or duplicate active ingredients detected.", body_style))
    else:
        for dup in duplicates:
            story.append(
                Paragraph(
                    f"<b>[{_esc(dup.get('severity'))} — DUPLICATE / CUMULATIVE DOSE] {_esc(dup.get('ingredient'))}:</b> "
                    f"{_esc(dup.get('message'))} <i>(Source: {_esc(dup.get('source_citation'))})</i>",
                    body_style,
                )
            )
            story.append(Spacer(1, 4))
        for inter in interactions:
            story.append(
                Paragraph(
                    f"<b>[{_esc(inter.get('severity'))}] {_esc(inter.get('title'))}</b> "
                    f"({', '.join(_esc(b) for b in inter.get('brands_involved', []))}): "
                    f"{_esc(inter.get('clinical_risk'))} "
                    f"<i>(Citation: {_esc(inter.get('source_citation'))})</i>",
                    body_style,
                )
            )
            story.append(Spacer(1, 4))

    story.append(Paragraph("2. Questions to Verify With Your Doctor or Pharmacist", h2_style))
    questions = state.get("doctor_questions", [])
    if questions:
        for idx, q in enumerate(questions, start=1):
            story.append(Paragraph(f"{idx}. {_esc(q)}", body_style))
            story.append(Spacer(1, 3))
    else:
        story.append(Paragraph("No urgent medication conflicts identified for physician escalation.", body_style))

    story.append(Paragraph("3. Deterministic Hospital Bill Audit Summary", h2_style))
    anomalies = state.get("bill_anomalies", [])
    if not anomalies:
        story.append(Paragraph("No arithmetic errors, duplicate line items, or excessive benchmark markups detected.", body_style))
    else:
        bill_rows = [["Line", "Type", "Item", "Billed (INR)", "Expected (INR)", "Disputable (INR)"]]
        for a in anomalies:
            bill_rows.append([
                f"#{a.get('line_no', '')}",
                _esc(a.get("type", "").replace("_", " ")),
                Paragraph(_esc(a.get("item_name", "")), body_style),
                f"{float(a.get('billed_amount', 0)):,.2f}",
                f"{float(a.get('expected_amount', 0)):,.2f}",
                f"{float(a.get('disputable_amount_inr', 0)):,.2f}",
            ])
        bt = Table(bill_rows, colWidths=[14 * mm, 32 * mm, 52 * mm, 26 * mm, 27 * mm, 27 * mm])
        bt.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ])
        )
        story.append(bt)

    schedule = state.get("medication_schedule", [])
    if schedule:
        story.append(Paragraph("4. Conflict-Free Daily Medication Timeline", h2_style))
        sched_rows = [["Time", "Slot", "Medication", "Instruction / Spacing Note"]]
        for s in schedule:
            sched_rows.append([
                _esc(s.get("time_24h", "")),
                _esc(s.get("time_of_day", "")),
                Paragraph(f"<b>{_esc(s.get('medication'))}</b> ({_esc(s.get('dosage'))})", body_style),
                Paragraph(f"{_esc(s.get('food_instruction'))}. {_esc(s.get('spacing_note'))}", body_style),
            ])
        st = Table(sched_rows, colWidths=[18 * mm, 28 * mm, 48 * mm, 84 * mm])
        st.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ])
        )
        story.append(st)

    dispute = state.get("drafted_dispute_email", "")
    if dispute:
        story.append(Paragraph("5. Draft Hospital Billing Dispute Letter (HITL Gate)", h2_style))
        for line in dispute.splitlines():
            if line.strip():
                story.append(Paragraph(_esc(line), body_style))
            else:
                story.append(Spacer(1, 3))

    canonical_digest = hashlib.sha256(
        f"{audit_id}|{safety_status}|{bill_summary.get('total_disputable_inr', 0)}|{now_str}".encode("utf-8")
    ).hexdigest()
    story.append(Spacer(1, 10))
    story.append(
        Paragraph(
            f"<b>Audit Integrity SHA-256 Digest:</b> <font name='Courier' size='8'>{canonical_digest}</font>",
            subtitle_style,
        )
    )

    doc.build(story)
    pdf_bytes = buf.getvalue()
    file_sha256 = hashlib.sha256(pdf_bytes).hexdigest()
    return pdf_bytes, file_sha256
