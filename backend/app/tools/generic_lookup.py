from __future__ import annotations

import time
from typing import Any

from app.db.database import get_db


async def lookup_generic_alternatives(
    normalized_meds: list[dict[str, Any]],
    db_path: str | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        conn = await get_db(db_path)
        try:
            cur = await conn.execute("SELECT * FROM reference_pricing WHERE category = 'Medication'")
            rows = [dict(r) for r in await cur.fetchall()]
        finally:
            await conn.close()

        alternatives: list[dict[str, Any]] = []
        seen_brands: set[str] = set()
        total_monthly_savings = 0.0

        for med in normalized_meds:
            brand = (med.get("canonical_brand") or med.get("raw_name") or "").strip()
            if not brand or brand.lower() in seen_brands:
                continue
            seen_brands.add(brand.lower())

            match = None
            low_b = brand.lower()
            for r in rows:
                if r["item_key"] in low_b or low_b in r["item_key"] or r["item_key"].split()[0] == low_b.split()[0]:
                    match = r
                    break

            if match:
                brand_price = float(match["typical_hospital_mrp_inr"])
                ja_price = float(match["jan_aushadhi_price_inr"])
                doses_per_day = float(med.get("doses_per_day") or 1.0)
                strips_per_month = max(1, round((doses_per_day * 30) / 15))
                if "120 tabs" in match["unit_desc"]:
                    strips_per_month = 1
                monthly_brand = round(brand_price * strips_per_month, 2)
                monthly_ja = round(ja_price * strips_per_month, 2)
                monthly_saving = round(max(monthly_brand - monthly_ja, 0.0), 2)
                total_monthly_savings = round(total_monthly_savings + monthly_saving, 2)

                alternatives.append({
                    "prescribed_brand": brand,
                    "generic_molecule": match["generic_name"],
                    "unit_desc": match["unit_desc"],
                    "branded_mrp_inr": brand_price,
                    "jan_aushadhi_inr": ja_price,
                    "estimated_monthly_savings_inr": monthly_saving,
                    "savings_percent": round(((brand_price - ja_price) / brand_price) * 100, 1) if brand_price else 0.0,
                    "source": match["source"],
                    "pharmacist_note": (
                        f"Ask your doctor/pharmacist if {match['generic_name']} (exact same active molecule) "
                        f"is suitable for you."
                    ),
                })

        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "lookup_generic_alternatives",
            "status": "ok",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {
                "generic_alternatives": alternatives,
                "total_estimated_monthly_savings_inr": total_monthly_savings,
            },
            "error_message": "",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "lookup_generic_alternatives",
            "status": "error",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {"generic_alternatives": [], "total_estimated_monthly_savings_inr": 0.0},
            "error_message": str(exc),
        }
