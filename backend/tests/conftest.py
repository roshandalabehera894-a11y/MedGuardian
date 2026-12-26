from __future__ import annotations

from pathlib import Path
import pytest_asyncio

from app.config import settings
from app.db.database import init_db


@pytest_asyncio.fixture(autouse=True)
async def isolated_test_db(tmp_path: Path):
    db_file = tmp_path / "test_medguardian.db"
    old_db = settings.database_path
    old_mode = settings.clinical_api_mode
    settings.database_path = str(db_file)
    settings.clinical_api_mode = "offline"
    await init_db(str(db_file))
    yield str(db_file)
    settings.database_path = old_db
    settings.clinical_api_mode = old_mode
