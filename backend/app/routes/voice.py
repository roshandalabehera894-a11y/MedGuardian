from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.voice_agent import converse_with_medguardian

router = APIRouter(prefix="/api/voice", tags=["voice"])


class VoiceConverseRequest(BaseModel):
    message: str = Field(..., min_length=1)
    audit_id: str | None = None
    language: str = "en"
    image_base64: str = ""
    image_mime: str = "image/jpeg"
    patient_context: dict[str, Any] = Field(default_factory=dict)


@router.post("/converse")
async def voice_converse(req: VoiceConverseRequest) -> dict[str, Any]:
    return await converse_with_medguardian(
        message=req.message,
        audit_id=req.audit_id,
        language=req.language,
        image_base64=req.image_base64,
        image_mime=req.image_mime,
        patient_context=req.patient_context,
    )
