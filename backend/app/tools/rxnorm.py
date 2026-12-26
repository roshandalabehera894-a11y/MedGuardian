from __future__ import annotations

import difflib
import json
import re
import time
from typing import Any

import httpx

from app.config import settings
from app.db.database import get_db

RXNORM_BASE = "https://rxnav.nlm.nih.gov/REST"


def _normalize_key(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s\-]", " ", name.lower())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _strip_dosage_suffix(name: str) -> str:
    cleaned = re.sub(r"\b\d+(\.\d+)?\s*(mg|mcg|g|ml|iu)\b", "", name, flags=re.IGNORECASE)
    cleaned = re.sub(r"[\-\(\)]", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


async def _lookup_local_catalog(
    raw_name: str, allow_fuzzy: bool = False, db_path: str | None = None
) -> dict[str, Any] | None:
    key = _normalize_key(raw_name)
    key_no_hyphen = key.replace("-", " ")
    conn = await get_db(db_path)
    try:
        cur = await conn.execute("SELECT * FROM drug_brand_catalog")
        rows = [dict(r) for r in await cur.fetchall()]
    finally:
        await conn.close()

    for r in rows:
        rk = r["normalized_key"].lower()
        if key == rk or key_no_hyphen == rk.replace("-", " "):
            return {
                "brand_name": r["brand_name"],
                "active_ingredients": json.loads(r["active_ingredients_json"]),
                "drug_class": r["drug_class"],
                "rxcui": r["rxcui"],
                "notes": r["notes"],
                "match_type": "exact_local_catalog",
                "fuzzy_corrected_from": None,
            }

    base_term = _strip_dosage_suffix(key_no_hyphen)
    for r in rows:
        ingredients = json.loads(r["active_ingredients_json"])
        if len(ingredients) == 1:
            ing = ingredients[0]
            if base_term in (ing["name"].lower(), ing.get("synonym", "").lower()):
                return {
                    "brand_name": raw_name,
                    "active_ingredients": ingredients,
                    "drug_class": r["drug_class"],
                    "rxcui": r["rxcui"],
                    "notes": r["notes"],
                    "match_type": "generic_ingredient_match",
                    "fuzzy_corrected_from": None,
                }

    if allow_fuzzy:
        catalog_keys = [r["normalized_key"].lower() for r in rows]
        best = difflib.get_close_matches(key_no_hyphen, catalog_keys, n=1, cutoff=0.72)
        if not best:
            base_keys = [_strip_dosage_suffix(k.replace("-", " ")) for k in catalog_keys]
            best_base = difflib.get_close_matches(base_term, base_keys, n=1, cutoff=0.75)
            if best_base:
                idx = base_keys.index(best_base[0])
                r = rows[idx]
                return {
                    "brand_name": r["brand_name"],
                    "active_ingredients": json.loads(r["active_ingredients_json"]),
                    "drug_class": r["drug_class"],
                    "rxcui": r["rxcui"],
                    "notes": r["notes"],
                    "match_type": "fuzzy_brand_correction",
                    "fuzzy_corrected_from": raw_name,
                }
        else:
            idx = catalog_keys.index(best[0])
            r = rows[idx]
            return {
                "brand_name": r["brand_name"],
                "active_ingredients": json.loads(r["active_ingredients_json"]),
                "drug_class": r["drug_class"],
                "rxcui": r["rxcui"],
                "notes": r["notes"],
                "match_type": "fuzzy_brand_correction",
                "fuzzy_corrected_from": raw_name,
            }

    return None


async def _query_live_rxnorm(query: str) -> dict[str, Any] | None:
    if settings.clinical_api_mode == "offline":
        return None

    timeout = httpx.Timeout(settings.api_timeout_seconds)
    async with httpx.AsyncClient(timeout=timeout) as client:
        try:
            r = await client.get(f"{RXNORM_BASE}/rxcui.json", params={"name": query, "search": "2"})
            if r.status_code == 200:
                data = r.json()
                ids = data.get("idGroup", {}).get("rxnormId") or []
                if ids:
                    return {
                        "rxcui": ids[0],
                        "rxnorm_query": query,
                        "endpoint": "rxcui.json",
                        "resolved_name": query,
                    }
        except Exception:
            pass

        try:
            r = await client.get(
                f"{RXNORM_BASE}/approximateTerm.json",
                params={"term": query, "maxEntries": "3"},
            )
            if r.status_code == 200:
                data = r.json()
                candidates = data.get("approximateGroup", {}).get("candidate") or []
                if candidates:
                    top = candidates[0]
                    score = int(top.get("score", 0))
                    if score >= 50 and top.get("rxcui"):
                        return {
                            "rxcui": top["rxcui"],
                            "rxnorm_query": query,
                            "endpoint": "approximateTerm.json",
                            "resolved_name": top.get("name") or query,
                            "score": score,
                        }
        except Exception:
            pass

        try:
            r = await client.get(f"{RXNORM_BASE}/drugs.json", params={"name": query})
            if r.status_code == 200:
                data = r.json()
                groups = data.get("drugGroup", {}).get("conceptGroup") or []
                for g in groups:
                    props = g.get("conceptProperties") or []
                    if props:
                        return {
                            "rxcui": props[0].get("rxcui", ""),
                            "rxnorm_query": query,
                            "endpoint": "drugs.json",
                            "resolved_name": props[0].get("name") or query,
                        }
        except Exception:
            pass

    return None


async def normalize_drug_rxnorm(
    raw_name: str,
    allow_fuzzy_local: bool = False,
    db_path: str | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        local = await _lookup_local_catalog(raw_name, allow_fuzzy=allow_fuzzy_local, db_path=db_path)
        live_info = None

        if local:
            primary_ing = local["active_ingredients"][0]["name"]
            live_info = await _query_live_rxnorm(primary_ing)
            source = "live_api" if live_info else "verified_local_fallback"
            rxcui = (live_info or {}).get("rxcui") or local["rxcui"]
            latency_ms = int((time.perf_counter() - t0) * 1000)
            return {
                "tool_name": "normalize_drug_rxnorm",
                "status": "ok",
                "latency_ms": latency_ms,
                "source": source,
                "data": {
                    "raw_name": raw_name,
                    "resolved": True,
                    "canonical_brand": local["brand_name"],
                    "active_ingredients": local["active_ingredients"],
                    "drug_class": local["drug_class"],
                    "rxcui": rxcui,
                    "match_type": local["match_type"],
                    "fuzzy_corrected_from": local["fuzzy_corrected_from"],
                    "rxnorm_live_verified": bool(live_info),
                    "notes": local["notes"],
                },
                "error_message": "",
            }

        live_info = await _query_live_rxnorm(raw_name)
        latency_ms = int((time.perf_counter() - t0) * 1000)

        if live_info and live_info.get("rxcui"):
            resolved_name = live_info.get("resolved_name") or raw_name
            return {
                "tool_name": "normalize_drug_rxnorm",
                "status": "ok",
                "latency_ms": latency_ms,
                "source": "live_api",
                "data": {
                    "raw_name": raw_name,
                    "resolved": True,
                    "canonical_brand": resolved_name,
                    "active_ingredients": [{"name": _strip_dosage_suffix(resolved_name) or resolved_name, "strength_mg": None}],
                    "drug_class": "RxNorm Resolved",
                    "rxcui": live_info["rxcui"],
                    "match_type": f"rxnorm_{live_info['endpoint']}",
                    "fuzzy_corrected_from": None,
                    "rxnorm_live_verified": True,
                    "notes": "Resolved via live NIH RxNorm API.",
                },
                "error_message": "",
            }

        return {
            "tool_name": "normalize_drug_rxnorm",
            "status": "ok",
            "latency_ms": latency_ms,
            "source": "verified_local_fallback",
            "data": {
                "raw_name": raw_name,
                "resolved": False,
                "canonical_brand": raw_name,
                "active_ingredients": [],
                "drug_class": "Unresolved Regional/OCR Name",
                "rxcui": "",
                "match_type": "unresolved",
                "fuzzy_corrected_from": None,
                "rxnorm_live_verified": False,
                "notes": f"Could not resolve '{raw_name}' via exact brand map or NIH RxNorm; requires fuzzy/regional verification.",
            },
            "error_message": "",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "normalize_drug_rxnorm",
            "status": "error",
            "latency_ms": latency_ms,
            "source": "verified_local_fallback",
            "data": {"raw_name": raw_name, "resolved": False, "active_ingredients": []},
            "error_message": str(exc),
        }
