from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import ROOT_DIR, settings
from app.db.database import init_db
from app.routes.audits import router as audits_router
from app.routes.auth import router as auth_router
from app.routes.hitl import router as hitl_router
from app.routes.knowledge import router as knowledge_router
from app.routes.reminders import router as reminders_router
from app.routes.voice import router as voice_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title="MedGuardian — Autonomous Medical Bill, Prescription & Safety Auditor",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(audits_router)
app.include_router(auth_router)
app.include_router(hitl_router)
app.include_router(voice_router)
app.include_router(reminders_router)
app.include_router(knowledge_router)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "MedGuardian",
        "clinical_api_mode": settings.clinical_api_mode,
        "gemini_configured": settings.has_gemini_key,
        "gemini_model": settings.gemini_model,
        "max_iterations": settings.max_iterations,
    }


FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return {"detail": "Not found"}
        target = FRONTEND_DIST / full_path
        if full_path and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
