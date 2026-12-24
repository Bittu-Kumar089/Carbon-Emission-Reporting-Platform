"""CarbonTrack AI — Python Emission Calculation & Analytics Engine.

Uses Pandas and NumPy for:
  1. Unit-validated GHG calculations: Activity Data x Emission Factor = GHG Emissions
  2. Date-bounded historical emission factor lookup
  3. Year-over-Year (YoY) comparison by scope
  4. Emission intensity (kgCO2e / production unit or employee)
  5. Emission hotspot breakdown by source
  6. 12-month trend aggregation
  7. Historical accuracy variance audit (factor valid on activity_date vs latest factor)

Can be imported directly in Python or invoked via stdin/stdout JSON CLI by Node.js.
"""

from __future__ import annotations

import json
import sys
from datetime import date
from typing import Any

import numpy as np
import pandas as pd

# Conversion multiplier to express activity_quantity in the factor denominator unit
# Key: (activity_unit_lower, ef_denominator_lower)
ACTIVITY_UNIT_CONVERSIONS: dict[tuple[str, str], float] = {
    ("tonnes", "t"): 1.0,
    ("t", "t"): 1.0,
    ("tonne", "t"): 1.0,
    ("kg", "t"): 0.001,
    ("t", "kg"): 1000.0,
    ("tonnes", "kg"): 1000.0,
    ("kl", "kl"): 1.0,
    ("liter", "kl"): 0.001,
    ("liters", "kl"): 0.001,
    ("l", "kl"): 0.001,
    ("kl", "liter"): 1000.0,
    ("kl", "l"): 1000.0,
    ("liter", "liter"): 1.0,
    ("liters", "liter"): 1.0,
    ("l", "liter"): 1.0,
    ("nm3", "nm3"): 1.0,
    ("knm3", "nm3"): 1000.0,
    ("knm3", "knm3"): 1.0,
    ("nm3", "knm3"): 0.001,
    ("kwh", "kwh"): 1.0,
    ("mwh", "kwh"): 1000.0,
    ("kwh", "mwh"): 0.001,
    ("mwh", "mwh"): 1.0,
    ("gj", "gj"): 1.0,
    ("km", "km"): 1.0,
    ("tonne-km", "tonne-km"): 1.0,
    ("units", "unit"): 1.0,
    ("unit", "unit"): 1.0,
    ("inr", "inr"): 1.0,
}

# Numerator multiplier to convert factor result into kgCO2e
NUMERATOR_TO_KGCO2E: dict[str, float] = {
    "kgco2e": 1.0,
    "kgco2": 1.0,
    "tco2e": 1000.0,
    "tco2": 1000.0,
}


def parse_ef_unit(ef_unit: str) -> tuple[str, str]:
    """Split 'kgCO2e/kWh' into ('kgco2e', 'kwh')."""
    if not ef_unit or "/" not in ef_unit:
        raise ValueError(f"Invalid emission factor unit format: '{ef_unit}'. Expected '<mass>/<unit>'.")
    numerator, denominator = ef_unit.split("/", 1)
    num_clean = numerator.strip().lower()
    den_clean = denominator.strip().lower()
    if num_clean not in NUMERATOR_TO_KGCO2E:
        raise ValueError(f"Unsupported emission factor numerator '{numerator}' in '{ef_unit}'.")
    return num_clean, den_clean


def convert_and_calculate(
    quantity: float,
    activity_unit: str,
    factor_value: float,
    ef_unit: str,
) -> dict[str, Any]:
    """Calculate GHG emissions with explicit unit compatibility validation.

    Returns exact values in both kgCO2e and tCO2e, or raises ValueError if units
    are incompatible or inputs are negative.
    """
    qty = float(quantity)
    ef = float(factor_value)
    if np.isnan(qty) or np.isnan(ef) or qty < 0 or ef < 0:
        raise ValueError("Quantity and emission factor must be non-negative finite numbers.")

    act_clean = str(activity_unit).strip().lower()
    ef_num, ef_den = parse_ef_unit(ef_unit)

    conv_key = (act_clean, ef_den)
    if conv_key not in ACTIVITY_UNIT_CONVERSIONS:
        raise ValueError(
            f"Incompatible units: activity unit '{activity_unit}' cannot be multiplied by factor unit '{ef_unit}'."
        )

    unit_multiplier = ACTIVITY_UNIT_CONVERSIONS[conv_key]
    normalized_quantity = qty * unit_multiplier
    kgco2e = normalized_quantity * ef * NUMERATOR_TO_KGCO2E[ef_num]
    tco2e = kgco2e / 1000.0

    return {
        "input_quantity": qty,
        "activity_unit": activity_unit,
        "normalized_quantity": round(normalized_quantity, 6),
        "factor_value_used": ef,
        "factor_unit_used": ef_unit,
        "unit_multiplier": unit_multiplier,
        "calculated_emission_kgco2e": round(kgco2e, 4),
        "calculated_emission_tco2e": round(tco2e, 6),
        "unit_match_status": "exact_match" if unit_multiplier == 1.0 else "converted_match",
    }


def select_historical_factor(
    factors_df: pd.DataFrame,
    scope: str,
    activity_name: str,
    activity_unit: str,
    activity_date: str | date,
) -> dict[str, Any] | None:
    """Select the emission factor version valid on `activity_date` (not just the latest)."""
    if factors_df.empty:
        return None

    target_date = pd.to_datetime(activity_date).normalize()
    df = factors_df.copy()
    df["valid_from_dt"] = pd.to_datetime(df["valid_from"]).dt.normalize()
    df["valid_to_dt"] = pd.to_datetime(df["valid_to"], errors="coerce").dt.normalize()

    matches = df[
        (df["scope"].str.lower() == str(scope).strip().lower())
        & (df["activity_name"].str.lower() == str(activity_name).strip().lower())
        & (df["activity_unit"].str.lower() == str(activity_unit).strip().lower())
        & (df["valid_from_dt"] <= target_date)
        & (df["valid_to_dt"].isna() | (df["valid_to_dt"] >= target_date))
    ]

    if matches.empty:
        return None

    best = matches.sort_values(
        by=["valid_from_dt", "factor_version"], ascending=[False, False]
    ).iloc[0]

    return {
        "id": int(best["id"]) if "id" in best and pd.notna(best["id"]) else None,
        "scope": str(best["scope"]),
        "activity_name": str(best["activity_name"]),
        "activity_unit": str(best["activity_unit"]),
        "ef_unit": str(best["ef_unit"]),
        "co2e_factor": float(best["co2e_factor"]),
        "factor_version": int(best["factor_version"]),
        "valid_from": str(best["valid_from_dt"].date()),
        "valid_to": None if pd.isna(best["valid_to_dt"]) else str(best["valid_to_dt"].date()),
        "source_name": str(best.get("source_name", "")),
        "is_active": bool(int(best.get("is_active", 0))),
    }


def _to_records_df(records: list[dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(records)
    if df.empty:
        return df
    df["effective_emission_tco2e"] = pd.to_numeric(df["effective_emission_tco2e"], errors="coerce").fillna(0.0)
    df["reporting_year"] = pd.to_numeric(df["reporting_year"], errors="coerce").astype("Int64")
    return df


def compute_yoy_emissions(
    records: list[dict[str, Any]],
    current_year: int,
    previous_year: int,
    scopes: list[str] | None = None,
) -> dict[str, Any]:
    """Compare total emissions by scope between `previous_year` and `current_year`."""
    target_scopes = scopes or ["Scope 1", "Scope 2"]
    df = _to_records_df(records)
    if not df.empty:
        df = df[df["scope"].isin(target_scopes)]

    breakdown = []
    prev_total = 0.0
    curr_total = 0.0

    for scope in target_scopes:
        if df.empty:
            prev_val = 0.0
            curr_val = 0.0
        else:
            prev_val = float(df.loc[(df["reporting_year"] == previous_year) & (df["scope"] == scope), "effective_emission_tco2e"].sum())
            curr_val = float(df.loc[(df["reporting_year"] == current_year) & (df["scope"] == scope), "effective_emission_tco2e"].sum())
        delta = curr_val - prev_val
        pct_change = round((delta / prev_val) * 100.0, 2) if prev_val > 0 else None
        breakdown.append(
            {
                "scope": scope,
                "previous_year_tco2e": round(prev_val, 4),
                "current_year_tco2e": round(curr_val, 4),
                "change_tco2e": round(delta, 4),
                "change_pct": pct_change,
            }
        )
        prev_total += prev_val
        curr_total += curr_val

    total_delta = curr_total - prev_total
    return {
        "previous_year": int(previous_year),
        "current_year": int(current_year),
        "previous_total_tco2e": round(prev_total, 4),
        "current_total_tco2e": round(curr_total, 4),
        "change_tco2e": round(total_delta, 4),
        "change_pct": round((total_delta / prev_total) * 100.0, 2) if prev_total > 0 else None,
        "by_scope": breakdown,
        "stacked_chart_data": [
            {
                "year": str(previous_year),
                **{item["scope"]: item["previous_year_tco2e"] for item in breakdown},
                "total": round(prev_total, 4),
            },
            {
                "year": str(current_year),
                **{item["scope"]: item["current_year_tco2e"] for item in breakdown},
                "total": round(curr_total, 4),
            },
        ],
    }


def compute_emission_intensity(
    records: list[dict[str, Any]],
    metrics: list[dict[str, Any]],
    year: int,
    metric_name: str = "Tons of Steel Produced",
    scopes: list[str] | None = None,
) -> dict[str, Any]:
    """Compute emission intensity (kgCO2e per metric unit and tCO2e per metric unit)."""
    target_scopes = scopes or ["Scope 1", "Scope 2"]
    r_df = _to_records_df(records)
    m_df = pd.DataFrame(metrics)

    if not r_df.empty:
        r_df = r_df[(r_df["reporting_year"] == int(year)) & (r_df["scope"].isin(target_scopes))]
    total_tco2e = float(r_df["effective_emission_tco2e"].sum()) if not r_df.empty else 0.0
    total_kgco2e = total_tco2e * 1000.0

    if not m_df.empty:
        m_df["metric_value"] = pd.to_numeric(m_df["metric_value"], errors="coerce").fillna(0.0)
        m_df["reporting_year"] = pd.to_numeric(m_df["reporting_year"], errors="coerce")
        m_df = m_df[
            (m_df["reporting_year"] == int(year))
            & (m_df["metric_name"].str.lower() == metric_name.strip().lower())
        ]

    total_metric = float(m_df["metric_value"].sum()) if not m_df.empty else 0.0
    metric_unit = str(m_df["unit"].iloc[0]) if not m_df.empty and "unit" in m_df.columns else "unit"

    kg_per_unit = round(total_kgco2e / total_metric, 4) if total_metric > 0 else None
    t_per_unit = round(total_tco2e / total_metric, 6) if total_metric > 0 else None

    quarterly = []
    if not r_df.empty and not m_df.empty and "reporting_quarter" in r_df.columns and "reporting_quarter" in m_df.columns:
        for q in ["Q1", "Q2", "Q3", "Q4"]:
            q_em = float(r_df.loc[r_df["reporting_quarter"] == q, "effective_emission_tco2e"].sum())
            q_val = float(m_df.loc[m_df["reporting_quarter"] == q, "metric_value"].sum())
            if q_val > 0 or q_em > 0:
                quarterly.append(
                    {
                        "quarter": q,
                        "emissions_tco2e": round(q_em, 4),
                        "metric_value": round(q_val, 4),
                        "kgco2e_per_unit": round((q_em * 1000.0) / q_val, 4) if q_val > 0 else None,
                    }
                )

    return {
        "year": int(year),
        "scopes": target_scopes,
        "metric_name": metric_name,
        "metric_unit": metric_unit,
        "total_metric_value": round(total_metric, 4),
        "total_emissions_tco2e": round(total_tco2e, 4),
        "total_emissions_kgco2e": round(total_kgco2e, 2),
        "kgco2e_per_unit": kg_per_unit,
        "tco2e_per_unit": t_per_unit,
        "quarterly": quarterly,
    }


def compute_emission_hotspots(
    records: list[dict[str, Any]],
    year: int,
    scope: str | None = None,
    top_n: int = 8,
) -> dict[str, Any]:
    """Break down total emissions and share (%) by source/activity name."""
    df = _to_records_df(records)
    if not df.empty:
        df = df[df["reporting_year"] == int(year)]
        if scope and scope.lower() != "all":
            df = df[df["scope"].str.lower() == scope.strip().lower()]

    if df.empty or float(df["effective_emission_tco2e"].sum()) == 0:
        return {"year": int(year), "scope": scope or "All", "total_tco2e": 0.0, "hotspots": []}

    grouped = (
        df.groupby("activity_name", as_index=False)["effective_emission_tco2e"]
        .sum()
        .sort_values("effective_emission_tco2e", ascending=False)
        .reset_index(drop=True)
    )
    total = float(grouped["effective_emission_tco2e"].sum())

    if len(grouped) > top_n:
        top_df = grouped.head(top_n).copy()
        other_sum = float(grouped.iloc[top_n:]["effective_emission_tco2e"].sum())
        if other_sum > 0:
            top_df = pd.concat(
                [top_df, pd.DataFrame([{"activity_name": "Other Sources", "effective_emission_tco2e": other_sum}])],
                ignore_index=True,
            )
    else:
        top_df = grouped.copy()

    hotspots = []
    for _, row in top_df.iterrows():
        val = float(row["effective_emission_tco2e"])
        hotspots.append(
            {
                "source": str(row["activity_name"]),
                "total_tco2e": round(val, 4),
                "share_pct": round((val / total) * 100.0, 2),
            }
        )

    return {
        "year": int(year),
        "scope": scope or "All",
        "total_tco2e": round(total, 4),
        "hotspots": hotspots,
    }


def compute_monthly_trend(
    records: list[dict[str, Any]],
    year: int,
    scopes: list[str] | None = None,
) -> dict[str, Any]:
    """Return a complete 12-month series (zero-filled for missing months)."""
    target_scopes = scopes or ["Scope 1", "Scope 2"]
    df = _to_records_df(records)
    months = [f"{int(year)}-{m:02d}" for m in range(1, 13)]

    if not df.empty:
        df["month_key"] = pd.to_datetime(df["activity_date"]).dt.strftime("%Y-%m")
        df = df[(df["reporting_year"] == int(year)) & (df["scope"].isin(target_scopes))]

    series = []
    for mk in months:
        entry: dict[str, Any] = {"month": mk, "total_tco2e": 0.0}
        for scope in target_scopes:
            val = 0.0
            if not df.empty:
                val = float(df.loc[(df["month_key"] == mk) & (df["scope"] == scope), "effective_emission_tco2e"].sum())
            entry[scope] = round(val, 4)
            entry["total_tco2e"] += val
        entry["total_tco2e"] = round(entry["total_tco2e"], 4)
        series.append(entry)

    return {"year": int(year), "scopes": target_scopes, "monthly": series}


def evaluate_historical_accuracy(
    records: list[dict[str, Any]],
    factors: list[dict[str, Any]],
) -> dict[str, Any]:
    """Audit historical accuracy by comparing the factor valid on `activity_date`
    against the mistake of blindly using the latest active factor."""
    if not records or not factors:
        return {"records_checked": 0, "mismatched_if_using_latest": 0, "total_avoided_error_tco2e": 0.0, "comparisons": []}

    f_df = pd.DataFrame(factors)
    f_df["valid_from_dt"] = pd.to_datetime(f_df["valid_from"]).dt.normalize()
    comparisons = []
    avoided_abs_error = 0.0
    diff_count = 0

    for rec in records:
        hist_factor = select_historical_factor(
            f_df, rec["scope"], rec["activity_name"], rec["activity_unit"], rec["activity_date"]
        )
        if not hist_factor:
            continue

        # Latest available factor regardless of date (simulates the naive bug)
        candidates = f_df[
            (f_df["scope"].str.lower() == rec["scope"].lower())
            & (f_df["activity_name"].str.lower() == rec["activity_name"].lower())
            & (f_df["activity_unit"].str.lower() == rec["activity_unit"].lower())
        ].sort_values(by=["valid_from_dt", "factor_version"], ascending=[False, False])
        if candidates.empty:
            continue
        latest_row = candidates.iloc[0]

        hist_calc = convert_and_calculate(
            rec["activity_quantity"], rec["activity_unit"], hist_factor["co2e_factor"], hist_factor["ef_unit"]
        )
        latest_calc = convert_and_calculate(
            rec["activity_quantity"], rec["activity_unit"], float(latest_row["co2e_factor"]), str(latest_row["ef_unit"])
        )

        hist_tco2 = hist_calc["calculated_emission_tco2e"]
        latest_tco2 = latest_calc["calculated_emission_tco2e"]
        applied_factor_matches = np.isclose(float(rec.get("factor_value_used", hist_factor["co2e_factor"])), hist_factor["co2e_factor"], rtol=1e-6)
        variance_if_latest = round(latest_tco2 - hist_tco2, 4)

        if abs(variance_if_latest) > 1e-6:
            diff_count += 1
            avoided_abs_error += abs(variance_if_latest)

        comparisons.append(
            {
                "record_id": rec.get("id"),
                "scope": rec["scope"],
                "activity_name": rec["activity_name"],
                "activity_date": str(rec["activity_date"])[:10],
                "activity_quantity": float(rec["activity_quantity"]),
                "activity_unit": rec["activity_unit"],
                "historical_factor_version": hist_factor["factor_version"],
                "historical_factor_value": hist_factor["co2e_factor"],
                "historical_factor_valid_to": hist_factor["valid_to"],
                "latest_factor_version": int(latest_row["factor_version"]),
                "latest_factor_value": float(latest_row["co2e_factor"]),
                "ef_unit": hist_factor["ef_unit"],
                "accurate_tco2e": hist_tco2,
                "naive_latest_tco2e": latest_tco2,
                "avoided_variance_tco2e": variance_if_latest,
                "stored_factor_matches_historical": bool(applied_factor_matches),
            }
        )

    return {
        "records_checked": len(comparisons),
        "records_where_latest_differs": diff_count,
        "total_avoided_abs_error_tco2e": round(avoided_abs_error, 4),
        "comparisons": comparisons,
    }


def _handle_cli() -> None:
    payload = json.loads(sys.stdin.read() or "{}")
    action = payload.get("action")

    if action == "calculate":
        result = convert_and_calculate(
            payload["quantity"], payload["activity_unit"], payload["factor_value"], payload["ef_unit"]
        )
    elif action == "yoy":
        result = compute_yoy_emissions(
            payload.get("records", []),
            int(payload["current_year"]),
            int(payload["previous_year"]),
            payload.get("scopes"),
        )
    elif action == "intensity":
        result = compute_emission_intensity(
            payload.get("records", []),
            payload.get("metrics", []),
            int(payload["year"]),
            payload.get("metric_name", "Tons of Steel Produced"),
            payload.get("scopes"),
        )
    elif action == "hotspots":
        result = compute_emission_hotspots(
            payload.get("records", []),
            int(payload["year"]),
            payload.get("scope"),
            int(payload.get("top_n", 8)),
        )
    elif action == "monthly":
        result = compute_monthly_trend(
            payload.get("records", []),
            int(payload["year"]),
            payload.get("scopes"),
        )
    elif action == "historical_accuracy":
        result = evaluate_historical_accuracy(payload.get("records", []), payload.get("factors", []))
    else:
        raise ValueError(f"Unknown action: {action}")

    print(json.dumps(result))


if __name__ == "__main__":
    try:
        _handle_cli()
    except Exception as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        sys.exit(1)
