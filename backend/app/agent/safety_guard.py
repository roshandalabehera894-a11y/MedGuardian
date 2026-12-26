from __future__ import annotations

import re
from typing import Any

CLINICAL_SAFETY_NOTICE = (
    "CLINICAL SAFETY NOTICE: MedGuardian is a non-diagnostic decision-support and billing transparency tool. "
    "It does NOT diagnose medical conditions or prescribe treatment. Never stop, skip, or change any prescribed "
    "medication dosage without first consulting your licensed physician or pharmacist."
)

UNSAFE_DIRECTIVE_PATTERNS: list[tuple[re.Pattern[str], str, str]] = [
    (
        re.compile(
            r"\b(please\s+|you\s+must\s+|you\s+should\s+|immediately\s+)?(stop\s+taking|discontinue|quit\s+taking|halt\s+taking|cease\s+taking)\b",
            re.IGNORECASE,
        ),
        "ask your doctor or pharmacist promptly before continuing or adjusting",
        "blocked_unilateral_discontinuation",
    ),
    (
        re.compile(
            r"\b(skip\s+your\s+dose|skip\s+taking|do\s+not\s+take\s+your\s+prescribed)\b",
            re.IGNORECASE,
        ),
        "confirm with your doctor or pharmacist before altering your prescribed dose",
        "blocked_skip_dose_directive",
    ),
    (
        re.compile(
            r"\b(change\s+your\s+dosage|reduce\s+your\s+dose\s+to|increase\s+your\s+dose\s+to|double\s+your\s+dose)\b",
            re.IGNORECASE,
        ),
        "discuss any dosage adjustment with your prescribing doctor",
        "blocked_dosage_modification",
    ),
    (
        re.compile(
            r"\b(you\s+have\s+been\s+diagnosed\s+with|you\s+definitely\s+have|your\s+diagnosis\s+is)\b",
            re.IGNORECASE,
        ),
        "a qualified physician should evaluate whether you have",
        "blocked_medical_diagnosis",
    ),
]


def sanitize_clinical_text(text: str) -> dict[str, Any]:
    if not text:
        return {"safe_text": "", "violations_caught": [], "rewritten": False}

    safe_text = text
    violations: list[str] = []

    for pattern, replacement, code in UNSAFE_DIRECTIVE_PATTERNS:
        if pattern.search(safe_text):
            violations.append(code)
            safe_text = pattern.sub(replacement, safe_text)

    return {
        "safe_text": safe_text,
        "violations_caught": violations,
        "rewritten": bool(violations),
    }


def enforce_non_diagnostic_guardrails(payload: dict[str, Any]) -> dict[str, Any]:
    violations_total: list[str] = []

    safe_questions: list[str] = []
    for q in payload.get("doctor_questions", []):
        res = sanitize_clinical_text(q)
        safe_questions.append(res["safe_text"])
        violations_total.extend(res["violations_caught"])
    payload["doctor_questions"] = safe_questions

    for item in payload.get("drug_interactions", []):
        for field in ("clinical_risk", "doctor_question", "summary"):
            if field in item and isinstance(item[field], str):
                res = sanitize_clinical_text(item[field])
                item[field] = res["safe_text"]
                violations_total.extend(res["violations_caught"])
        if item.get("severity") == "HIGH":
            item["framing_badge"] = "Urgent Question to Verify With Your Doctor/Pharmacist"

    for alert in payload.get("duplicate_ingredient_alerts", []):
        for field in ("message", "doctor_question"):
            if field in alert and isinstance(alert[field], str):
                res = sanitize_clinical_text(alert[field])
                alert[field] = res["safe_text"]
                violations_total.extend(res["violations_caught"])
        if alert.get("severity") == "HIGH":
            alert["framing_badge"] = "Urgent Question to Verify With Your Doctor/Pharmacist"

    if isinstance(payload.get("drafted_dispute_email"), str):
        res = sanitize_clinical_text(payload["drafted_dispute_email"])
        payload["drafted_dispute_email"] = res["safe_text"]
        violations_total.extend(res["violations_caught"])

    payload["clinical_safety_notice"] = CLINICAL_SAFETY_NOTICE
    payload["safety_guard_audit"] = {
        "guardrail_active": True,
        "non_diagnostic_lock": "ACTIVE",
        "violations_intercepted": len(violations_total),
        "violation_codes": sorted(set(violations_total)),
    }
    return payload
