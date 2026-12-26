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
    """Verifies Combflam fails exact lookup on Iter 1, triggers Critic loopback, and resolves on Iter 2."""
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

    # Self-correction loop must have incremented iteration to 2
    assert result["iteration_count"] == 2
    loop_events = [e for e in result["event_log"] if e.get("event_type") == "SELF_CORRECTION_LOOP"]
    assert len(loop_events) == 1
    assert "Combflam" in result["critic_feedback"]
    assert "Combiflam" in result["critic_feedback"]

    # After Iter 2 unpacking Combiflam -> [Ibuprofen 400mg, Acetaminophen 325mg]:
    # 1) High-alert GI bleeding interactions with Aspirin & Clopidogrel detected
    assert result["safety_status"] == "HIGH_ALERT_CONSULT_DOCTOR"
    pairs = {tuple(sorted(i["pair"])) for i in result["drug_interactions"] if i["severity"] == "HIGH"}
    assert ("Aspirin", "Ibuprofen") in pairs
    assert ("Clopidogrel", "Ibuprofen") in pairs

    # 2) Cumulative daily Acetaminophen across Dolo 650 (TID=1950mg) + Combiflam (TID=975mg) = 2925mg/day flagged HIGH
    dup_alerts = result["duplicate_ingredient_alerts"]
    assert len(dup_alerts) >= 1
    acet_alert = next(a for a in dup_alerts if a["canonical_ingredient"] == "Acetaminophen")
    assert acet_alert["total_daily_mg"] == 2925.0
    assert acet_alert["severity"] == "HIGH"

    # 3) Hospital bill discrepancies exceed INR 6,450+
    assert result["bill_summary"]["total_disputable_inr"] >= 6450.0
    assert result["hitl_status"] == "PENDING_APPROVAL"
    assert result["pdf_sha256"]


@pytest.mark.asyncio
async def test_max_iterations_caps_runaway_loops():
    """Even with a permanently unresolvable nonsense drug name, Critic stops strictly at max_iterations=3."""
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
    assert summary["duplicate_overcharge_inr"] == 450.0
    assert summary["math_overcharge_inr"] == 3500.0
    assert summary["markup_excess_inr"] == 2320.0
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
    assert len(result["medication_schedule"]) >= 2


def test_deterministic_cumulative_paracetamol_dose_math():
    meds = [
        {
            "canonical_brand": "Dolo 650",
            "doses_per_day": 4,
            "prescriber_source": "Dr. A",
            "active_ingredients": [{"name": "Acetaminophen", "strength_mg": 650}],
        },
        {
            "canonical_brand": "Combiflam",
            "doses_per_day": 3,
            "prescriber_source": "Dr. B",
            "active_ingredients": [
                {"name": "Ibuprofen", "strength_mg": 400},
                {"name": "Acetaminophen", "strength_mg": 325},
            ],
        },
    ]
    alerts = compute_cumulative_daily_doses(meds, {"age_group": "Adult"})
    acet = next(a for a in alerts if a["canonical_ingredient"] == "Acetaminophen")
    # 650*4 = 2600 + 325*3 = 975 -> 3575 mg/day
    assert acet["total_daily_mg"] == 3575.0
    assert acet["severity"] == "HIGH"
    assert acet["is_duplicate_across_brands"] is True


def test_non_diagnostic_safety_validator_blocks_unsafe_directives():
    unsafe = "You must stop taking your Ecosprin immediately and skip your dose. You have been diagnosed with gastric ulcer."
    res = sanitize_clinical_text(unsafe)
    assert res["rewritten"] is True
    assert len(res["violations_caught"]) >= 3
    assert "stop taking" not in res["safe_text"].lower()
    assert "skip your dose" not in res["safe_text"].lower()
    assert "diagnosed with" not in res["safe_text"].lower()
    assert "doctor" in res["safe_text"].lower()


@pytest.mark.asyncio
async def test_hitl_idempotency_exports_and_reminders_api():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1) Create synchronous audit using Thyroid/Antibiotic demo
        create_resp = await client.post(
            "/api/audits",
            json={"demo_scenario_id": "thyroid_antibiotic_generics", "sync": True},
        )
        assert create_resp.status_code == 200
        audit_id = create_resp.json()["audit_id"]

        # 2) Verify HITL requires confirmation checkbox
        bad_approve = await client.post(
            f"/api/audits/{audit_id}/approve",
            json={
                "idempotency_key": "idem-key-0001",
                "confirmed_non_diagnostic": False,
                "edited_dispute_email": "Draft",
                "action": "APPROVE",
            },
        )
        assert bad_approve.status_code == 400

        # 3) First valid HITL approval executes cleanly
        ok_approve = await client.post(
            f"/api/audits/{audit_id}/approve",
            json={
                "idempotency_key": "idem-key-0001",
                "confirmed_non_diagnostic": True,
                "edited_dispute_email": "Verified dispute text",
                "action": "APPROVE",
            },
        )
        assert ok_approve.status_code == 200
        assert ok_approve.json()["hitl_status"] == "EXECUTED"
        assert ok_approve.json()["idempotent_replay"] is False

        # 4) Retry with same idempotency key prevents duplicate dispatch
        retry_approve = await client.post(
            f"/api/audits/{audit_id}/approve",
            json={
                "idempotency_key": "idem-key-0001",
                "confirmed_non_diagnostic": True,
                "edited_dispute_email": "Verified dispute text",
                "action": "APPROVE",
            },
        )
        assert retry_approve.status_code == 200
        assert retry_approve.json()["idempotent_replay"] is True

        # 5) Verify PDF dossier export
        pdf_resp = await client.get(f"/api/audits/{audit_id}/dossier.pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.content.startswith(b"%PDF-")
        assert len(pdf_resp.content) > 1500
        assert len(pdf_resp.headers.get("X-MedGuardian-SHA256", "")) == 64

        # 6) Verify .ics calendar export
        ics_resp = await client.get(f"/api/audits/{audit_id}/schedule.ics")
        assert ics_resp.status_code == 200
        ics_text = ics_resp.text
        assert "BEGIN:VCALENDAR" in ics_text
        assert "BEGIN:VEVENT" in ics_text
        assert "BEGIN:VALARM" in ics_text

        # 7) Sync audited schedule into daily medicine alarms & log adherence
        sync_resp = await client.post(f"/api/reminders/sync/{audit_id}")
        assert sync_resp.status_code == 200
        assert sync_resp.json()["synced_count"] >= 3
        first_rem_id = sync_resp.json()["reminders"][0]["id"]

        log_resp = await client.post(
            f"/api/reminders/{first_rem_id}/log",
            json={"status": "TAKEN", "note": "Taken with water"},
        )
        assert log_resp.status_code == 200
        assert log_resp.json()["adherence"]["taken_count"] >= 1

        # 8) Interactive Talking AI Agent endpoint
        voice_resp = await client.post(
            "/api/voice/converse",
            json={"message": "Can I take Combiflam with my Ecosprin heart tablet?", "audit_id": audit_id},
        )
        assert voice_resp.status_code == 200
        vdata = voice_resp.json()
        assert vdata["safety_guard"]["non_diagnostic_lock"] == "ACTIVE"
        assert "doctor" in vdata["spoken_text"].lower() or "pharmacist" in vdata["spoken_text"].lower()


def test_direct_pdf_and_ics_generators():
    ics = build_ics_calendar(
        [
            {
                "medication": "Thyronorm 50mcg",
                "dosage": "50 mcg",
                "time_of_day": "Before Breakfast",
                "time_24h": "06:30",
                "food_instruction": "Empty stomach",
                "spacing_note": "4 hrs away from Calcium",
                "duration_days": 30,
            }
        ]
    )
    assert "BEGIN:VCALENDAR" in ics and "Thyronorm 50mcg" in ics

    pdf_bytes, digest = generate_audit_pdf_dossier({
        "audit_id": "direct-pdf-test",
        "safety_status": "LOW_RISK",
        "clinical_safety_notice": CLINICAL_SAFETY_NOTICE,
        "doctor_questions": ["Confirm routine follow-up date?"],
        "bill_summary": {"total_disputable_inr": 0},
    })
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(digest) == 64


@pytest.mark.asyncio
async def test_auth_register_login_and_oauth_flows():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={"full_name": "Ramesh Senior", "email": "ramesh@example.com", "password": "strongpassword123", "age_group": "Senior 65+"},
        )
        assert reg.status_code == 200
        token = reg.json()["token"]
        assert reg.json()["user"]["full_name"] == "Ramesh Senior"

        me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200 and me.json()["user"]["email"] == "ramesh@example.com"

        login_ok = await client.post("/api/auth/login", json={"email": "ramesh@example.com", "password": "strongpassword123"})
        assert login_ok.status_code == 200

        google = await client.post("/api/auth/oauth", json={"provider": "google", "full_name": "Roshan Google", "email": "roshan@gmail.com"})
        assert google.status_code == 200 and google.json()["user"]["provider"] == "google"

        fb = await client.post("/api/auth/oauth", json={"provider": "facebook"})
        assert fb.status_code == 200 and fb.json()["user"]["provider"] == "facebook"
