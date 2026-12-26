from __future__ import annotations

import time
from typing import Any

from app.agent.state import AuditState
from app.db.repository import save_audit_session
from app.services.sse_manager import sse_manager


async def human_in_the_loop_gate(state: AuditState) -> dict[str, Any]:
    t0 = time.perf_counter()
    audit_id = state["audit_id"]
    iteration = int(state.get("iteration_count") or 1)

    await sse_manager.publish(
        audit_id,
        node="human_in_the_loop_gate",
        event_type="NODE_START",
        iteration=iteration,
        summary="Pausing at Human-in-the-Loop (HITL) approval gate — persisting audit session to SQLite.",
    )

    event_log = list(state.get("event_log") or [])
    latency_ms = int((time.perf_counter() - t0) * 1000)

    ev = await sse_manager.publish(
        audit_id,
        node="human_in_the_loop_gate",
        event_type="HITL_PAUSED",
        iteration=iteration,
        latency_ms=latency_ms,
        summary="Audit persisted as PENDING_APPROVAL. Awaiting explicit human confirmation & idempotency key.",
        payload={
            "hitl_status": "PENDING_APPROVAL",
            "safety_status": state.get("safety_status", "REVIEW_NEEDED"),
            "pdf_sha256": state.get("pdf_sha256", ""),
        },
    )
    event_log.append(ev)

    final_state = {
        **state,
        "hitl_status": "PENDING_APPROVAL",
        "event_log": event_log,
    }
    await save_audit_session(
        audit_id=audit_id,
        state=final_state,
        hitl_status="PENDING_APPROVAL",
        pdf_sha256=state.get("pdf_sha256", ""),
    )

    return {
        "hitl_status": "PENDING_APPROVAL",
        "event_log": event_log,
    }
