from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from typing import Any

from icalendar import Alarm, Calendar, Event


def _slot_meta(slot_key: str) -> tuple[str, str]:
    mapping = {
        "before_breakfast_early": ("Before Breakfast", "06:30"),
        "before_breakfast": ("Before Breakfast", "07:30"),
        "breakfast": ("Morning", "08:30"),
        "lunch": ("Afternoon", "13:30"),
        "evening": ("Evening", "18:00"),
        "dinner": ("Evening", "20:30"),
        "bedtime": ("Bedtime", "22:00"),
    }
    return mapping[slot_key]


def build_ics_calendar(
    schedule: list[dict[str, Any]],
    checkups: list[dict[str, Any]] | None = None,
    calendar_name: str = "MedGuardian Conflict-Free Medication Schedule",
) -> str:
    cal = Calendar()
    cal.add("prodid", "-//MedGuardian//Autonomous Safety & Medication Scheduler//EN")
    cal.add("version", "2.0")
    cal.add("x-wr-calname", calendar_name)

    today = datetime.now(timezone.utc).date()

    for idx, entry in enumerate(schedule, start=1):
        hh, mm = (entry.get("time_24h") or "08:30").split(":")
        start_dt = datetime(today.year, today.month, today.day, int(hh), int(mm), tzinfo=timezone.utc)
        end_dt = start_dt + timedelta(minutes=15)

        ev = Event()
        ev.add("uid", f"medguardian-med-{idx}-{int(start_dt.timestamp())}@medguardian.ai")
        ev.add("summary", f"Take {entry['medication']} ({entry.get('dosage', '')})".strip())
        desc_parts = [
            f"Time Slot: {entry.get('time_of_day', 'Morning')} ({entry.get('time_24h', '08:30')})",
            f"Food/Timing: {entry.get('food_instruction', 'With water')}",
        ]
        if entry.get("spacing_note"):
            desc_parts.append(f"Absorption/Safety Note: {entry['spacing_note']}")
        desc_parts.append("Confirm any medication changes with your prescribing doctor.")
        ev.add("description", "\n".join(desc_parts))
        ev.add("dtstart", start_dt)
        ev.add("dtend", end_dt)
        ev.add("dtstamp", datetime.now(timezone.utc))
        ev.add("rrule", {"freq": "daily", "count": int(entry.get("duration_days") or 30)})

        alarm = Alarm()
        alarm.add("action", "DISPLAY")
        alarm.add("description", f"MedGuardian Alarm: Time to take {entry['medication']}")
        alarm.add("trigger", timedelta(minutes=-5))
        ev.add_component(alarm)

        cal.add_component(ev)

    for idx, chk in enumerate(checkups or [], start=1):
        hh, mm = (chk.get("schedule_time") or "09:00").split(":")
        start_dt = datetime(today.year, today.month, today.day, int(hh), int(mm), tzinfo=timezone.utc) + timedelta(days=1)
        ev = Event()
        ev.add("uid", f"medguardian-chk-{idx}-{int(start_dt.timestamp())}@medguardian.ai")
        ev.add("summary", f"Health Check-Up: {chk.get('title', 'Medical Review')}")
        ev.add("description", chk.get("dosage_or_prep") or "Bring your MedGuardian Doctor Questions Sheet.")
        ev.add("dtstart", start_dt)
        ev.add("dtend", start_dt + timedelta(minutes=45))
        ev.add("dtstamp", datetime.now(timezone.utc))
        freq = "weekly" if chk.get("recurrence") == "weekly" else "monthly"
        ev.add("rrule", {"freq": freq, "count": 12})

        alarm = Alarm()
        alarm.add("action", "DISPLAY")
        alarm.add("description", f"Upcoming Check-Up: {chk.get('title', 'Health Check-Up')}")
        alarm.add("trigger", timedelta(hours=-2))
        ev.add_component(alarm)
        cal.add_component(ev)

    return cal.to_ical().decode("utf-8")


async def generate_conflict_free_schedule(
    normalized_meds: list[dict[str, Any]],
    interactions: list[dict[str, Any]],
) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        all_ing_names = {
            ing.get("name", "").lower()
            for med in normalized_meds
            for ing in med.get("active_ingredients", [])
        }
        has_thyroid = "levothyroxine" in all_ing_names
        has_antibiotic = any(x in all_ing_names for x in ("amoxicillin", "ciprofloxacin", "azithromycin"))

        schedule: list[dict[str, Any]] = []

        for med in normalized_meds:
            brand = med.get("canonical_brand") or med.get("raw_name") or "Medication"
            ing_names = [i.get("name", "").lower() for i in med.get("active_ingredients", [])]
            freq = str(med.get("frequency") or "OD").upper()
            doses_per_day = int(round(float(med.get("doses_per_day") or 1)))
            dosage = med.get("strength_display") or (f"{int(med['strength_mg'])} mg" if med.get("strength_mg") else "As prescribed")
            duration_days = int(med.get("duration_days") or 30)

            slots: list[tuple[str, str, str]] = []

            if "levothyroxine" in ing_names:
                slots.append((
                    "before_breakfast_early",
                    "Empty stomach with plain water (30–60 min before breakfast)",
                    "Spaced 7 hours away from Calcium/Iron to prevent absorption blocking.",
                ))
            elif any(x in ing_names for x in ("pantoprazole", "omeprazole")):
                slots.append((
                    "before_breakfast",
                    "30 minutes before breakfast",
                    "Optimal acid suppression when taken before the first meal.",
                ))
            elif any(x in ing_names for x in ("calcium carbonate", "calcium", "iron")):
                note = (
                    "Moved to Lunch (1:30 PM) — spaced 7 hours after Thyronorm and separated from morning/night antibiotics."
                    if (has_thyroid or has_antibiotic)
                    else "Take with lunch for optimal absorption."
                )
                slots.append(("lunch", "With lunch meal", note))
            elif any(x in ing_names for x in ("atorvastatin", "montelukast")):
                slots.append(("bedtime", "After dinner / at bedtime", "Consistent evening dosing supports lipid/nighttime control."))
            elif any(x in ing_names for x in ("amoxicillin", "ciprofloxacin", "azithromycin")):
                if doses_per_day >= 3:
                    slots = [
                        ("breakfast", "At start of breakfast", "Spaced away from Calcium/Iron supplements."),
                        ("lunch", "At start of lunch", "Complete the full prescribed antibiotic course."),
                        ("dinner", "At start of dinner", "Take with food to minimize stomach upset."),
                    ]
                elif doses_per_day == 2:
                    slots = [
                        ("breakfast", "At start of breakfast", "Spaced 5 hours away from Lunch Calcium/Iron."),
                        ("dinner", "At start of dinner", "12-hour interval from morning dose; take with food."),
                    ]
                else:
                    slots.append(("breakfast", "With breakfast", "Spaced away from Lunch mineral supplements."))
            elif any(x in ing_names for x in ("aspirin", "clopidogrel")):
                slots.append((
                    "breakfast",
                    "After breakfast with water",
                    "Cardioprotective therapy — confirm any pain-medicine combinations with your cardiologist.",
                ))
            else:
                if doses_per_day >= 3 or "TID" in freq or "TDS" in freq:
                    slots = [
                        ("breakfast", "After breakfast", "Verify total daily dose with your doctor."),
                        ("lunch", "After lunch", "Maintain at least 6-hour spacing between doses."),
                        ("dinner", "After dinner", "Do not exceed doctor-confirmed daily maximum."),
                    ]
                elif doses_per_day == 2 or "BD" in freq or "BID" in freq:
                    slots = [
                        ("breakfast", "With/after breakfast", "12-hour dosing interval."),
                        ("dinner", "With/after dinner", "12-hour dosing interval."),
                    ]
                else:
                    slots.append(("breakfast", "After breakfast", "Consistent daily timing helps adherence."))

            med_high_alert = any(
                inter["severity"] == "HIGH" and brand in inter.get("brands_involved", [])
                for inter in interactions
            )

            for slot_key, food_instr, spacing_note in slots:
                tod, t24 = _slot_meta(slot_key)
                if med_high_alert:
                    spacing_note = f"[VERIFY WITH DOCTOR FIRST] {spacing_note}"
                schedule.append({
                    "medication": brand,
                    "active_ingredients": [i["name"] for i in med.get("active_ingredients", [])],
                    "dosage": dosage,
                    "time_of_day": tod,
                    "time_24h": t24,
                    "food_instruction": food_instr,
                    "spacing_note": spacing_note,
                    "duration_days": duration_days,
                    "requires_doctor_verification": med_high_alert,
                    "voice_prompt": f"Time for {brand}, {dosage}. {food_instr}.",
                })

        schedule.sort(key=lambda x: x["time_24h"])
        ics_content = build_ics_calendar(schedule)

        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "generate_conflict_free_schedule",
            "status": "ok",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {
                "medication_schedule": schedule,
                "ics_content": ics_content,
                "spacing_conflicts_resolved": int(has_thyroid and ("calcium carbonate" in all_ing_names or "iron" in all_ing_names))
                + int(has_antibiotic and ("calcium carbonate" in all_ing_names or "iron" in all_ing_names)),
            },
            "error_message": "",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "generate_conflict_free_schedule",
            "status": "error",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {"medication_schedule": [], "ics_content": ""},
            "error_message": str(exc),
        }
