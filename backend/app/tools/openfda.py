from __future__ import annotations

import asyncio
import time
from collections import defaultdict
from typing import Any

import httpx

from app.config import settings
from app.db.database import get_db

OPENFDA_LABEL_URL = "https://api.fda.gov/drug/label.json"


def _truncate(text: str, limit: int = 380) -> str:
    clean = " ".join(text.split())
    return clean if len(clean) <= limit else clean[: limit - 1].rstrip() + "…"


async def _fetch_openfda_label(ingredient: str) -> dict[str, Any] | None:
    if settings.clinical_api_mode == "offline":
        return None
    timeout = httpx.Timeout(settings.api_timeout_seconds)
    query_name = ingredient.strip().lower()
    if query_name == "paracetamol":
        query_name = "acetaminophen"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.get(
                OPENFDA_LABEL_URL,
                params={"search": f'openfda.generic_name:"{query_name}"', "limit": "1"},
            )
            if r.status_code != 200:
                return None
            results = r.json().get("results") or []
            if not results:
                return None
            label = results[0]
            return {
                "ingredient": ingredient,
                "source": "live_api",
                "drug_interactions": _truncate(" ".join(label.get("drug_interactions", []))),
                "warnings": _truncate(" ".join(label.get("warnings", []) or label.get("warnings_and_cautions", []))),
                "boxed_warning": _truncate(" ".join(label.get("boxed_warning", []))),
                "dosage_and_administration": _truncate(" ".join(label.get("dosage_and_administration", []))),
                "openfda_brand_names": (label.get("openfda", {}).get("brand_name") or [])[:3],
            }
    except Exception:
        return None


def compute_cumulative_daily_doses(
    normalized_meds: list[dict[str, Any]],
    patient_context: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    patient_context = patient_context or {}
    age_group = str(patient_context.get("age_group", "")).lower()
    is_senior = any(tok in age_group for tok in ("60", "65", "senior", "elder"))

    DAILY_LIMITS_MG = {
        "Acetaminophen": {"adult_max": 4000.0, "warn_threshold": 2800.0 if is_senior else 3000.0, "unit": "mg"},
        "Ibuprofen": {"adult_max": 2400.0, "warn_threshold": 1200.0 if is_senior else 1600.0, "unit": "mg"},
        "Diclofenac": {"adult_max": 150.0, "warn_threshold": 100.0, "unit": "mg"},
        "Aspirin": {"adult_max": 325.0, "warn_threshold": 300.0, "unit": "mg"},
        "Domperidone": {"adult_max": 30.0, "warn_threshold": 30.0, "unit": "mg"},
    }

    ingredient_totals: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"total_daily_mg": 0.0, "sources": []}
    )

    for med in normalized_meds:
        doses_per_day = float(med.get("doses_per_day") or 1.0)
        brand = med.get("canonical_brand") or med.get("raw_name") or "Unknown"
        prescriber = med.get("prescriber_source") or "Prescription"
        for ing in med.get("active_ingredients", []):
            name = ing.get("name", "").strip()
            if not name:
                continue
            if name.lower() == "paracetamol":
                name = "Acetaminophen"
            strength = ing.get("strength_mg")
            if strength is None:
                strength = med.get("strength_mg") or 0.0
            daily_mg = round(float(strength) * doses_per_day, 2)
            ingredient_totals[name]["total_daily_mg"] = round(
                ingredient_totals[name]["total_daily_mg"] + daily_mg, 2
            )
            ingredient_totals[name]["sources"].append({
                "brand": brand,
                "prescriber": prescriber,
                "strength_mg": float(strength),
                "doses_per_day": doses_per_day,
                "daily_mg": daily_mg,
            })

    alerts: list[dict[str, Any]] = []
    for ing_name, info in ingredient_totals.items():
        sources = info["sources"]
        total_mg = info["total_daily_mg"]
        limits = DAILY_LIMITS_MG.get(ing_name)
        is_duplicate = len(sources) >= 2

        if is_duplicate or (limits and total_mg >= limits["warn_threshold"]):
            max_mg = limits["adult_max"] if limits else max(total_mg * 1.25, 1000.0)
            warn_mg = limits["warn_threshold"] if limits else max_mg * 0.75
            severity = "HIGH" if (limits and total_mg >= warn_mg) else "MODERATE"
            if ing_name == "Acetaminophen" and is_duplicate and total_mg >= 2500.0:
                severity = "HIGH"

            source_desc = " + ".join(
                f"{s['brand']} ({int(s['strength_mg'])}mg × {s['doses_per_day']:g}/day = {int(s['daily_mg'])}mg)"
                for s in sources
            )
            display_name = "Acetaminophen (Paracetamol)" if ing_name == "Acetaminophen" else ing_name
            pct_of_limit = round((total_mg / max_mg) * 100, 1) if max_mg else 0.0

            alerts.append({
                "ingredient": display_name,
                "canonical_ingredient": ing_name,
                "severity": severity,
                "is_duplicate_across_brands": is_duplicate,
                "total_daily_mg": total_mg,
                "safe_reference_limit_mg": warn_mg,
                "adult_max_daily_mg": max_mg,
                "percent_of_max": pct_of_limit,
                "contributing_sources": sources,
                "message": (
                    f"Duplicate active ingredient detected across {len(sources)} medicines: {source_desc}. "
                    f"Combined daily intake is {int(total_mg)} mg/day "
                    f"(vs conservative {'senior 60+' if is_senior else 'adult'} safety threshold of {int(warn_mg)} mg/day; "
                    f"FDA adult ceiling {int(max_mg)} mg/day)."
                    if is_duplicate
                    else f"High cumulative daily dose of {display_name}: {int(total_mg)} mg/day approaches/exceeds the {int(warn_mg)} mg/day safety limit."
                ),
                "doctor_question": (
                    f"My prescriptions together provide {int(total_mg)} mg/day of {display_name} from "
                    f"{' and '.join(s['brand'] for s in sources)}. Could you verify my safe total daily limit and confirm whether both are needed?"
                ),
                "source_citation": "Deterministic Dose Calculator + OpenFDA Drug Label",
            })

    return alerts


async def check_openfda_interactions_and_warnings(
    ingredients_list: list[str],
    normalized_meds: list[dict[str, Any]],
    patient_context: dict[str, Any] | None = None,
    db_path: str | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    unique_ingredients = sorted({
        ("Acetaminophen" if i.strip().lower() == "paracetamol" else i.strip())
        for i in ingredients_list
        if i and i.strip()
    })

    try:
        fda_tasks = [_fetch_openfda_label(ing) for ing in unique_ingredients]
        fda_results_raw = await asyncio.gather(*fda_tasks, return_exceptions=True)

        openfda_labels: dict[str, dict[str, Any]] = {}
        live_hits = 0
        for ing, res in zip(unique_ingredients, fda_results_raw):
            if isinstance(res, dict) and res:
                openfda_labels[ing] = res
                live_hits += 1

        conn = await get_db(db_path)
        try:
            for ing in unique_ingredients:
                if ing not in openfda_labels:
                    cur = await conn.execute(
                        "SELECT * FROM drug_monographs WHERE LOWER(generic_name) = ?",
                        (ing.lower(),),
                    )
                    row = await cur.fetchone()
                    if row:
                        openfda_labels[ing] = {
                            "ingredient": ing,
                            "source": "verified_local_fallback",
                            "drug_interactions": row["contraindications"],
                            "warnings": row["geriatric_precautions"],
                            "boxed_warning": row["boxed_warning"],
                            "dosage_and_administration": row["standard_adult_dose"],
                            "citation": row["source_citation"],
                        }

            cur_rules = await conn.execute("SELECT * FROM interaction_rules")
            rules = [dict(r) for r in await cur_rules.fetchall()]
        finally:
            await conn.close()

        ing_lower_set = {i.lower() for i in unique_ingredients}
        ing_to_brands: dict[str, list[str]] = defaultdict(list)
        for med in normalized_meds:
            bname = med.get("canonical_brand") or med.get("raw_name") or ""
            for ing_obj in med.get("active_ingredients", []):
                nm = ing_obj.get("name", "").lower()
                if nm == "paracetamol":
                    nm = "acetaminophen"
                if bname and bname not in ing_to_brands[nm]:
                    ing_to_brands[nm].append(bname)

        interactions: list[dict[str, Any]] = []
        for rule in rules:
            a = rule["ingredient_a"].lower()
            b = rule["ingredient_b"].lower()
            if a in ing_lower_set and b in ing_lower_set:
                fda_excerpt_a = openfda_labels.get(rule["ingredient_a"], {})
                fda_excerpt_b = openfda_labels.get(rule["ingredient_b"], {})
                excerpt = (
                    fda_excerpt_a.get("drug_interactions")
                    or fda_excerpt_b.get("drug_interactions")
                    or fda_excerpt_a.get("boxed_warning")
                    or fda_excerpt_b.get("warnings")
                    or rule["mechanism"]
                )
                interactions.append({
                    "pair": [rule["ingredient_a"], rule["ingredient_b"]],
                    "brands_involved": sorted(set(ing_to_brands[a] + ing_to_brands[b])),
                    "severity": rule["severity"],
                    "title": rule["title"],
                    "mechanism": rule["mechanism"],
                    "clinical_risk": rule["clinical_risk"],
                    "doctor_question": rule["doctor_question"],
                    "openfda_excerpt": excerpt,
                    "source_citation": rule["source_citation"],
                    "data_source": (
                        "live_api"
                        if (fda_excerpt_a.get("source") == "live_api" or fda_excerpt_b.get("source") == "live_api")
                        else "verified_local_fallback"
                    ),
                })

        sev_rank = {"HIGH": 0, "MODERATE": 1, "INFO": 2}
        interactions.sort(key=lambda x: sev_rank.get(x["severity"], 9))

        duplicate_alerts = compute_cumulative_daily_doses(normalized_meds, patient_context)

        allergies = [a.lower().strip() for a in (patient_context or {}).get("allergies", []) if a.strip()]
        for allergy in allergies:
            for ing in unique_ingredients:
                if allergy in ing.lower() or (allergy == "penicillin" and ing.lower() == "amoxicillin"):
                    interactions.insert(0, {
                        "pair": [ing, f"Allergy: {allergy}"],
                        "brands_involved": ing_to_brands[ing.lower()],
                        "severity": "HIGH",
                        "title": f"Recorded Drug Allergy Match: {ing}",
                        "mechanism": f"Patient profile lists allergy to '{allergy}', which matches or cross-reacts with {ing}.",
                        "clinical_risk": "Potential allergic or anaphylactic reaction.",
                        "doctor_question": f"My profile notes an allergy to {allergy}, and {ing} appears on my prescription. Please confirm whether this medication is safe for me.",
                        "openfda_excerpt": openfda_labels.get(ing, {}).get("warnings", "Contraindicated in known hypersensitivity."),
                        "source_citation": "Patient Allergy Cross-Check + OpenFDA Label",
                        "data_source": "deterministic_python",
                    })

        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "check_openfda_interactions_and_warnings",
            "status": "ok",
            "latency_ms": latency_ms,
            "source": "live_api" if live_hits > 0 else "verified_local_fallback",
            "data": {
                "ingredients_checked": unique_ingredients,
                "live_openfda_hits": live_hits,
                "openfda_labels": openfda_labels,
                "drug_interactions": interactions,
                "duplicate_ingredient_alerts": duplicate_alerts,
            },
            "error_message": "",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "check_openfda_interactions_and_warnings",
            "status": "error",
            "latency_ms": latency_ms,
            "source": "verified_local_fallback",
            "data": {"drug_interactions": [], "duplicate_ingredient_alerts": []},
            "error_message": str(exc),
        }
