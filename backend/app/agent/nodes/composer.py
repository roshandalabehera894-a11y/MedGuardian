from __future__ import annotations

import time
from typing import Any

from app.agent.safety_guard import enforce_non_diagnostic_guardrails
from app.agent.state import AuditState
from app.services.pdf_dossier import generate_audit_pdf_dossier
from app.services.sse_manager import sse_manager


async def care_plan_and_dispute_composer(state: AuditState) -> dict[str, Any]:
    t0 = time.perf_counter()
    audit_id = state["audit_id"]
    iteration = int(state.get("iteration_count") or 1)
    interactions = list(state.get("drug_interactions") or [])
    duplicates = list(state.get("duplicate_ingredient_alerts") or [])
    bill_anomalies = list(state.get("bill_anomalies") or [])
    bill_summary = dict(state.get("bill_summary") or {})
    generics = list(state.get("generic_alternatives") or [])
    schedule = list(state.get("medication_schedule") or [])

    await sse_manager.publish(
        audit_id,
        node="care_plan_and_dispute_composer",
        event_type="NODE_START",
        iteration=iteration,
        summary="Composing grounded Doctor Questions Sheet, Hospital Billing Dispute Email, and SHA-256 Audit PDF Dossier.",
    )

    questions: list[str] = []
    for dup in duplicates:
        if dup.get("doctor_question"):
            questions.append(dup["doctor_question"])
    for inter in interactions:
        if inter.get("severity") in ("HIGH", "MODERATE") and inter.get("doctor_question"):
            if inter["doctor_question"] not in questions:
                questions.append(inter["doctor_question"])

    if generics:
        top_g = sorted(generics, key=lambda x: x.get("estimated_monthly_savings_inr", 0), reverse=True)[:2]
        names = ", ".join(f"{g['prescribed_brand']} -> {g['generic_molecule']}" for g in top_g if g.get("estimated_monthly_savings_inr", 0) > 20)
        if names:
            questions.append(
                f"Could I safely use verified Jan Aushadhi generic equivalents ({names}) to reduce monthly medicine costs?"
            )

    if not questions and state.get("normalized_drugs"):
        questions.append(
            "My MedGuardian review found no major drug-drug conflicts. Could you confirm my next routine follow-up date and lab schedule?"
        )
    questions = questions[:5]

    total_disputable = float(bill_summary.get("total_disputable_inr") or 0.0)
    if bill_anomalies and total_disputable > 0:
        bullet_lines = [f"  - {a['explanation']}" for a in bill_anomalies]
        dispute_email = (
            "Subject: Request for Itemized Billing Review & Refund/Adjustment — "
            f"Audit Ref {audit_id} (Disputable Amount: INR {total_disputable:,.2f})\n\n"
            "Dear Hospital Billing & Patient Relations Team,\n\n"
            "We have completed a line-by-line review of the itemized bill against arithmetic calculations "
            "and published NPPA / CGHS / Jan Aushadhi reference rates and identified the following "
            f"{len(bill_anomalies)} verifiable discrepancy(ies) totaling INR {total_disputable:,.2f}:\n\n"
            + "\n".join(bullet_lines)
            + "\n\n"
            f"Summary:\n"
            f"  • Total Billed: INR {float(bill_summary.get('total_billed_inr', 0)):,.2f}\n"
            f"  • Duplicate Line Overcharges: INR {float(bill_summary.get('duplicate_overcharge_inr', 0)):,.2f}\n"
            f"  • Arithmetic Calculation Errors: INR {float(bill_summary.get('math_overcharge_inr', 0)):,.2f}\n"
            f"  • Excessive Benchmark Markups (>2.5x NPPA/CGHS): INR {float(bill_summary.get('markup_excess_inr', 0)):,.2f}\n"
            f"  • Total Disputable Adjustment Requested: INR {total_disputable:,.2f}\n\n"
            "Kindly review the above line items, provide a corrected invoice with supporting tariff schedules, "
            "and process the adjustment/refund of INR "
            f"{total_disputable:,.2f} within 7 business days.\n\n"
            "Sincerely,\n"
            "Patient / Caregiver (Prepared with MedGuardian Audit Dossier)"
        )
    else:
        dispute_email = (
            "No hospital billing dispute required — all audited line items passed arithmetic, duplicate, "
            "and benchmark pricing verification with INR 0.00 disputable discrepancy."
        )

    guarded = enforce_non_diagnostic_guardrails({
        "drug_interactions": interactions,
        "duplicate_ingredient_alerts": duplicates,
        "doctor_questions": questions,
        "drafted_dispute_email": dispute_email,
    })

    pdf_state_snapshot = {
        **state,
        "doctor_questions": guarded["doctor_questions"],
        "drafted_dispute_email": guarded["drafted_dispute_email"],
        "drug_interactions": guarded["drug_interactions"],
        "duplicate_ingredient_alerts": guarded["duplicate_ingredient_alerts"],
        "clinical_safety_notice": guarded["clinical_safety_notice"],
    }
    _, pdf_sha256 = generate_audit_pdf_dossier(pdf_state_snapshot)

    latency_ms = int((time.perf_counter() - t0) * 1000)
    ev = await sse_manager.publish(
        audit_id,
        node="care_plan_and_dispute_composer",
        event_type="NODE_COMPLETE",
        iteration=iteration,
        latency_ms=latency_ms,
        summary=(
            f"Composed {len(guarded['doctor_questions'])} doctor question(s), "
            f"{len(schedule)} schedule slot(s), dispute draft (₹{total_disputable:,.2f}), "
            f"and SHA-256 PDF dossier ({pdf_sha256[:12]}…)."
        ),
        payload={
            "doctor_questions_count": len(guarded["doctor_questions"]),
            "disputable_amount_inr": total_disputable,
            "pdf_sha256": pdf_sha256,
        },
    )

    event_log = list(state.get("event_log") or [])
    event_log.append(ev)

    return {
        "doctor_questions": guarded["doctor_questions"],
        "drafted_dispute_email": guarded["drafted_dispute_email"],
        "drug_interactions": guarded["drug_interactions"],
        "duplicate_ingredient_alerts": guarded["duplicate_ingredient_alerts"],
        "clinical_safety_notice": guarded["clinical_safety_notice"],
        "safety_guard_audit": guarded["safety_guard_audit"],
        "pdf_sha256": pdf_sha256,
        "event_log": event_log,
    }
