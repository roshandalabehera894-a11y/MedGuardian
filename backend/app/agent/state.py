from __future__ import annotations

from typing import Any, Literal, TypedDict
from pydantic import BaseModel, Field


class UploadedDocument(BaseModel):
    doc_id: str
    filename: str
    doc_type: Literal["prescription", "bill", "auto"] = "auto"
    mime_type: str = "text/plain"
    text_content: str = ""
    base64_content: str = ""
    prescriber_hint: str = ""


class ExtractedMedication(BaseModel):
    raw_name: str
    strength_mg: float | None = None
    strength_display: str = ""
    frequency: str = "OD"
    doses_per_day: float = 1.0
    timing: str = "Unspecified"
    duration_days: int | None = None
    prescriber_source: str = "Prescription"
    confidence_score: float = 0.95
    illegible_warning: str = ""


class ExtractedBillItem(BaseModel):
    line_no: int
    item_name: str
    category: str = "General"
    date: str = ""
    quantity: float = 1.0
    unit_price: float = 0.0
    billed_total: float = 0.0


class PatientContext(BaseModel):
    age_group: str = "Adult"
    allergies: list[str] = Field(default_factory=list)
    existing_conditions: list[str] = Field(default_factory=list)
    language: str = "en"


class ToolExecutionResult(BaseModel):
    tool_name: str
    status: Literal["ok", "error"]
    latency_ms: int
    source: Literal["live_api", "verified_local_fallback", "deterministic_python"] = "deterministic_python"
    data: dict[str, Any] = Field(default_factory=dict)
    error_message: str = ""


class AuditState(TypedDict, total=False):
    audit_id: str
    patient_context: dict[str, Any]
    uploaded_documents: list[dict[str, Any]]
    extracted_medications: list[dict[str, Any]]
    extracted_bill_items: list[dict[str, Any]]
    audit_plan: dict[str, Any]
    normalized_drugs: list[dict[str, Any]]
    tool_results: list[dict[str, Any]]
    drug_interactions: list[dict[str, Any]]
    duplicate_ingredient_alerts: list[dict[str, Any]]
    bill_anomalies: list[dict[str, Any]]
    bill_summary: dict[str, Any]
    generic_alternatives: list[dict[str, Any]]
    critic_feedback: str
    critic_loop_needed: bool
    critic_resolved_corrections: dict[str, str]
    iteration_count: int
    max_iterations: int
    safety_status: Literal["LOW_RISK", "REVIEW_NEEDED", "HIGH_ALERT_CONSULT_DOCTOR"]
    medication_schedule: list[dict[str, Any]]
    ics_content: str
    drafted_dispute_email: str
    doctor_questions: list[str]
    clinical_safety_notice: str
    safety_guard_audit: dict[str, Any]
    pdf_sha256: str
    hitl_status: Literal["PENDING_APPROVAL", "APPROVED", "REJECTED", "EXECUTED"]
    event_log: list[dict[str, Any]]
