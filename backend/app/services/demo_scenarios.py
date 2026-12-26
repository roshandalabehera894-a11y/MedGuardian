from __future__ import annotations

from typing import Any

DEMO_SCENARIOS: dict[str, dict[str, Any]] = {
    "flagship_elderly_dual_rx_bill": {
        "id": "flagship_elderly_dual_rx_bill",
        "title": "Elderly Parent: Dual Prescriptions + Inflated Hospital Bill",
        "badge": "Flagship Demo • Triggers Self-Correction Loop",
        "description": (
            "Cardiology & Orthopedic prescriptions with a misspelled regional combo brand ('Combflam') "
            "+ Dolo 650 TID + an itemized hospital discharge bill containing a duplicate CBC test, "
            "a multiplication error, and a 4x consumable/medicine markup."
        ),
        "patient_context": {
            "age_group": "Senior 65+",
            "allergies": [],
            "existing_conditions": ["Coronary Artery Disease (Stent)", "Osteoarthritis"],
            "language": "en",
        },
        "documents": [
            {
                "doc_id": "doc-rx-cardio",
                "filename": "Dr_Mehta_Cardiology_Rx.txt",
                "doc_type": "prescription",
                "mime_type": "text/plain",
                "prescriber_hint": "Dr. A. Mehta (Cardiology)",
                "text_content": (
                    "PRESCRIPTION — HEART CARE CLINIC (Dr. A. Mehta, MD Cardiology)\n"
                    "Patient: Ramesh Sharma (Age 68)\n"
                    "1. Tab Ecosprin 75 mg — OD (1-0-0) after breakfast x 30 days\n"
                    "2. Tab Clopitab 75 mg — OD (1-0-0) after breakfast x 30 days\n"
                    "3. Tab Atorva 20 mg — OD (0-0-1) at bedtime x 30 days\n"
                ),
            },
            {
                "doc_id": "doc-rx-ortho",
                "filename": "Dr_Verma_Ortho_Rx.txt",
                "doc_type": "prescription",
                "mime_type": "text/plain",
                "prescriber_hint": "Dr. S. Verma (Orthopedics)",
                "text_content": (
                    "PRESCRIPTION — BONE & JOINT CENTER (Dr. S. Verma, MS Ortho)\n"
                    "Patient: Ramesh Sharma (Age 68, Knee Pain)\n"
                    "1. Tab Combflam — TID (1-1-1) after meals x 10 days [handwritten OCR]\n"
                    "2. Tab Dolo 650 mg — TID (1-1-1) after meals x 10 days\n"
                    "3. Tab Shelcal 500 mg — OD (0-1-0) after lunch x 30 days\n"
                ),
            },
            {
                "doc_id": "doc-bill-hospital",
                "filename": "MetroCare_Hospital_Discharge_Bill.txt",
                "doc_type": "bill",
                "mime_type": "text/plain",
                "prescriber_hint": "MetroCare Multispecialty Hospital",
                "text_content": (
                    "ITEMIZED HOSPITAL DISCHARGE BILL — MetroCare Multispecialty Hospital\n"
                    "Date: 2026-12-24 | Bill No: MC-2026-8841\n"
                    "Line 1 | Complete Blood Count (CBC) | Diagnostics | 2026-12-24 | Qty: 1 | Unit: 450 | Total: 450\n"
                    "Line 2 | Complete Blood Count (CBC) | Diagnostics | 2026-12-24 | Qty: 1 | Unit: 450 | Total: 450\n"
                    "Line 3 | Semi-Private Room Charges | Room & Nursing | 2026-12-24 | Qty: 2 | Unit: 3500 | Total: 10500\n"
                    "Line 4 | Surgical Consumables Kit | Consumables | 2026-12-24 | Qty: 2 | Unit: 1850 | Total: 3700\n"
                    "Line 5 | Paracetamol IV Infusion | Medication | 2026-12-24 | Qty: 4 | Unit: 760 | Total: 3040\n"
                    "Line 6 | 12-Lead ECG | Diagnostics | 2026-12-24 | Qty: 1 | Unit: 350 | Total: 350\n"
                ),
            },
        ],
    },
    "thyroid_antibiotic_generics": {
        "id": "thyroid_antibiotic_generics",
        "title": "Thyroid & Antibiotic Timing Conflict + Generic Savings",
        "badge": "Absorption Spacing & Jan Aushadhi Demo",
        "description": (
            "Prescriptions with Thyronorm 50mcg, Shelcal 500, and Augmentin 625. Demonstrates "
            "4-hour absorption-conflict separation, .ics alarm export, and verified Jan Aushadhi savings."
        ),
        "patient_context": {
            "age_group": "Senior 60+",
            "allergies": [],
            "existing_conditions": ["Hypothyroidism", "Osteopenia"],
            "language": "en",
        },
        "documents": [
            {
                "doc_id": "doc-rx-endo",
                "filename": "Dr_Nair_Endocrinology_Rx.txt",
                "doc_type": "prescription",
                "mime_type": "text/plain",
                "prescriber_hint": "Dr. P. Nair (Endocrinology)",
                "text_content": (
                    "PRESCRIPTION — ENDOCRINE & GENERAL CLINIC\n"
                    "1. Tab Thyronorm 50mcg — OD (1-0-0) early morning empty stomach x 90 days\n"
                    "2. Tab Shelcal 500 mg — OD (1-0-0) morning x 60 days\n"
                    "3. Tab Augmentin 625 mg — BD (1-0-1) with meals x 7 days\n"
                    "4. Cap Pan-D — OD (1-0-0) before breakfast x 14 days\n"
                ),
            }
        ],
    },
    "clean_calibration_control": {
        "id": "clean_calibration_control",
        "title": "Clean Single Prescription & Accurate Bill (Calibration Control)",
        "badge": "Zero False-Positives Control",
        "description": (
            "Proves MedGuardian stays calibrated: outputs LOW_RISK, finds ₹0 billing discrepancies "
            "on an accurate pharmacy/clinic bill, and generates a clean daily schedule."
        ),
        "patient_context": {
            "age_group": "Adult",
            "allergies": [],
            "existing_conditions": ["Hypertension", "Type 2 Diabetes"],
            "language": "en",
        },
        "documents": [
            {
                "doc_id": "doc-rx-clean",
                "filename": "Dr_Kulkarni_General_Rx.txt",
                "doc_type": "prescription",
                "mime_type": "text/plain",
                "prescriber_hint": "Dr. R. Kulkarni (Internal Medicine)",
                "text_content": (
                    "PRESCRIPTION — COMMUNITY HEALTH CLINIC\n"
                    "1. Tab Telma 40 mg — OD (1-0-0) after breakfast x 30 days\n"
                    "2. Tab Glycomet 500 mg — BD (1-0-1) with breakfast and dinner x 30 days\n"
                ),
            },
            {
                "doc_id": "doc-bill-clean",
                "filename": "CityClinic_Accurate_Bill.txt",
                "doc_type": "bill",
                "mime_type": "text/plain",
                "prescriber_hint": "City Health Clinic",
                "text_content": (
                    "ITEMIZED BILL — City Health Clinic\n"
                    "Date: 2026-12-25\n"
                    "Line 1 | HbA1c Test | Diagnostics | 2026-12-25 | Qty: 1 | Unit: 450 | Total: 450\n"
                    "Line 2 | Telma 40 | Medication | 2026-12-25 | Qty: 2 | Unit: 195 | Total: 390\n"
                    "Line 3 | Glycomet 500 | Medication | 2026-12-25 | Qty: 2 | Unit: 38 | Total: 76\n"
                ),
            },
        ],
    },
}


def list_demo_scenarios() -> list[dict[str, Any]]:
    return [
        {
            "id": sc["id"],
            "title": sc["title"],
            "badge": sc["badge"],
            "description": sc["description"],
            "patient_context": sc["patient_context"],
            "document_count": len(sc["documents"]),
        }
        for sc in DEMO_SCENARIOS.values()
    ]


def get_demo_scenario(scenario_id: str) -> dict[str, Any] | None:
    return DEMO_SCENARIOS.get(scenario_id)
