from __future__ import annotations

import re
from typing import Any

from app.agent.llm_client import decode_base64_media, gemini_client, wrap_untrusted_document
from app.agent.safety_guard import CLINICAL_SAFETY_NOTICE, sanitize_clinical_text
from app.db.repository import get_audit_session, search_knowledge_base
from app.tools.openfda import check_openfda_interactions_and_warnings
from app.tools.rxnorm import normalize_drug_rxnorm


async def converse_with_medguardian(
    message: str,
    audit_id: str | None = None,
    language: str = "en",
    image_base64: str = "",
    image_mime: str = "image/jpeg",
    patient_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    user_text = (message or "").strip()
    audit_state = await get_audit_session(audit_id) if audit_id else None
    kb_hits = await search_knowledge_base(user_text, limit=5)

    tokens = re.findall(r"[A-Za-z0-9\-]{3,}", user_text)
    detected_drugs: list[dict[str, Any]] = []
    seen_canonical: set[str] = set()

    candidate_terms: list[str] = []
    for i in range(len(tokens)):
        candidate_terms.append(tokens[i])
        if i + 1 < len(tokens):
            candidate_terms.append(f"{tokens[i]} {tokens[i + 1]}")

    for term in candidate_terms:
        low = term.lower()
        if low in {"can", "take", "with", "and", "the", "for", "this", "what", "when", "should", "medicine", "tablet", "pill", "bill", "check", "help", "doctor", "safe", "morning", "night", "daily", "dose"}:
            continue
        res = await normalize_drug_rxnorm(term, allow_fuzzy_local=True)
        data = res.get("data", {})
        if data.get("resolved") and data.get("active_ingredients"):
            canon = data["canonical_brand"]
            if canon.lower() not in seen_canonical:
                seen_canonical.add(canon.lower())
                detected_drugs.append({
                    "raw_name": term,
                    "canonical_brand": canon,
                    "active_ingredients": data["active_ingredients"],
                    "doses_per_day": 1.0,
                    "prescriber_source": "Voice Query",
                    "rxcui": data.get("rxcui", ""),
                    "notes": data.get("notes", ""),
                })

    all_meds_for_check = list(detected_drugs)
    if audit_state and audit_state.get("normalized_drugs"):
        for m in audit_state["normalized_drugs"]:
            c = (m.get("canonical_brand") or m.get("raw_name") or "").lower()
            if c and c not in seen_canonical:
                all_meds_for_check.append(m)

    interactions: list[dict[str, Any]] = []
    duplicate_alerts: list[dict[str, Any]] = []
    if all_meds_for_check:
        ingredients = [
            ing["name"]
            for m in all_meds_for_check
            for ing in m.get("active_ingredients", [])
        ]
        if ingredients:
            fda_res = await check_openfda_interactions_and_warnings(
                ingredients, all_meds_for_check, patient_context or (audit_state or {}).get("patient_context")
            )
            interactions = fda_res.get("data", {}).get("drug_interactions", [])
            duplicate_alerts = fda_res.get("data", {}).get("duplicate_ingredient_alerts", [])

    evidence_cards: list[dict[str, Any]] = []
    for inter in interactions[:3]:
        evidence_cards.append({
            "type": "interaction",
            "severity": inter["severity"],
            "title": inter["title"],
            "detail": inter["clinical_risk"],
            "citation": inter["source_citation"],
        })
    for dup in duplicate_alerts[:2]:
        evidence_cards.append({
            "type": "duplicate_dose",
            "severity": dup["severity"],
            "title": f"Cumulative Dose: {dup['ingredient']}",
            "detail": dup["message"],
            "citation": dup["source_citation"],
        })
    for mono in kb_hits.get("monographs", [])[:2]:
        evidence_cards.append({
            "type": "monograph",
            "severity": "INFO",
            "title": f"{mono['generic_name']} ({mono['drug_class']})",
            "detail": f"Standard dose: {mono['standard_adult_dose']} Timing: {mono['timing_food_rule']}",
            "citation": mono["source_citation"],
        })

    spoken_reply: str | None = None
    if gemini_client.is_live:
        lang_hint = "Respond in warm, simple Hindi (Devanagari or easy Hinglish)." if language.startswith("hi") else "Respond in warm, calm, clear plain English suitable for a senior aged 60+."
        sys_prompt = (
            "You are MedGuardian, a compassionate, elder-friendly healthcare safety and billing assistant. "
            f"{lang_hint} Keep replies to 2-4 short, easy-to-hear spoken sentences. "
            "Ground EVERY clinical fact strictly in the verified database evidence provided below. "
            "NEVER diagnose a disease and NEVER tell the user to stop, skip, or change a prescribed medication; "
            "always advise confirming with their doctor or pharmacist."
        )
        context_block = {
            "detected_drugs": detected_drugs,
            "verified_interactions": interactions[:3],
            "duplicate_dose_alerts": duplicate_alerts[:2],
            "monographs": kb_hits.get("monographs", [])[:2],
            "active_bill_summary": (audit_state or {}).get("bill_summary"),
            "active_schedule_count": len((audit_state or {}).get("medication_schedule", [])),
        }
        prompt = (
            f"User question:\n{wrap_untrusted_document(user_text, 'voice_input')}\n\n"
            f"Verified MedGuardian Evidence:\n{context_block}\n\n"
            "Write a calm, reassuring, clear spoken answer."
        )
        media_parts = None
        if image_base64:
            raw_img = decode_base64_media(image_base64)
            if raw_img:
                media_parts = [(raw_img, image_mime or "image/jpeg")]
        spoken_reply = await gemini_client.generate_text(sys_prompt, prompt, media_parts=media_parts)

    if not spoken_reply:
        parts: list[str] = []
        high_inters = [i for i in interactions if i["severity"] == "HIGH"]
        mod_inters = [i for i in interactions if i["severity"] == "MODERATE"]

        if "bill" in user_text.lower() or "charge" in user_text.lower() or "overcharge" in user_text.lower():
            bs = (audit_state or {}).get("bill_summary") or {}
            if bs.get("total_disputable_inr", 0) > 0:
                parts.append(
                    f"I audited your hospital bill and found ₹{bs['total_disputable_inr']:,.0f} in verifiable discrepancies, "
                    f"including ₹{bs.get('duplicate_overcharge_inr', 0):,.0f} in duplicate items and "
                    f"₹{bs.get('math_overcharge_inr', 0):,.0f} in calculation errors."
                )
                parts.append("Your itemized dispute letter is ready for your review and approval before sending.")
            else:
                parts.append(
                    "You can upload or snap a photo of any hospital or pharmacy bill, and I will check every line "
                    "for arithmetic errors, duplicate tests, and Jan Aushadhi price markups."
                )
        elif high_inters:
            top = high_inters[0]
            parts.append(
                f"Hold on—I found an important safety check regarding {', '.join(top['brands_involved'] or top['pair'])}. "
                f"{top['title']}: {top['clinical_risk']}"
            )
            if duplicate_alerts:
                dup = duplicate_alerts[0]
                parts.append(
                    f"Also, your medicines together contain {int(dup['total_daily_mg'])} milligrams per day of {dup['ingredient']}."
                )
            parts.append("Please check with your doctor or pharmacist before taking these together, and do not change any heart medicine on your own.")
        elif mod_inters:
            top = mod_inters[0]
            parts.append(
                f"Good question! {top['title']}. {top['clinical_risk']} "
                "Spacing these medicines by at least 4 hours keeps them working properly—please confirm this timing with your doctor."
            )
        elif detected_drugs:
            d = detected_drugs[0]
            ing_desc = ", ".join(f"{i['name']} {i.get('strength_mg') or ''}mg".strip() for i in d["active_ingredients"])
            parts.append(f"{d['canonical_brand']} contains {ing_desc}.")
            if d.get("notes"):
                parts.append(d["notes"] + ".")
            parts.append("Always confirm dosing changes with your doctor or pharmacist.")
        elif kb_hits.get("monographs"):
            m = kb_hits["monographs"][0]
            parts.append(
                f"Here is verified guidance on {m['generic_name']} ({m['drug_class']}): "
                f"Typical adult dose is {m['standard_adult_dose']} {m['timing_food_rule']}"
            )
        elif audit_state and audit_state.get("medication_schedule"):
            first_items = audit_state["medication_schedule"][:3]
            sched_str = "; ".join(f"{s['medication']} at {s['time_24h']} ({s['food_instruction']})" for s in first_items)
            parts.append(f"Here is your conflict-free schedule: {sched_str}. You can tap Sync to Daily Alarms so I remind you aloud on time.")
        else:
            parts.append(
                "Hello! I am MedGuardian, your medical safety and billing helper. "
                "Ask me about any medicine like Combiflam, Dolo 650, Ecosprin, or Thyronorm, "
                "hold up a prescription to the camera, or ask me to check a hospital bill."
            )
        spoken_reply = " ".join(parts)

    guard = sanitize_clinical_text(spoken_reply)
    safe_reply = guard["safe_text"]

    return {
        "reply_text": safe_reply,
        "spoken_text": safe_reply,
        "detected_drugs": detected_drugs,
        "evidence_cards": evidence_cards,
        "safety_guard": {
            "non_diagnostic_lock": "ACTIVE",
            "violations_intercepted": len(guard["violations_caught"]),
            "notice": CLINICAL_SAFETY_NOTICE,
        },
        "suggested_followups": [
            "What should I ask my doctor?",
            "When should I take my morning medicines?",
            "Can you check for cheaper Jan Aushadhi generics?",
        ],
    }
