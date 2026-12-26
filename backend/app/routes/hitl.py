from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.db.repository import approve_audit_hitl

router = APIRouter(prefix="/api", tags=["hitl"])


class HitlApprovalRequest(BaseModel):
    idempotency_key: str = Field(..., min_length=4, max_length=128)
    confirmed_non_diagnostic: bool = False
    edited_dispute_email: str = ""
    action: Literal["APPROVE", "REJECT"] = "APPROVE"


@router.post("/audits/{audit_id}/approve")
async def approve_audit(audit_id: str, req: HitlApprovalRequest) -> dict[str, Any]:
    try:
        return await approve_audit_hitl(
            audit_id=audit_id,
            idempotency_key=req.idempotency_key,
            confirmed_non_diagnostic=req.confirmed_non_diagnostic,
            edited_dispute_email=req.edited_dispute_email,
            action=req.action,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
