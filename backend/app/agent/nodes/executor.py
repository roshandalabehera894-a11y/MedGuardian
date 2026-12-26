from __future__ import annotations

import asyncio
import time
from typing import Any

from app.agent.state import AuditState
from app.config import settings
from app.services.sse_manager import sse_manager
from app.tools.bill_auditor import audit_hospital_bill_math_and_prices
from app.tools.generic_lookup import lookup_generic_alternatives
from app.tools.openfda import check_openfda_interactions_and_warnings
from app.tools.rxnorm import normalize_drug_rxnorm
from app.tools.scheduler import generate_conflict_free_schedule


async def _run_with_timeout(tool_name: str, coro: Any) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        return await asyncio.wait_for(coro, timeout=settings.tool_timeout_seconds)
    except asyncio.TimeoutError:
        return {
            "tool_name": tool_name,
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "source": "verified_local_fallback",
            "data": {},
            "error_message": f"Tool timed out after {settings.tool_timeout_seconds}s.",
        }
    except Exception as exc:
        return {
            "tool_name": tool_name,
            "status": "error",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "source": "verified_local_fallback",
            "data": {},
            "error_message": str(exc),
        }


async def biomedical_and_billing_tool_executor(state: AuditState) -> dict[str, Any]:
    t0 = time.perf_counter()
    audit_id = state["audit_id"]
    iteration = int(state.get("iteration_count") or 1)
    plan = state.get("audit_plan") or {}
    selected = set(plan.get("selected_tools") or [])
    allow_fuzzy = bool(plan.get("allow_fuzzy_rxnorm", False))
    corrections = plan.get("target_corrections") or {}

    meds = state.get("extracted_medications") or []
    bills = state.get("extracted_bill_items") or []
    patient_ctx = state.get("patient_context") or {}

    await sse_manager.publish(
        audit_id,
        node="biomedical_and_billing_tool_executor",
        event_type="NODE_START",
        iteration=iteration,
        summary=f"Executing {len(selected)} tool pipeline(s) concurrently (6s timeout/tool): {', '.join(sorted(selected))}.",
    )

    new_tool_results: list[dict[str, Any]] = []
    event_log = list(state.get("event_log") or [])

    normalized_drugs = list(state.get("normalized_drugs") or [])
    drug_interactions = list(state.get("drug_interactions") or [])
    duplicate_alerts = list(state.get("duplicate_ingredient_alerts") or [])
    bill_anomalies = list(state.get("bill_anomalies") or [])
    bill_summary = dict(state.get("bill_summary") or {})
    generic_alternatives = list(state.get("generic_alternatives") or [])
    medication_schedule = list(state.get("medication_schedule") or [])
    ics_content = state.get("ics_content") or ""

    phase_a_tasks: list[Any] = []
    if "normalize_drug_rxnorm" in selected and meds:
        for med in meds:
            query_name = corrections.get(med["raw_name"], med["raw_name"])
            phase_a_tasks.append(
                _run_with_timeout(
                    "normalize_drug_rxnorm",
                    normalize_drug_rxnorm(query_name, allow_fuzzy_local=allow_fuzzy),
                )
            )
    bill_task_idx: int | None = None
    if "audit_hospital_bill_math_and_prices" in selected and bills:
        bill_task_idx = len(phase_a_tasks)
        phase_a_tasks.append(
            _run_with_timeout(
                "audit_hospital_bill_math_and_prices",
                audit_hospital_bill_math_and_prices(bills),
            )
        )

    phase_a_results = await asyncio.gather(*phase_a_tasks) if phase_a_tasks else []

    if "normalize_drug_rxnorm" in selected and meds:
        normalized_drugs = []
        rx_results = phase_a_results[: len(meds)]
        for med, rx_res in zip(meds, rx_results):
            new_tool_results.append(rx_res)
            rx_data = rx_res.get("data") or {}
            merged = {
                **med,
                "resolved": rx_data.get("resolved", False),
                "canonical_brand": rx_data.get("canonical_brand", med["raw_name"]),
                "active_ingredients": rx_data.get("active_ingredients", []),
                "drug_class": rx_data.get("drug_class", ""),
                "rxcui": rx_data.get("rxcui", ""),
                "match_type": rx_data.get("match_type", ""),
                "fuzzy_corrected_from": rx_data.get("fuzzy_corrected_from"),
                "rxnorm_source": rx_res.get("source", "verified_local_fallback"),
                "notes": rx_data.get("notes", ""),
            }
            normalized_drugs.append(merged)

            ev = await sse_manager.publish(
                audit_id,
                node="biomedical_and_billing_tool_executor",
                event_type="TOOL_RESULT",
                iteration=iteration,
                latency_ms=rx_res.get("latency_ms"),
                summary=(
                    f"RxNorm [{rx_res.get('source')}]: '{med['raw_name']}' -> "
                    + (
                        f"{merged['canonical_brand']} ({', '.join(i['name'] for i in merged['active_ingredients'])}, RxCUI {merged['rxcui']})"
                        if merged["resolved"]
                        else "UNRESOLVED (needs Critic inspection)"
                    )
                ),
                payload=rx_res,
            )
            event_log.append(ev)

    if bill_task_idx is not None and bill_task_idx < len(phase_a_results):
        bill_res = phase_a_results[bill_task_idx]
        new_tool_results.append(bill_res)
        b_data = bill_res.get("data") or {}
        bill_anomalies = b_data.get("bill_anomalies", [])
        bill_summary = b_data.get("bill_summary", {})
        bill_summary["audited_lines"] = b_data.get("audited_lines", [])

        ev = await sse_manager.publish(
            audit_id,
            node="biomedical_and_billing_tool_executor",
            event_type="TOOL_RESULT",
            iteration=iteration,
            latency_ms=bill_res.get("latency_ms"),
            summary=(
                f"Bill Auditor [deterministic_python]: Checked {bill_summary.get('line_count', 0)} line(s) — "
                f"found {bill_summary.get('anomalies_count', 0)} anomaly(ies), "
                f"₹{bill_summary.get('total_disputable_inr', 0):,.2f} disputable."
            ),
            payload=bill_res,
        )
        event_log.append(ev)

    all_ingredients = [
        ing["name"]
        for m in normalized_drugs
        for ing in m.get("active_ingredients", [])
        if ing.get("name")
    ]

    phase_b_coros: list[tuple[str, Any]] = []
    if "check_openfda_interactions_and_warnings" in selected and all_ingredients:
        phase_b_coros.append((
            "check_openfda_interactions_and_warnings",
            _run_with_timeout(
                "check_openfda_interactions_and_warnings",
                check_openfda_interactions_and_warnings(all_ingredients, normalized_drugs, patient_ctx),
            ),
        ))
    if "lookup_generic_alternatives" in selected and normalized_drugs:
        phase_b_coros.append((
            "lookup_generic_alternatives",
            _run_with_timeout(
                "lookup_generic_alternatives",
                lookup_generic_alternatives(normalized_drugs),
            ),
        ))

    if phase_b_coros:
        phase_b_results = await asyncio.gather(*(c for _, c in phase_b_coros))
        for (tname, _), res in zip(phase_b_coros, phase_b_results):
            new_tool_results.append(res)
            if tname == "check_openfda_interactions_and_warnings":
                d = res.get("data") or {}
                drug_interactions = d.get("drug_interactions", [])
                duplicate_alerts = d.get("duplicate_ingredient_alerts", [])
                ev = await sse_manager.publish(
                    audit_id,
                    node="biomedical_and_billing_tool_executor",
                    event_type="TOOL_RESULT",
                    iteration=iteration,
                    latency_ms=res.get("latency_ms"),
                    summary=(
                        f"OpenFDA & Dose Engine [{res.get('source')}]: Checked {len(d.get('ingredients_checked', []))} molecule(s) -> "
                        f"{len(drug_interactions)} interaction(s), {len(duplicate_alerts)} duplicate/cumulative dose alert(s)."
                    ),
                    payload=res,
                )
                event_log.append(ev)
            elif tname == "lookup_generic_alternatives":
                d = res.get("data") or {}
                generic_alternatives = d.get("generic_alternatives", [])
                ev = await sse_manager.publish(
                    audit_id,
                    node="biomedical_and_billing_tool_executor",
                    event_type="TOOL_RESULT",
                    iteration=iteration,
                    latency_ms=res.get("latency_ms"),
                    summary=(
                        f"Jan Aushadhi Generic Lookup: Mapped {len(generic_alternatives)} medicine(s) "
                        f"with est. ₹{d.get('total_estimated_monthly_savings_inr', 0):,.0f}/mo savings."
                    ),
                    payload=res,
                )
                event_log.append(ev)

    if "generate_conflict_free_schedule" in selected and normalized_drugs:
        sched_res = await _run_with_timeout(
            "generate_conflict_free_schedule",
            generate_conflict_free_schedule(normalized_drugs, drug_interactions),
        )
        new_tool_results.append(sched_res)
        sd = sched_res.get("data") or {}
        medication_schedule = sd.get("medication_schedule", [])
        ics_content = sd.get("ics_content", "")
        ev = await sse_manager.publish(
            audit_id,
            node="biomedical_and_billing_tool_executor",
            event_type="TOOL_RESULT",
            iteration=iteration,
            latency_ms=sched_res.get("latency_ms"),
            summary=f"Schedule Engine: Generated {len(medication_schedule)} conflict-free daily dose slot(s) + RFC 5545 .ics calendar.",
            payload={"slot_count": len(medication_schedule), "spacing_conflicts_resolved": sd.get("spacing_conflicts_resolved", 0)},
        )
        event_log.append(ev)

    total_latency = int((time.perf_counter() - t0) * 1000)
    ev_done = await sse_manager.publish(
        audit_id,
        node="biomedical_and_billing_tool_executor",
        event_type="NODE_COMPLETE",
        iteration=iteration,
        latency_ms=total_latency,
        summary=f"Completed {len(new_tool_results)} tool execution(s) in {total_latency}ms.",
    )
    event_log.append(ev_done)

    existing_results = list(state.get("tool_results") or [])
    existing_results.extend(new_tool_results)

    return {
        "normalized_drugs": normalized_drugs,
        "tool_results": existing_results,
        "drug_interactions": drug_interactions,
        "duplicate_ingredient_alerts": duplicate_alerts,
        "bill_anomalies": bill_anomalies,
        "bill_summary": bill_summary,
        "generic_alternatives": generic_alternatives,
        "medication_schedule": medication_schedule,
        "ics_content": ics_content,
        "event_log": event_log,
    }
