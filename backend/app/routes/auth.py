from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.db.database import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _hash_password(password: str, salt: str | None = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_hex.encode("utf-8"), 120_000)
    return f"{salt_hex}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt_hex, expected = stored.split("$", 1)
    computed = _hash_password(password, salt_hex).split("$", 1)[1]
    return hmac.compare_digest(computed, expected)


def _serialize_user(row: Any) -> dict[str, Any]:
    d = dict(row)
    return {
        "id": d["id"],
        "email": d["email"],
        "full_name": d["full_name"],
        "provider": d["provider"],
        "avatar_url": d.get("avatar_url", ""),
        "age_group": d.get("age_group", "Senior 65+"),
        "allergies": json.loads(d.get("allergies_json") or "[]"),
        "existing_conditions": json.loads(d.get("conditions_json") or "[]"),
        "created_at": d["created_at"],
    }


async def _create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc).isoformat()
    conn = await get_db()
    try:
        await conn.execute(
            "INSERT INTO user_sessions (token, user_id, created_at) VALUES (?, ?, ?)",
            (token, user_id, now),
        )
        await conn.commit()
    finally:
        await conn.close()
    return token


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=4, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    age_group: str = "Senior 65+"


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=4)
    password: str = Field(..., min_length=1)


class OAuthRequest(BaseModel):
    provider: Literal["google", "facebook", "apple", "guest"]
    email: str = ""
    full_name: str = ""
    age_group: str = "Senior 65+"


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    age_group: str | None = None
    allergies: list[str] | None = None
    existing_conditions: list[str] | None = None


@router.post("/register")
async def register(req: RegisterRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT id FROM users WHERE email = ?", (email,))
        if await cur.fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")
        uid = f"usr-{uuid.uuid4().hex[:10]}"
        now = datetime.now(timezone.utc).isoformat()
        pw_hash = _hash_password(req.password)
        await conn.execute(
            """
            INSERT INTO users (id, email, full_name, provider, avatar_url, password_hash, age_group, created_at)
            VALUES (?, ?, ?, 'email', '', ?, ?, ?)
            """,
            (uid, email, req.full_name.strip(), pw_hash, req.age_group, now),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM users WHERE id = ?", (uid,))
        user = _serialize_user(await cur.fetchone())
    finally:
        await conn.close()

    token = await _create_session(user["id"])
    return {"token": token, "user": user}


@router.post("/login")
async def login(req: LoginRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM users WHERE email = ?", (email,))
        row = await cur.fetchone()
        if not row or not _verify_password(req.password, row["password_hash"] or ""):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        user = _serialize_user(row)
    finally:
        await conn.close()

    token = await _create_session(user["id"])
    return {"token": token, "user": user}


@router.post("/oauth")
async def oauth_signin(req: OAuthRequest) -> dict[str, Any]:
    provider = req.provider.lower()
    default_profiles = {
        "google": ("Roshan (Google)", "roshan.google@medguardian.app"),
        "facebook": ("Family Caregiver (Facebook)", "caregiver.fb@medguardian.app"),
        "apple": ("Senior Patient (Apple)", "senior.apple@medguardian.app"),
        "guest": ("Guest Senior User", f"guest-{uuid.uuid4().hex[:6]}@medguardian.app"),
    }
    def_name, def_email = default_profiles[provider]
    email = (req.email or def_email).strip().lower()
    full_name = (req.full_name or def_name).strip()

    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM users WHERE email = ?", (email,))
        row = await cur.fetchone()
        if row:
            user = _serialize_user(row)
        else:
            uid = f"usr-{uuid.uuid4().hex[:10]}"
            now = datetime.now(timezone.utc).isoformat()
            await conn.execute(
                """
                INSERT INTO users (id, email, full_name, provider, avatar_url, password_hash, age_group, created_at)
                VALUES (?, ?, ?, ?, '', '', ?, ?)
                """,
                (uid, email, full_name, provider, req.age_group, now),
            )
            await conn.commit()
            cur = await conn.execute("SELECT * FROM users WHERE id = ?", (uid,))
            user = _serialize_user(await cur.fetchone())
    finally:
        await conn.close()

    token = await _create_session(user["id"])
    return {"token": token, "user": user}


async def _get_user_by_token(authorization: str | None) -> dict[str, Any] | None:
    if not authorization:
        return None
    token = authorization.replace("Bearer ", "").strip()
    if not token:
        return None
    conn = await get_db()
    try:
        cur = await conn.execute(
            """
            SELECT u.* FROM users u
            JOIN user_sessions s ON s.user_id = u.id
            WHERE s.token = ?
            """,
            (token,),
        )
        row = await cur.fetchone()
        return _serialize_user(row) if row else None
    finally:
        await conn.close()


@router.get("/me")
async def get_me(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = await _get_user_by_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not signed in.")
    return {"user": user}


@router.patch("/me")
async def update_me(req: ProfileUpdateRequest, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    user = await _get_user_by_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not signed in.")
    conn = await get_db()
    try:
        await conn.execute(
            """
            UPDATE users
            SET full_name = ?, age_group = ?, allergies_json = ?, conditions_json = ?
            WHERE id = ?
            """,
            (
                req.full_name if req.full_name is not None else user["full_name"],
                req.age_group if req.age_group is not None else user["age_group"],
                json.dumps(req.allergies if req.allergies is not None else user["allergies"]),
                json.dumps(req.existing_conditions if req.existing_conditions is not None else user["existing_conditions"]),
                user["id"],
            ),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],))
        updated = _serialize_user(await cur.fetchone())
    finally:
        await conn.close()
    return {"user": updated}


@router.post("/logout")
async def logout(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if authorization:
        token = authorization.replace("Bearer ", "").strip()
        conn = await get_db()
        try:
            await conn.execute("DELETE FROM user_sessions WHERE token = ?", (token,))
            await conn.commit()
        finally:
            await conn.close()
    return {"ok": True}
