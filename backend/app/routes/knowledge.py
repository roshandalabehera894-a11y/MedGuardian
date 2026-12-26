from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query

from app.db.repository import search_knowledge_base

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


@router.get("/search")
async def search_medical_knowledge(
    q: str = Query(default="", description="Drug name, active molecule, or health condition"),
    limit: int = Query(default=10, ge=1, le=25),
) -> dict[str, Any]:
    return await search_knowledge_base(q, limit=limit)
