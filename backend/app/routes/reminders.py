from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.db.repository import (
    create_reminder,
    delete_reminder,
    get_adherence_summary,
    get_audit_session,
    list_reminders,
    log_adherence,
    toggle_reminder,
)
from app.tools.scheduler import build_ics_calendar

router = APIRouter(prefix="/api/reminders", tags=["reminders"])


class ReminderCreateRequest(BaseModel):
    kind: Literal["medicine", "checkup"] = "medicine"
    title: str = Field(..., min_length=1)
    subtitle: str = ""
    dosage_or_prep: str = ""
    time_of_day: str = "Morning"
    schedule_time: str = "08:00"
    recurrence: Literal["daily", "weekly", "monthly"] = "daily"
    day_of_week: str = ""
    day_of_month: int = 1
    food_instruction: str = ""
    voice_prompt: str = ""
    doctor_notes: str = ""
    audit_id: str | None = None


class ReminderToggleRequest(BaseModel):
    active: bool


class AdherenceLogRequest(BaseModel):
    status: Literal["TAKEN", "SNOOZED", "SKIPPED"]
    note: str = ""


@router.get("")
async def get_reminders(kind: str | None = Query(default=None)) -> dict[str, Any]:
    items = await list_reminders(kind=kind)
    adherence = await get_adherence_summary()
    return {"reminders": items, "adherence": adherence}


@router.post("")
async def add_reminder(req: ReminderCreateRequest) -> dict[str, Any]:
    created = await create_reminder(req.model_dump())
    return {"reminder": created}


@router.post("/sync/{audit_id}")
async def sync_audit_schedule_to_reminders(audit_id: str) -> dict[str, Any]:
    session = await get_audit_session(audit_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Audit {audit_id} not found.")
    schedule = session.get("medication_schedule") or []
    created_items: list[dict[str, Any]] = []
    for idx, slot in enumerate(schedule, start=1):
        rem = await create_reminder({
            "id": f"rem-{audit_id}-{idx}",
            "audit_id": audit_id,
            "kind": "medicine",
            "title": slot["medication"],
            "subtitle": ", ".join(slot.get("active_ingredients", [])),
            "dosage_or_prep": slot.get("dosage", ""),
            "time_of_day": slot.get("time_of_day", "Morning"),
            "schedule_time": slot.get("time_24h", "08:30"),
            "recurrence": "daily",
            "food_instruction": slot.get("food_instruction", ""),
            "voice_prompt": slot.get("voice_prompt", f"Time to take {slot['medication']}."),
            "doctor_notes": slot.get("spacing_note", ""),
            "active": True,
        })
        created_items.append(rem)
    return {"synced_count": len(created_items), "reminders": created_items}


@router.patch("/{reminder_id}")
async def patch_reminder(reminder_id: str, req: ReminderToggleRequest) -> dict[str, Any]:
    updated = await toggle_reminder(reminder_id, req.active)
    if not updated:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    return {"reminder": updated}


@router.delete("/{reminder_id}")
async def remove_reminder(reminder_id: str) -> dict[str, Any]:
    ok = await delete_reminder(reminder_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    return {"deleted": True, "id": reminder_id}


@router.post("/{reminder_id}/log")
async def record_adherence(reminder_id: str, req: AdherenceLogRequest) -> dict[str, Any]:
    entry = await log_adherence(reminder_id, req.status, req.note)
    summary = await get_adherence_summary()
    return {"logged": entry, "adherence": summary}


@router.get("/export.ics")
async def export_all_reminders_ics() -> Response:
    meds = await list_reminders(kind="medicine")
    checkups = await list_reminders(kind="checkup")
    sched_like = [
        {
            "medication": m["title"],
            "dosage": m["dosage_or_prep"],
            "time_of_day": m["time_of_day"],
            "time_24h": m["schedule_time"],
            "food_instruction": m["food_instruction"],
            "spacing_note": m["doctor_notes"],
            "duration_days": 30,
        }
        for m in meds
        if m.get("active")
    ]
    ics = build_ics_calendar(sched_like, checkups=[c for c in checkups if c.get("active")])
    return Response(
        content=ics.encode("utf-8"),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="MedGuardian_Daily_Alarms_and_Checkups.ics"'},
    )
