from __future__ import annotations

import time
from typing import Any

from app.agent.state import AuditState
from app.services.sse_manager import sse_manager


async def audit_planner_agent(state: AuditState) -> dict[str, Any]:
    t0 = time.perf_counter()
    audit_id = state["audit_id"]
    iteration = int(state.get("iteration_count") or 1)
    meds = state.get("extracted_medications") or []
    bills = state.get("extracted_bill_items") or []
    critic_feedback = (state.get("critic_feedback") or "").strip()
    corrections = state.get("critic_resolved_corrections") or {}

    await sse_manager.publish(
        audit_id,
        node="audit_planner_agent",
        event_type="NODE_START",
        iteration=iteration,
        summary=f"Planning Iteration {iteration}/{state.get('max_iterations', 3)} tool execution strategy.",
    )

    selected_tools: list[str] = []
    reasoning_parts: list[str] = []
    allow_fuzzy_rxnorm = False

    if iteration == 1:
        if meds:
            selected_tools.extend([
                "normalize_drug_rxnorm",
                "check_openfda_interactions_and_warnings",
                "lookup_generic_alternatives",
                "generate_conflict_free_schedule",
            ])
            reasoning_parts.append(
                f"Detected {len(meds)} prescription medication(s); scheduling RxNorm normalization, "
                "OpenFDA interaction/cumulative-mg audit, Jan Aushadhi generic lookup, and conflict-free schedule generation."
            )
        else:
            reasoning_parts.append("No prescription medications detected; skipping biomedical & scheduling tools.")

        if bills:
            selected_tools.append("audit_hospital_bill_math_and_prices")
            reasoning_parts.append(
                f"Detected {len(bills)} hospital/pharmacy bill line item(s); scheduling deterministic Python accounting & NPPA/Jan Aushadhi benchmark audit."
            )
        else:
            reasoning_parts.append("No hospital bill lines detected; skipping billing math engine.")
    else:
        allow_fuzzy_rxnorm = True
        reasoning_parts.append(f"Incorporating Critic self-correction feedback (Iteration {iteration}): {critic_feedback}")
        if meds:
            selected_tools.extend([
                "normalize_drug_rxnorm",
                "check_openfda_interactions_and_warnings",
                "lookup_generic_alternatives",
                "generate_conflict_free_schedule",
            ])
            reasoning_parts.append(
                "Enabling fuzzy regional/combo brand repair in RxNorm lookup and re-running OpenFDA bleeding/overdose checks "
                "and schedule conflict resolution with newly unpacked active ingredients."
            )
        if bills and (not state.get("bill_summary") or "bill" in critic_feedback.lower()):
            selected_tools.append("audit_hospital_bill_math_and_prices")
            reasoning_parts.append("Re-verifying hospital bill calculations per Critic request.")
        elif bills:
            reasoning_parts.append("Hospital bill deterministic audit already verified on Iteration 1; skipping redundant billing pass.")

    audit_plan = {
        "iteration": iteration,
        "selected_tools": selected_tools,
        "allow_fuzzy_rxnorm": allow_fuzzy_rxnorm,
        "target_corrections": corrections,
        "reasoning": " ".join(reasoning_parts),
    }

    latency_ms = int((time.perf_counter() - t0) * 1000)
    ev = await sse_manager.publish(
        audit_id,
        node="audit_planner_agent",
        event_type="NODE_COMPLETE",
        iteration=iteration,
        latency_ms=latency_ms,
        summary=audit_plan["reasoning"],
        payload=audit_plan,
    )

    event_log = list(state.get("event_log") or [])
    event_log.append(ev)

    return {
        "audit_plan": audit_plan,
        "event_log": event_log,
    }
