from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


class Settings(BaseModel):
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    clinical_api_mode: str = os.getenv("CLINICAL_API_MODE", "live").strip().lower()
    database_path: str = os.getenv("DATABASE_PATH", str(BACKEND_DIR / "medguardian.db"))
    tool_timeout_seconds: float = float(os.getenv("TOOL_TIMEOUT_SECONDS", "6.0"))
    api_timeout_seconds: float = float(os.getenv("API_TIMEOUT_SECONDS", "5.0"))
    max_iterations: int = int(os.getenv("MAX_ITERATIONS", "3"))
    cors_origins: str = os.getenv("CORS_ORIGINS", "*")

    @property
    def has_gemini_key(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key != "your_gemini_api_key_here")


settings = Settings()
