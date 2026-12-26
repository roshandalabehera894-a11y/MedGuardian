from __future__ import annotations

import time
from typing import Any

from app.agent.safety_guard import enforce_non_diagnostic_guardrails
from app.agent.state import AuditState
from app.services.sse_manager import sse_manager
from app.tools.rxnorm import _lookup_local_catalog


async def clinical_safety_and_audit_critic(state: AuditState) -> dict[str, Any]:
    t0 = time.perf_counter()
    audit_id = state["audit_id"]
    iteration = int(state.get("iteration_count") or 1)
    max_iterations = int(state.get("max_iterations") or 3)
    normalized_drugs = state.get("normalized_drugs") or []
    interactions = list(state.get("drug_interactions") or [])
    duplicates = list(state.get("duplicate_ingredient_alerts") or [])
    bill_anomalies = list(state.get("bill_anomalies") or [])
    event_log = list(state.get("event_log") or [])

    await sse_manager.publish(
        audit_id,
        node="clinical_safety_and_audit_critic",
        event_type="NODE_START",
        iteration=iteration,
        summary=f"Auditing tool completeness, combo-drug unpacking, and non-diagnostic clinical safety (Iteration {iteration}/{max_iterations}).",
    )

    unresolved = [d for d in normalized_drugs if not d.get("resolved")]
    corrections: dict[str, str] = dict(state.get("critic_resolved_corrections") or {})
    feedback_items: list[str] = []

    if unresolved and iteration < max_iterations:
        for u in unresolved:
            raw = u["raw_name"]
            fuzzy = await _lookup_local_catalog(raw, allow_fuzzy=True)
            if fuzzy:
                corrections[raw] = fuzzy["brand_name"]
                ing_list = ", ".join(
                    f"{i['name']} {int(i['strength_mg']) if i.get('strength_mg') else ''}mg".strip()
                    for i in fuzzy["active_ingredients"]
                )
                feedback_items.append(
                    f"Resolved misspelled/regional brand '{raw}' -> '{fuzzy['brand_name']}' "
                    f"[{ing_list}]; loop back to run OpenFDA interaction checks and recalculate cumulative daily dosage."
                )
            else:
                feedback_items.append(
                    f"Drug '{raw}' remained unresolved on Iteration {iteration}; retry approximate matching."
                )

    if feedback_items and iteration < max_iterations:
        critic_feedback = " ".join(feedback_items)
        next_iteration = iteration + 1
        latency_ms = int((time.perf_counter() - t0) * 1000)

        ev = await sse_manager.publish(
            audit_id,
            node="clinical_safety_and_audit_critic",
            event_type="SELF_CORRECTION_LOOP",
            iteration=iteration,
            latency_ms=latency_ms,
            summary=f"SELF-CORRECTION TRIGGERED (Iter {iteration} -> {next_iteration}): {critic_feedback}",
            payload={
                "unresolved_drugs": [u["raw_name"] for u in unresolved],
                "resolved_corrections": corrections,
                "critic_feedback": critic_feedback,
                "next_iteration": next_iteration,
                "max_iterations": max_iterations,
            },
        )
        event_log.append(ev)

        return {
            "critic_feedback": critic_feedback,
            "critic_loop_needed": True,
            "critic_resolved_corrections": corrections,
            "iteration_count": next_iteration,
            "event_log": event_log,
        }

    has_high = (
        any(i.get("severity") == "HIGH" for i in interactions)
        or any(d.get("severity") == "HIGH" for d in duplicates)
    )
    has_moderate = (
        any(i.get("severity") == "MODERATE" for i in interactions)
        or any(d.get("severity") == "MODERATE" for d in duplicates)
        or any(a.get("severity") in ("HIGH", "MODERATE") for a in bill_anomalies)
    )

    if has_high:
        safety_status = "HIGH_ALERT_CONSULT_DOCTOR"
    elif has_moderate:
        safety_status = "REVIEW_NEEDED"
    else:
        safety_status = "LOW_RISK"

    guarded = enforce_non_diagnostic_guardrails({
        "drug_interactions": interactions,
        "duplicate_ingredient_alerts": duplicates,
        "doctor_questions": state.get("doctor_questions") or [],
        "drafted_dispute_email": state.get("drafted_dispute_email") or "",
    })

    latency_ms = int((time.perf_counter() - t0) * 1000)
    ev = await sse_manager.publish(
        audit_id,
        node="clinical_safety_and_audit_critic",
        event_type="NODE_COMPLETE",
        iteration=iteration,
        latency_ms=latency_ms,
        summary=(
            f"Safety Critic passed (Iteration {iteration}/{max_iterations}): status={safety_status}, "
            f"Non-Diagnostic Lock ACTIVE (violations intercepted={guarded['safety_guard_audit']['violations_intercepted']})."
        ),
        payload={
            "safety_status": safety_status,
            "safety_guard_audit": guarded["safety_guard_audit"],
            "cap_reached": iteration >= max_iterations and bool(unresolved),
        },
    )
    event_log.append(ev)

    return {
        "critic_loop_needed": False,
        "safety_status": safety_status,
        "drug_interactions": guarded["drug_interactions"],
        "duplicate_ingredient_alerts": guarded["duplicate_ingredient_alerts"],
        "clinical_safety_notice": guarded["clinical_safety_notice"],
        "safety_guard_audit": guarded["safety_guard_audit"],
        "event_log": event_log,
    }
