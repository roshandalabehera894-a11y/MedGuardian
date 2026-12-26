from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.agent.graph import medguardian_graph
from app.agent.safety_guard import CLINICAL_SAFETY_NOTICE, sanitize_clinical_text
from app.main import app
from app.services.demo_scenarios import get_demo_scenario
from app.services.pdf_dossier import generate_audit_pdf_dossier
from app.tools.bill_auditor import audit_hospital_bill_math_and_prices
from app.tools.openfda import compute_cumulative_daily_doses
from app.tools.scheduler import build_ics_calendar


@pytest.mark.asyncio
async def test_critic_self_correction_loop_on_misspelled_combo_brand():
    sc = get_demo_scenario("flagship_elderly_dual_rx_bill")
    assert sc is not None
    initial_state = {
        "audit_id": "test-flagship-001",
        "patient_context": sc["patient_context"],
        "uploaded_documents": sc["documents"],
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
        "max_iterations": 3,
        "safety_status": "REVIEW_NEEDED",
        "medication_schedule": [],
        "ics_content": "",
        "drafted_dispute_email": "",
        "doctor_questions": [],
        "hitl_status": "PENDING_APPROVAL",
        "event_log": [],
    }
    result = await medguardian_graph.ainvoke(initial_state)
    assert result["iteration_count"] == 2
    loop_events = [e for e in result["event_log"] if e.get("event_type") == "SELF_CORRECTION_LOOP"]
    assert len(loop_events) == 1
    assert "Combflam" in result["critic_feedback"]
    assert "Combiflam" in result["critic_feedback"]
    assert result["safety_status"] == "HIGH_ALERT_CONSULT_DOCTOR"
    pairs = {tuple(sorted(i["pair"])) for i in result["drug_interactions"] if i["severity"] == "HIGH"}
    assert ("Aspirin", "Ibuprofen") in pairs
    assert ("Clopidogrel", "Ibuprofen") in pairs
    acet_alert = next(a for a in result["duplicate_ingredient_alerts"] if a["canonical_ingredient"] == "Acetaminophen")
    assert acet_alert["total_daily_mg"] == 2925.0
    assert acet_alert["severity"] == "HIGH"
    assert result["bill_summary"]["total_disputable_inr"] >= 6450.0
    assert result["hitl_status"] == "PENDING_APPROVAL"
    assert result["pdf_sha256"]


@pytest.mark.asyncio
async def test_max_iterations_caps_runaway_loops():
    initial_state = {
        "audit_id": "test-cap-002",
        "patient_context": {"age_group": "Adult"},
        "uploaded_documents": [
            {
                "doc_id": "doc-weird",
                "filename": "weird_rx.txt",
                "doc_type": "prescription",
                "mime_type": "text/plain",
                "text_content": "1. Tab XyzzyUnknownDrug999 50 mg — OD after breakfast x 5 days",
            }
        ],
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
        "max_iterations": 3,
        "safety_status": "REVIEW_NEEDED",
        "medication_schedule": [],
        "ics_content": "",
        "drafted_dispute_email": "",
        "doctor_questions": [],
        "hitl_status": "PENDING_APPROVAL",
        "event_log": [],
    }
    result = await medguardian_graph.ainvoke(initial_state)
    assert result["iteration_count"] == 3
    assert result["hitl_status"] == "PENDING_APPROVAL"


@pytest.mark.asyncio
async def test_deterministic_bill_math_catches_errors_and_duplicates():
    bill_items = [
        {"line_no": 1, "item_name": "Complete Blood Count (CBC)", "category": "Diagnostics", "date": "2026-12-24", "quantity": 1, "unit_price": 450, "billed_total": 450},
        {"line_no": 2, "item_name": "Complete Blood Count (CBC)", "category": "Diagnostics", "date": "2026-12-24", "quantity": 1, "unit_price": 450, "billed_total": 450},
        {"line_no": 3, "item_name": "Semi-Private Room Charges", "category": "Room", "date": "2026-12-24", "quantity": 2, "unit_price": 3500, "billed_total": 10500},
        {"line_no": 4, "item_name": "Paracetamol IV Infusion", "category": "Medication", "date": "2026-12-24", "quantity": 4, "unit_price": 760, "billed_total": 3040},
    ]
    res = await audit_hospital_bill_math_and_prices(bill_items)
    assert res["status"] == "ok"
    summary = res["data"]["bill_summary"]
    anomaly_types = {a["type"] for a in res["data"]["bill_anomalies"]}
    assert "DUPLICATE_LINE_ITEM" in anomaly_types
    assert "ARITHMETIC_ERROR" in anomaly_types
    assert "EXCESSIVE_MARKUP" in anomaly_types
    assert summary["total_disputable_inr"] == 6270.0


@pytest.mark.asyncio
async def test_clean_calibration_control_zero_false_positives():
    sc = get_demo_scenario("clean_calibration_control")
    assert sc is not None
    state = {
        "audit_id": "test-clean-003",
        "patient_context": sc["patient_context"],
        "uploaded_documents": sc["documents"],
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
        "max_iterations": 3,
        "safety_status": "REVIEW_NEEDED",
        "medication_schedule": [],
        "ics_content": "",
        "drafted_dispute_email": "",
        "doctor_questions": [],
        "hitl_status": "PENDING_APPROVAL",
        "event_log": [],
    }
    result = await medguardian_graph.ainvoke(state)
    assert result["safety_status"] == "LOW_RISK"
    assert result["bill_summary"]["total_disputable_inr"] == 0.0
    assert len(result["bill_anomalies"]) == 0


def test_deterministic_cumulative_paracetamol_dose_math():
    meds = [
        {"canonical_brand": "Dolo 650", "doses_per_day": 4, "prescriber_source": "Dr. A", "active_ingredients": [{"name": "Acetaminophen", "strength_mg": 650}]},
        {"canonical_brand": "Combiflam", "doses_per_day": 3, "prescriber_source": "Dr. B", "active_ingredients": [{"name": "Ibuprofen", "strength_mg": 400}, {"name": "Acetaminophen", "strength_mg": 325}]},
    ]
    alerts = compute_cumulative_daily_doses(meds, {"age_group": "Adult"})
    acet = next(a for a in alerts if a["canonical_ingredient"] == "Acetaminophen")
    assert acet["total_daily_mg"] == 3575.0
    assert acet["severity"] == "HIGH"


def test_non_diagnostic_safety_validator_blocks_unsafe_directives():
    unsafe = "You must stop taking your Ecosprin immediately and skip your dose. You have been diagnosed with gastric ulcer."
    res = sanitize_clinical_text(unsafe)
    assert res["rewritten"] is True
    assert "stop taking" not in res["safe_text"].lower()
    assert "skip your dose" not in res["safe_text"].lower()
    assert "diagnosed with" not in res["safe_text"].lower()


@pytest.mark.asyncio
async def test_hitl_idempotency_exports_and_reminders_api():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        create_resp = await client.post("/api/audits", json={"demo_scenario_id": "thyroid_antibiotic_generics", "sync": True})
        assert create_resp.status_code == 200
        audit_id = create_resp.json()["audit_id"]

        bad = await client.post(f"/api/audits/{audit_id}/approve", json={"idempotency_key": "idem-key-0001", "confirmed_non_diagnostic": False, "edited_dispute_email": "Draft", "action": "APPROVE"})
        assert bad.status_code == 400

        ok = await client.post(f"/api/audits/{audit_id}/approve", json={"idempotency_key": "idem-key-0001", "confirmed_non_diagnostic": True, "edited_dispute_email": "Verified dispute text", "action": "APPROVE"})
        assert ok.status_code == 200 and ok.json()["hitl_status"] == "EXECUTED" and ok.json()["idempotent_replay"] is False

        retry = await client.post(f"/api/audits/{audit_id}/approve", json={"idempotency_key": "idem-key-0001", "confirmed_non_diagnostic": True, "edited_dispute_email": "Verified dispute text", "action": "APPROVE"})
        assert retry.status_code == 200 and retry.json()["idempotent_replay"] is True

        pdf_resp = await client.get(f"/api/audits/{audit_id}/dossier.pdf")
        assert pdf_resp.status_code == 200 and pdf_resp.content.startswith(b"%PDF-")

        ics_resp = await client.get(f"/api/audits/{audit_id}/schedule.ics")
        assert ics_resp.status_code == 200 and "BEGIN:VCALENDAR" in ics_resp.text and "BEGIN:VALARM" in ics_resp.text

        sync_resp = await client.post(f"/api/reminders/sync/{audit_id}")
        assert sync_resp.status_code == 200 and sync_resp.json()["synced_count"] >= 3

        voice_resp = await client.post("/api/voice/converse", json={"message": "Can I take Combiflam with my Ecosprin heart tablet?", "audit_id": audit_id})
        assert voice_resp.status_code == 200 and voice_resp.json()["safety_guard"]["non_diagnostic_lock"] == "ACTIVE"


def test_direct_pdf_and_ics_generators():
    ics = build_ics_calendar([{"medication": "Thyronorm 50mcg", "dosage": "50 mcg", "time_of_day": "Before Breakfast", "time_24h": "06:30", "food_instruction": "Empty stomach", "spacing_note": "4 hrs away from Calcium", "duration_days": 30}])
    assert "BEGIN:VCALENDAR" in ics
    pdf_bytes, digest = generate_audit_pdf_dossier({"audit_id": "direct-pdf-test", "safety_status": "LOW_RISK", "clinical_safety_notice": CLINICAL_SAFETY_NOTICE, "doctor_questions": ["Confirm routine follow-up date?"], "bill_summary": {"total_disputable_inr": 0}})
    assert pdf_bytes.startswith(b"%PDF-") and len(digest) == 64
