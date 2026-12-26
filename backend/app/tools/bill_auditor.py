from __future__ import annotations

import difflib
import re
import time
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from app.db.database import get_db


def _d(val: Any) -> Decimal:
    try:
        return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except Exception:
        return Decimal("0.00")


def _clean_item_name(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9\s]", " ", name.lower())
    s = re.sub(r"\b(tab|tablet|cap|capsule|strip|test|charge|charges|kit|unit|pack)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


async def _find_benchmark(item_name: str, pricing_rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    low = item_name.lower()
    cleaned = _clean_item_name(item_name)

    for row in pricing_rows:
        k = row["item_key"].lower()
        if k in low or k in cleaned:
            return row

    keys = [r["item_key"].lower() for r in pricing_rows]
    best = difflib.get_close_matches(cleaned, keys, n=1, cutoff=0.68)
    if best:
        return pricing_rows[keys.index(best[0])]

    return None


async def audit_hospital_bill_math_and_prices(
    bill_items: list[dict[str, Any]],
    db_path: str | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    try:
        conn = await get_db(db_path)
        try:
            cur = await conn.execute("SELECT * FROM reference_pricing")
            pricing_rows = [dict(r) for r in await cur.fetchall()]
        finally:
            await conn.close()

        anomalies: list[dict[str, Any]] = []
        audited_lines: list[dict[str, Any]] = []

        total_billed = Decimal("0.00")
        total_verified_fair = Decimal("0.00")
        math_overcharge_total = Decimal("0.00")
        duplicate_overcharge_total = Decimal("0.00")
        markup_excess_total = Decimal("0.00")
        generic_savings_total = Decimal("0.00")

        seen_items: list[tuple[int, str, str, Decimal]] = []

        for idx, item in enumerate(bill_items, start=1):
            line_no = int(item.get("line_no") or idx)
            item_name = str(item.get("item_name") or f"Line Item {line_no}").strip()
            category = str(item.get("category") or "General").strip()
            date_str = str(item.get("date") or "").strip()
            qty = _d(item.get("quantity", 1))
            unit_price = _d(item.get("unit_price", 0))
            billed_total = _d(item.get("billed_total", 0))

            expected_total = (qty * unit_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            total_billed += billed_total

            line_flags: list[str] = []
            line_disputable = Decimal("0.00")

            math_diff = billed_total - expected_total
            if abs(math_diff) >= Decimal("1.00"):
                line_flags.append("MATH_ERROR")
                if math_diff > 0:
                    math_overcharge_total += math_diff
                    line_disputable += math_diff
                anomalies.append({
                    "type": "ARITHMETIC_ERROR",
                    "severity": "HIGH",
                    "line_no": line_no,
                    "item_name": item_name,
                    "billed_amount": float(billed_total),
                    "expected_amount": float(expected_total),
                    "disputable_amount_inr": float(max(math_diff, Decimal("0.00"))),
                    "explanation": (
                        f"Line #{line_no} ({item_name}): {qty:g} × ₹{unit_price:,.2f} = ₹{expected_total:,.2f}, "
                        f"but billed as ₹{billed_total:,.2f} (arithmetic overcharge of ₹{math_diff:,.2f})."
                    ),
                })

            cleaned = _clean_item_name(item_name)
            dup_match = None
            for prev_line, prev_clean, prev_date, _ in seen_items:
                same_date = (not date_str or not prev_date or date_str == prev_date)
                sim = difflib.SequenceMatcher(None, cleaned, prev_clean).ratio()
                if same_date and (cleaned == prev_clean or sim >= 0.88):
                    dup_match = prev_line
                    break

            is_duplicate = dup_match is not None
            if is_duplicate:
                line_flags.append("DUPLICATE_CHARGE")
                duplicate_overcharge_total += billed_total
                line_disputable = billed_total
                anomalies.append({
                    "type": "DUPLICATE_LINE_ITEM",
                    "severity": "HIGH",
                    "line_no": line_no,
                    "duplicate_of_line": dup_match,
                    "item_name": item_name,
                    "billed_amount": float(billed_total),
                    "expected_amount": 0.0,
                    "disputable_amount_inr": float(billed_total),
                    "explanation": (
                        f"Line #{line_no} ({item_name}) duplicates Line #{dup_match}"
                        f"{f' on {date_str}' if date_str else ''} — duplicate charge of ₹{billed_total:,.2f}."
                    ),
                })
            else:
                seen_items.append((line_no, cleaned, date_str, billed_total))

            benchmark = await _find_benchmark(item_name, pricing_rows)
            benchmark_unit = None
            benchmark_source = ""
            generic_equiv = ""
            markup_ratio = None

            if benchmark and not is_duplicate:
                ref_ceiling = _d(benchmark["nppa_ceiling_inr"])
                jan_aushadhi = _d(benchmark["jan_aushadhi_price_inr"])
                benchmark_unit = float(ref_ceiling)
                benchmark_source = benchmark["source"]
                generic_equiv = benchmark["generic_name"]

                effective_unit = unit_price if unit_price > 0 else billed_total
                if ref_ceiling > 0:
                    ratio = float(effective_unit / ref_ceiling)
                    markup_ratio = round(ratio, 2)
                    if ratio >= 2.5:
                        line_flags.append("EXCESSIVE_MARKUP")
                        fair_line = (qty * ref_ceiling).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                        excess = max(expected_total - fair_line, Decimal("0.00"))
                        markup_excess_total += excess
                        line_disputable += excess
                        anomalies.append({
                            "type": "EXCESSIVE_MARKUP",
                            "severity": "HIGH" if ratio >= 3.5 else "MODERATE",
                            "line_no": line_no,
                            "item_name": item_name,
                            "billed_amount": float(expected_total),
                            "expected_amount": float(fair_line),
                            "markup_ratio": markup_ratio,
                            "disputable_amount_inr": float(excess),
                            "generic_equivalent": generic_equiv,
                            "benchmark_source": benchmark_source,
                            "explanation": (
                                f"Line #{line_no} ({item_name}): Billed at ₹{effective_unit:,.2f}/unit vs "
                                f"{benchmark_source} benchmark ₹{ref_ceiling:,.2f}/unit ({markup_ratio}× markup; "
                                f"excess ₹{excess:,.2f})."
                            ),
                        })

                if benchmark["category"] == "Medication" and effective_unit > jan_aushadhi:
                    saving = ((effective_unit - jan_aushadhi) * qty).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                    generic_savings_total += saving

            fair_amt = max(billed_total - line_disputable, Decimal("0.00"))
            total_verified_fair += fair_amt

            audited_lines.append({
                "line_no": line_no,
                "item_name": item_name,
                "category": category,
                "date": date_str,
                "quantity": float(qty),
                "unit_price": float(unit_price),
                "expected_total": float(expected_total),
                "billed_total": float(billed_total),
                "benchmark_unit_inr": benchmark_unit,
                "markup_ratio": markup_ratio,
                "generic_equivalent": generic_equiv,
                "benchmark_source": benchmark_source,
                "flags": line_flags,
                "disputable_amount_inr": float(line_disputable),
            })

        total_disputable = (
            math_overcharge_total + duplicate_overcharge_total + markup_excess_total
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "audit_hospital_bill_math_and_prices",
            "status": "ok",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {
                "audited_lines": audited_lines,
                "bill_anomalies": anomalies,
                "bill_summary": {
                    "line_count": len(audited_lines),
                    "total_billed_inr": float(total_billed),
                    "verified_fair_total_inr": float(total_verified_fair),
                    "math_overcharge_inr": float(math_overcharge_total),
                    "duplicate_overcharge_inr": float(duplicate_overcharge_total),
                    "markup_excess_inr": float(markup_excess_total),
                    "total_disputable_inr": float(total_disputable),
                    "bill_generic_savings_inr": float(generic_savings_total),
                    "anomalies_count": len(anomalies),
                },
            },
            "error_message": "",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "tool_name": "audit_hospital_bill_math_and_prices",
            "status": "error",
            "latency_ms": latency_ms,
            "source": "deterministic_python",
            "data": {"audited_lines": [], "bill_anomalies": [], "bill_summary": {}},
            "error_message": str(exc),
        }
