from __future__ import annotations

import asyncio
import base64
import uuid
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from app.agent.graph import medguardian_graph
from app.agent.state import AuditState
from app.config import settings
from app.db.repository import get_audit_session, list_reminders, save_audit_session
from app.services.demo_scenarios import get_demo_scenario, list_demo_scenarios
from app.services.pdf_dossier import generate_audit_pdf_dossier
from app.services.sse_manager import sse_manager
from app.tools.scheduler import build_ics_calendar

router = APIRouter(prefix="/api", tags=["audits"])


class DocumentInput(BaseModel):
    doc_id: str | None = None
    filename: str = "pasted_document.txt"
    doc_type: str = "auto"
    mime_type: str = "text/plain"
    text_content: str = ""
    base64_content: str = ""
    prescriber_hint: str = ""


class CreateAuditRequest(BaseModel):
    demo_scenario_id: str | None = None
    patient_context: dict[str, Any] = Field(default_factory=dict)
    documents: list[DocumentInput] = Field(default_factory=list)
    raw_text: str = ""
    sync: bool = False


async def _execute_audit_graph(audit_id: str, initial_state: AuditState) -> dict[str, Any]:
    try:
        result = await medguardian_graph.ainvoke(initial_state)
        await sse_manager.mark_complete(
            audit_id,
            final_payload={
                "audit_id": audit_id,
                "safety_status": result.get("safety_status", "REVIEW_NEEDED"),
                "hitl_status": result.get("hitl_status", "PENDING_APPROVAL"),
                "iteration_count": result.get("iteration_count", 1),
            },
        )
        return dict(result)
    except Exception as exc:
        await sse_manager.publish(
            audit_id,
            node="system",
            event_type="AUDIT_ERROR",
            summary=f"Audit pipeline error: {exc}",
            payload={"error": str(exc)},
        )
        await sse_manager.mark_complete(audit_id, final_payload={"error": str(exc)})
        raise


@router.get("/demos")
async def get_demos() -> dict[str, Any]:
    return {"scenarios": list_demo_scenarios()}


@router.post("/audits")
async def create_audit(req: CreateAuditRequest) -> dict[str, Any]:
    audit_id = f"aud-{uuid.uuid4().hex[:10]}"
    patient_ctx = dict(req.patient_context or {})
    docs: list[dict[str, Any]] = []

    if req.demo_scenario_id:
        sc = get_demo_scenario(req.demo_scenario_id)
        if not sc:
            raise HTTPException(status_code=404, detail=f"Unknown demo scenario: {req.demo_scenario_id}")
        docs = [dict(d) for d in sc["documents"]]
        merged_ctx = dict(sc["patient_context"])
        merged_ctx.update({k: v for k, v in patient_ctx.items() if v})
        patient_ctx = merged_ctx
    else:
        for idx, d in enumerate(req.documents[:3], start=1):
            item = d.model_dump()
            item["doc_id"] = item.get("doc_id") or f"doc-{idx}"
            docs.append(item)
        if req.raw_text.strip() and len(docs) < 3:
            docs.append({
                "doc_id": f"doc-{len(docs) + 1}",
                "filename": "pasted_notes.txt",
                "doc_type": "auto",
                "mime_type": "text/plain",
                "text_content": req.raw_text.strip(),
                "base64_content": "",
                "prescriber_hint": "Pasted Document",
            })

    if not docs:
        raise HTTPException(status_code=400, detail="Provide at least one document, raw_text, or demo_scenario_id.")

    initial_state: AuditState = {
        "audit_id": audit_id,
        "patient_context": patient_ctx,
        "uploaded_documents": docs[:3],
        "extracted_medications": [],
        "extracted_bill_items": [],
        "audit_plan": {},
        "normalized_drugs": [],
        "tool_results": [],
        "drug_interactions": [],
        "duplicate_ingredient_alerts": [],
        "bill_anomalies": [],
        "bill_summary": {},
        "generic_alternatives": [],
        "critic_feedback": "",
        "critic_loop_needed": False,
        "critic_resolved_corrections": {},
        "iteration_count": 1,
        "max_iterations": settings.max_iterations,
        "safety_status": "REVIEW_NEEDED",
        "medication_schedule": [],
        "ics_content": "",
        "drafted_dispute_email": "",
        "doctor_questions": [],
        "hitl_status": "PENDING_APPROVAL",
        "event_log": [],
    }

    sse_manager.reset(audit_id)
    await save_audit_session(audit_id, dict(initial_state), hitl_status="PENDING_APPROVAL")

    if req.sync:
        result = await _execute_audit_graph(audit_id, initial_state)
        return {"audit_id": audit_id, "status": "completed", "result": result}

    asyncio.create_task(_execute_audit_graph(audit_id, initial_state))
    return {
        "audit_id": audit_id,
        "status": "running",
        "stream_url": f"/api/audits/{audit_id}/stream",
    }


@router.post("/audits/upload")
async def create_audit_upload(
    files: list[UploadFile] = File(default=[]),
    raw_text: str = Form(default=""),
    age_group: str = Form(default="Senior 65+"),
    allergies: str = Form(default=""),
    conditions: str = Form(default=""),
) -> dict[str, Any]:
    docs: list[DocumentInput] = []
    for idx, f in enumerate(files[:3], start=1):
        raw_bytes = await f.read()
        mime = f.content_type or "application/octet-stream"
        text_content = ""
        b64 = ""
        if mime.startswith("text/") or (f.filename or "").lower().endswith((".txt", ".csv")):
            text_content = raw_bytes.decode("utf-8", errors="ignore")
        else:
            b64 = base64.b64encode(raw_bytes).decode("utf-8")
        docs.append(
            DocumentInput(
                doc_id=f"upload-{idx}",
                filename=f.filename or f"upload_{idx}",
                doc_type="auto",
                mime_type=mime,
                text_content=text_content,
                base64_content=b64,
                prescriber_hint=f.filename or f"Uploaded File #{idx}",
            )
        )

    req = CreateAuditRequest(
        documents=docs,
        raw_text=raw_text,
        patient_context={
            "age_group": age_group,
            "allergies": [a.strip() for a in allergies.split(",") if a.strip()],
            "existing_conditions": [c.strip() for c in conditions.split(",") if c.strip()],
        },
        sync=False,
    )
    return await create_audit(req)


@router.get("/audits/{audit_id}/stream")
async def stream_audit(audit_id: str) -> StreamingResponse:
    return StreamingResponse(
        sse_manager.subscribe(audit_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/audits/{audit_id}")
async def get_audit(audit_id: str) -> dict[str, Any]:
    session = await get_audit_session(audit_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Audit {audit_id} not found.")
    return session


@router.get("/audits/{audit_id}/dossier.pdf")
async def download_audit_pdf(audit_id: str) -> Response:
    session = await get_audit_session(audit_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Audit {audit_id} not found.")
    pdf_bytes, sha256_hex = generate_audit_pdf_dossier(session)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="MedGuardian_Audit_{audit_id}.pdf"',
            "X-MedGuardian-SHA256": sha256_hex,
        },
    )


@router.get("/audits/{audit_id}/schedule.ics")
async def download_audit_ics(
    audit_id: str,
    include_checkups: bool = Query(default=True),
) -> Response:
    session = await get_audit_session(audit_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Audit {audit_id} not found.")
    schedule = session.get("medication_schedule") or []
    checkups = await list_reminders(kind="checkup") if include_checkups else []
    ics = build_ics_calendar(schedule, checkups=checkups)
    return Response(
        content=ics.encode("utf-8"),
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="MedGuardian_Schedule_{audit_id}.ics"',
        },
    )
