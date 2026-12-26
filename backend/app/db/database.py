from __future__ import annotations

import aiosqlite
from pathlib import Path
from app.config import settings

SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS drug_brand_catalog (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_name TEXT NOT NULL,
    normalized_key TEXT NOT NULL UNIQUE,
    active_ingredients_json TEXT NOT NULL,
    total_strength_desc TEXT NOT NULL,
    drug_class TEXT NOT NULL,
    rxcui TEXT NOT NULL,
    region TEXT DEFAULT 'India/Global',
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS drug_monographs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    generic_name TEXT NOT NULL UNIQUE,
    drug_class TEXT NOT NULL,
    indications TEXT NOT NULL,
    standard_adult_dose TEXT NOT NULL,
    max_daily_mg REAL,
    geriatric_max_daily_mg REAL,
    timing_food_rule TEXT NOT NULL,
    contraindications TEXT NOT NULL,
    geriatric_precautions TEXT NOT NULL,
    common_side_effects TEXT NOT NULL,
    boxed_warning TEXT DEFAULT '',
    source_citation TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS drug_monographs_fts USING fts5(
    generic_name,
    drug_class,
    indications,
    standard_adult_dose,
    timing_food_rule,
    contraindications,
    geriatric_precautions,
    common_side_effects,
    boxed_warning,
    content='drug_monographs',
    content_rowid='id'
);

CREATE TRIGGER IF NOT EXISTS drug_monographs_ai AFTER INSERT ON drug_monographs BEGIN
    INSERT INTO drug_monographs_fts(
        rowid, generic_name, drug_class, indications, standard_adult_dose,
        timing_food_rule, contraindications, geriatric_precautions, common_side_effects, boxed_warning
    ) VALUES (
        new.id, new.generic_name, new.drug_class, new.indications, new.standard_adult_dose,
        new.timing_food_rule, new.contraindications, new.geriatric_precautions, new.common_side_effects, new.boxed_warning
    );
END;

CREATE TABLE IF NOT EXISTS interaction_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ingredient_a TEXT NOT NULL,
    ingredient_b TEXT NOT NULL,
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    mechanism TEXT NOT NULL,
    clinical_risk TEXT NOT NULL,
    doctor_question TEXT NOT NULL,
    source_citation TEXT NOT NULL,
    UNIQUE(ingredient_a, ingredient_b)
);

CREATE TABLE IF NOT EXISTS reference_pricing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_key TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    category TEXT NOT NULL,
    unit_desc TEXT NOT NULL,
    generic_name TEXT NOT NULL,
    jan_aushadhi_price_inr REAL NOT NULL,
    nppa_ceiling_inr REAL NOT NULL,
    typical_hospital_mrp_inr REAL NOT NULL,
    source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_sessions (
    audit_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    state_json TEXT NOT NULL,
    hitl_status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    idempotency_key TEXT UNIQUE,
    approved_at TEXT,
    approved_email_text TEXT,
    pdf_sha256 TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    audit_id TEXT,
    kind TEXT NOT NULL CHECK(kind IN ('medicine', 'checkup')),
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    dosage_or_prep TEXT DEFAULT '',
    time_of_day TEXT DEFAULT 'Morning',
    schedule_time TEXT NOT NULL,
    recurrence TEXT NOT NULL DEFAULT 'daily' CHECK(recurrence IN ('daily', 'weekly', 'monthly')),
    day_of_week TEXT DEFAULT '',
    day_of_month INTEGER DEFAULT 1,
    food_instruction TEXT DEFAULT '',
    voice_prompt TEXT DEFAULT '',
    doctor_notes TEXT DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS adherence_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reminder_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('TAKEN', 'SNOOZED', 'SKIPPED')),
    note TEXT DEFAULT '',
    logged_at TEXT NOT NULL,
    FOREIGN KEY (reminder_id) REFERENCES reminders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'email',
    avatar_url TEXT DEFAULT '',
    password_hash TEXT DEFAULT '',
    age_group TEXT DEFAULT 'Senior 65+',
    allergies_json TEXT DEFAULT '[]',
    conditions_json TEXT DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
"""


async def get_db(db_path: str | None = None) -> aiosqlite.Connection:
    path = db_path or settings.database_path
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = await aiosqlite.connect(path)
    conn.row_factory = aiosqlite.Row
    return conn


async def init_db(db_path: str | None = None) -> None:
    from app.db.seed_data import seed_reference_data

    conn = await get_db(db_path)
    try:
        await conn.executescript(SCHEMA_SQL)
        await conn.commit()
        await seed_reference_data(conn)
    finally:
        await conn.close()
