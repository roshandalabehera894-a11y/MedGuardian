from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.db.database import get_db


async def save_audit_session(
    audit_id: str,
    state: dict[str, Any],
    hitl_status: str = "PENDING_APPROVAL",
    pdf_sha256: str = "",
    db_path: str | None = None,
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    conn = await get_db(db_path)
    try:
        await conn.execute(
            """
            INSERT INTO audit_sessions (audit_id, created_at, updated_at, state_json, hitl_status, pdf_sha256)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(audit_id) DO UPDATE SET
                updated_at = excluded.updated_at,
                state_json = excluded.state_json,
                hitl_status = excluded.hitl_status,
                pdf_sha256 = CASE WHEN excluded.pdf_sha256 != '' THEN excluded.pdf_sha256 ELSE audit_sessions.pdf_sha256 END
            """,
            (audit_id, now, now, json.dumps(state, default=str), hitl_status, pdf_sha256),
        )
        await conn.commit()
    finally:
        await conn.close()


async def get_audit_session(audit_id: str, db_path: str | None = None) -> dict[str, Any] | None:
    conn = await get_db(db_path)
    try:
        cur = await conn.execute(
            "SELECT * FROM audit_sessions WHERE audit_id = ?",
            (audit_id,),
        )
        row = await cur.fetchone()
        if not row:
            return None
        state = json.loads(row["state_json"])
        state["hitl_status"] = row["hitl_status"]
        state["idempotency_key"] = row["idempotency_key"]
        state["approved_at"] = row["approved_at"]
        state["approved_email_text"] = row["approved_email_text"]
        state["pdf_sha256"] = row["pdf_sha256"] or state.get("pdf_sha256", "")
        return state
    finally:
        await conn.close()


async def approve_audit_hitl(
    audit_id: str,
    idempotency_key: str,
    confirmed_non_diagnostic: bool,
    edited_dispute_email: str,
    action: str = "APPROVE",
    db_path: str | None = None,
) -> dict[str, Any]:
    if not confirmed_non_diagnostic and action.upper() == "APPROVE":
        raise ValueError("User must confirm understanding of the non-diagnostic decision-support notice.")

    conn = await get_db(db_path)
    try:
        cur = await conn.execute("SELECT * FROM audit_sessions WHERE audit_id = ?", (audit_id,))
        row = await cur.fetchone()
        if not row:
            raise KeyError(f"Audit session {audit_id} not found.")

        if row["idempotency_key"] == idempotency_key:
            return {
                "audit_id": audit_id,
                "hitl_status": row["hitl_status"],
                "idempotency_key": idempotency_key,
                "idempotent_replay": True,
                "approved_at": row["approved_at"],
                "message": "Already processed with this idempotency key; duplicate dispatch prevented.",
            }

        if row["hitl_status"] == "EXECUTED" and row["idempotency_key"]:
            return {
                "audit_id": audit_id,
                "hitl_status": "EXECUTED",
                "idempotency_key": row["idempotency_key"],
                "idempotent_replay": True,
                "approved_at": row["approved_at"],
                "message": "Audit action was already executed previously; duplicate dispatch blocked.",
            }

        now = datetime.now(timezone.utc).isoformat()
        new_status = "REJECTED" if action.upper() == "REJECT" else "EXECUTED"

        state = json.loads(row["state_json"])
        state["hitl_status"] = new_status
        if edited_dispute_email:
            state["drafted_dispute_email"] = edited_dispute_email
        event_log = list(state.get("event_log", []))
        event_log.append({
            "timestamp": now,
            "node": "human_in_the_loop_gate",
            "event_type": "HITL_DECISION",
            "iteration": state.get("iteration_count", 1),
            "summary": f"Human-in-the-loop gate resolved as {new_status} (idempotency_key={idempotency_key}).",
            "payload": {
                "action": action.upper(),
                "idempotency_key": idempotency_key,
                "confirmed_non_diagnostic": confirmed_non_diagnostic,
                "dispatch_channel": "Verified Draft & Audit Log Sealed",
            },
        })
        state["event_log"] = event_log

        await conn.execute(
            """
            UPDATE audit_sessions
            SET hitl_status = ?, idempotency_key = ?, approved_at = ?, approved_email_text = ?,
                state_json = ?, updated_at = ?
            WHERE audit_id = ?
            """,
            (new_status, idempotency_key, now, edited_dispute_email, json.dumps(state, default=str), now, audit_id),
        )
        await conn.commit()

        return {
            "audit_id": audit_id,
            "hitl_status": new_status,
            "idempotency_key": idempotency_key,
            "idempotent_replay": False,
            "approved_at": now,
            "message": (
                "Dispute email and care plan approved, sealed with idempotency lock, and marked EXECUTED."
                if new_status == "EXECUTED"
                else "External action rejected by human reviewer."
            ),
        }
    finally:
        await conn.close()


async def list_reminders(kind: str | None = None, db_path: str | None = None) -> list[dict[str, Any]]:
    conn = await get_db(db_path)
    try:
        if kind in ("medicine", "checkup"):
            cur = await conn.execute(
                "SELECT * FROM reminders WHERE kind = ? ORDER BY active DESC, schedule_time ASC",
                (kind,),
            )
        else:
            cur = await conn.execute("SELECT * FROM reminders ORDER BY kind ASC, schedule_time ASC")
        rows = await cur.fetchall()
        return [dict(r) for r in rows]
    finally:
        await conn.close()


async def create_reminder(data: dict[str, Any], db_path: str | None = None) -> dict[str, Any]:
    rid = data.get("id") or f"rem-{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    conn = await get_db(db_path)
    try:
        await conn.execute(
            """
            INSERT OR REPLACE INTO reminders
            (id, audit_id, kind, title, subtitle, dosage_or_prep, time_of_day, schedule_time,
             recurrence, day_of_week, day_of_month, food_instruction, voice_prompt, doctor_notes, active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rid,
                data.get("audit_id"),
                data.get("kind", "medicine"),
                data["title"],
                data.get("subtitle", ""),
                data.get("dosage_or_prep", ""),
                data.get("time_of_day", "Morning"),
                data.get("schedule_time", "08:00"),
                data.get("recurrence", "daily"),
                data.get("day_of_week", ""),
                int(data.get("day_of_month", 1) or 1),
                data.get("food_instruction", ""),
                data.get("voice_prompt", f"Reminder: Time for {data['title']}."),
                data.get("doctor_notes", ""),
                1 if data.get("active", True) else 0,
                now,
            ),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM reminders WHERE id = ?", (rid,))
        return dict(await cur.fetchone())
    finally:
        await conn.close()


async def delete_reminder(reminder_id: str, db_path: str | None = None) -> bool:
    conn = await get_db(db_path)
    try:
        cur = await conn.execute("DELETE FROM reminders WHERE id = ?", (reminder_id,))
        await conn.commit()
        return cur.rowcount > 0
    finally:
        await conn.close()


async def toggle_reminder(reminder_id: str, active: bool, db_path: str | None = None) -> dict[str, Any] | None:
    conn = await get_db(db_path)
    try:
        await conn.execute("UPDATE reminders SET active = ? WHERE id = ?", (1 if active else 0, reminder_id))
        await conn.commit()
        cur = await conn.execute("SELECT * FROM reminders WHERE id = ?", (reminder_id,))
        row = await cur.fetchone()
        return dict(row) if row else None
    finally:
        await conn.close()


async def log_adherence(
    reminder_id: str, status: str, note: str = "", db_path: str | None = None
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    conn = await get_db(db_path)
    try:
        await conn.execute(
            "INSERT INTO adherence_logs (reminder_id, status, note, logged_at) VALUES (?, ?, ?, ?)",
            (reminder_id, status.upper(), note, now),
        )
        await conn.commit()
        return {"reminder_id": reminder_id, "status": status.upper(), "note": note, "logged_at": now}
    finally:
        await conn.close()


async def get_adherence_summary(db_path: str | None = None) -> dict[str, Any]:
    conn = await get_db(db_path)
    try:
        cur = await conn.execute(
            """
            SELECT status, COUNT(*) as cnt
            FROM adherence_logs
            WHERE logged_at >= datetime('now', '-7 days')
            GROUP BY status
            """
        )
        counts = {row["status"]: row["cnt"] for row in await cur.fetchall()}
        taken = counts.get("TAKEN", 0)
        snoozed = counts.get("SNOOZED", 0)
        skipped = counts.get("SKIPPED", 0)
        total = taken + skipped
        rate = round((taken / total) * 100, 1) if total > 0 else 100.0

        recent_cur = await conn.execute(
            """
            SELECT a.id, a.reminder_id, r.title, a.status, a.note, a.logged_at
            FROM adherence_logs a
            LEFT JOIN reminders r ON a.reminder_id = r.id
            ORDER BY a.logged_at DESC LIMIT 15
            """
        )
        recent = [dict(r) for r in await recent_cur.fetchall()]
        return {
            "taken_count": taken,
            "snoozed_count": snoozed,
            "skipped_count": skipped,
            "adherence_percent": rate,
            "recent_logs": recent,
        }
    finally:
        await conn.close()


async def search_knowledge_base(query: str, limit: int = 8, db_path: str | None = None) -> dict[str, Any]:
    q = (query or "").strip()
    conn = await get_db(db_path)
    try:
        brands: list[dict[str, Any]] = []
        monographs: list[dict[str, Any]] = []
        pricing: list[dict[str, Any]] = []

        if not q:
            cur = await conn.execute("SELECT * FROM drug_monographs ORDER BY generic_name ASC LIMIT ?", (limit,))
            monographs = [dict(r) for r in await cur.fetchall()]
            cur_b = await conn.execute("SELECT * FROM drug_brand_catalog ORDER BY brand_name ASC LIMIT ?", (limit,))
            for r in await cur_b.fetchall():
                d = dict(r)
                d["active_ingredients"] = json.loads(d.pop("active_ingredients_json"))
                brands.append(d)
            return {"query": q, "brands": brands, "monographs": monographs, "pricing": pricing}

        like = f"%{q.lower()}%"
        cur_b = await conn.execute(
            """
            SELECT * FROM drug_brand_catalog
            WHERE LOWER(brand_name) LIKE ? OR LOWER(active_ingredients_json) LIKE ? OR LOWER(drug_class) LIKE ?
            LIMIT ?
            """,
            (like, like, like, limit),
        )
        for r in await cur_b.fetchall():
            d = dict(r)
            d["active_ingredients"] = json.loads(d.pop("active_ingredients_json"))
            brands.append(d)

        safe_fts = " ".join(tok for tok in q.replace('"', "").replace("'", "").split() if tok.isalnum())
        if safe_fts:
            try:
                cur_m = await conn.execute(
                    """
                    SELECT m.* FROM drug_monographs m
                    JOIN drug_monographs_fts f ON m.id = f.rowid
                    WHERE drug_monographs_fts MATCH ?
                    LIMIT ?
                    """,
                    (f"{safe_fts}*", limit),
                )
                monographs = [dict(r) for r in await cur_m.fetchall()]
            except Exception:
                monographs = []

        if not monographs:
            cur_m = await conn.execute(
                """
                SELECT * FROM drug_monographs
                WHERE LOWER(generic_name) LIKE ? OR LOWER(drug_class) LIKE ? OR LOWER(indications) LIKE ?
                LIMIT ?
                """,
                (like, like, like, limit),
            )
            monographs = [dict(r) for r in await cur_m.fetchall()]

        cur_p = await conn.execute(
            """
            SELECT * FROM reference_pricing
            WHERE LOWER(item_key) LIKE ? OR LOWER(display_name) LIKE ? OR LOWER(generic_name) LIKE ?
            LIMIT ?
            """,
            (like, like, like, limit),
        )
        pricing = [dict(r) for r in await cur_p.fetchall()]

        return {"query": q, "brands": brands, "monographs": monographs, "pricing": pricing}
    finally:
        await conn.close()
