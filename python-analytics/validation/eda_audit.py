"""Exploratory data analysis and quality audit for the raw GHG workbook.

Reads `data/raw/company_emissions_raw.xlsx` without modifying it, checks
formula reconciliation, unit compatibility, missingness, and domain
plausibility, then writes annotated processed CSVs, a quality issue log,
a JSON summary, and EDA figures.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import openpyxl
import pandas as pd
import seaborn as sns

ROOT_DIR = Path(__file__).resolve().parents[2]
RAW_WORKBOOK = ROOT_DIR / "data" / "raw" / "company_emissions_raw.xlsx"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
FIGURES_DIR = ROOT_DIR / "docs" / "screenshots"

# Working assumption aligned with Scope 3 (which explicitly reports 2024-01..2024-12)
ASSUMED_YEAR = 2024

UNIT_TO_EF_DENOM = {
    "tonnes": "t",
    "t": "t",
    "kl": "kl",
    "nm3": "nm3",
}

NON_COMBUSTION_MATERIALS = {
    "oxygen",
    "argon",
    "nitrogen",
    "iron scrap",
    "low carbon steel",
    "steel scrap",
    "sponge iron",
    "hot metal",
    "mill scale",
    "refractory waste",
}

GHG_PROTOCOL_DIRECTION = {
    "Purchased Goods and Services": "Upstream",
    "Capital Goods": "Upstream",
    "Fuel- and Energy-Related Activities": "Upstream",
    "Upstream Transportation and Distribution": "Upstream",
    "Waste Generated in Operations": "Upstream",
    "Business Travel": "Upstream",
    "Employee Commuting": "Upstream",
    "Upstream Leased Assets": "Upstream",
    "Downstream Transportation and Distribution": "Downstream",
    "Processing of Sold Products": "Downstream",
    "Use of Sold Products": "Downstream",
    "End-of-Life Treatment of Sold Products": "Downstream",
    "Downstream Leased Assets": "Downstream",
    "Downstream Investments": "Downstream",
    "Franchises": "Downstream",
    "Investments": "Downstream",
}


def load_raw_sheet(sheet_name: str) -> pd.DataFrame:
    """Read a sheet with openpyxl values (`data_only=True`) and keep source row numbers."""
    df = pd.read_excel(RAW_WORKBOOK, sheet_name=sheet_name, engine="openpyxl")
    df.columns = [str(col).strip() for col in df.columns]
    # Excel row 1 is the header; data starts on row 2
    df.insert(0, "source_row", np.arange(2, len(df) + 2))
    return df


def read_excel_formula_status(sheet_name: str, result_col_letter: str, max_row: int) -> dict[str, int]:
    """Verify whether the emission column uses live formulas or static values."""
    wb = openpyxl.load_workbook(RAW_WORKBOOK, data_only=False)
    ws = wb[sheet_name]
    formulas = 0
    static_values = 0
    for row in range(2, max_row + 1):
        val = ws[f"{result_col_letter}{row}"].value
        if isinstance(val, str) and val.startswith("="):
            formulas += 1
        else:
            static_values += 1
    wb.close()
    return {"formula_rows": formulas, "static_rows": static_values}


def parse_ef_denominator(ef_unit: str) -> str:
    """Extract denominator unit from labels like 'tCO2/t', 'tCO2/KL', 'tCO2/Nm3'."""
    if not isinstance(ef_unit, str) or "/" not in ef_unit:
        return "unknown"
    return ef_unit.split("/", 1)[1].strip()


def classify_scope1_unit_match(material_unit: str, ef_unit: str) -> str:
    m_unit = str(material_unit).strip().lower()
    denom = parse_ef_denominator(ef_unit).lower()
    if m_unit in UNIT_TO_EF_DENOM and UNIT_TO_EF_DENOM[m_unit] == denom:
        return "exact_match"
    if m_unit == "knm3" and denom == "nm3":
        return "scale_mismatch_1000x"
    return "unit_mismatch"


def audit_scope1() -> tuple[pd.DataFrame, list[dict], dict]:
    raw = load_raw_sheet("Scope 1")
    issues: list[dict] = []

    df = raw.rename(
        columns={
            "Section": "section",
            "Material": "material",
            "Unit of Material": "material_unit",
            "Year/Timeline": "quarter",
            "Q1 Quantity": "quantity",
            "Emission Factor": "emission_factor",
            "Unit of Emission Factor": "ef_unit",
            "GHG Emission (tCO2)": "reported_emission_tco2",
            "Carbon Content (%)": "carbon_content_pct",
            "Combustion Efficiency (%)": "combustion_efficiency_pct",
            "Data Source for Emission Factor": "ef_source",
            "Location (Plant)": "location_plant",
        }
    ).copy()

    # Keep numeric types strict so unexpected strings surface cleanly
    for col in ["quantity", "emission_factor", "reported_emission_tco2", "carbon_content_pct", "combustion_efficiency_pct"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["quarter"] = df["quarter"].astype(str).str.strip()
    df["data_source"] = "company_raw"
    df["reporting_year_assumed"] = ASSUMED_YEAR
    df["ef_denominator_unit"] = df["ef_unit"].apply(parse_ef_denominator)
    df["unit_match_status"] = [
        classify_scope1_unit_match(m, e) for m, e in zip(df["material_unit"], df["ef_unit"])
    ]
    df["recalculated_emission_tco2"] = df["quantity"] * df["emission_factor"]
    # Some cached workbook formula values may be blank depending on Excel save state
    df["formula_diff"] = df["reported_emission_tco2"] - df["recalculated_emission_tco2"]

    row_flags: list[str] = []
    for _, row in df.iterrows():
        flags = ["year_missing_assumed_2024"]
        if row["quarter"] == "Q2":
            flags.append("q2_stored_in_q1_quantity_column")
        if row["unit_match_status"] == "unit_mismatch":
            flags.append("unit_mismatch")
            issues.append(
                {
                    "sheet": "Scope 1",
                    "source_row": int(row["source_row"]),
                    "issue_type": "unit_mismatch",
                    "severity": "high",
                    "detail": f"{row['material']} ({row['quarter']}): material unit '{row['material_unit']}' vs EF unit '{row['ef_unit']}'",
                    "recommended_action": "Verify unit basis with plant engineer and assign matching IPCC factor.",
                }
            )
        elif row["unit_match_status"] == "scale_mismatch_1000x":
            flags.append("unit_scale_mismatch_1000x")
            issues.append(
                {
                    "sheet": "Scope 1",
                    "source_row": int(row["source_row"]),
                    "issue_type": "unit_scale_mismatch_1000x",
                    "severity": "high",
                    "detail": f"{row['material']} ({row['quarter']}): quantity in kNm3 but EF unit is '{row['ef_unit']}' without x1000 conversion.",
                    "recommended_action": "Confirm whether gas volume is kNm3 or Nm3 and whether EF is per Nm3 or per kNm3.",
                }
            )
        if str(row["material"]).strip().lower() in NON_COMBUSTION_MATERIALS:
            flags.append("domain_plausibility_non_fuel")
            issues.append(
                {
                    "sheet": "Scope 1",
                    "source_row": int(row["source_row"]),
                    "issue_type": "domain_plausibility_non_fuel",
                    "severity": "medium",
                    "detail": f"{row['material']} ({row['section']}, {row['quarter']}) has combustion-style EF ({row['emission_factor']} {row['ef_unit']}).",
                    "recommended_action": "Confirm whether material belongs in Scope 1 combustion or is synthetic/process material.",
                }
            )
        row_flags.append(";".join(flags))

    df["quality_flags"] = row_flags

    # Sheet-level issues
    issues.append(
        {
            "sheet": "Scope 1",
            "source_row": 1,
            "issue_type": "missing_reporting_year",
            "severity": "high",
            "detail": "Column 'Year/Timeline' only contains 'Q1' and 'Q2' with no calendar year.",
            "recommended_action": "Confirm year with data owner; assumed 2024 in processed copy to align with Scope 3.",
        }
    )
    issues.append(
        {
            "sheet": "Scope 1",
            "source_row": 1,
            "issue_type": "misleading_column_header",
            "severity": "low",
            "detail": "Column E is named 'Q1 Quantity' even for rows 65-124 where Year/Timeline is 'Q2'.",
            "recommended_action": "Rename to 'quantity' in normalized schema while preserving raw header documentation.",
        }
    )
    issues.append(
        {
            "sheet": "Scope 1",
            "source_row": 0,
            "issue_type": "missing_quarters",
            "severity": "medium",
            "detail": "Only Q1 and Q2 are present; Q3 and Q4 are missing from Scope 1.",
            "recommended_action": "Obtain Q3/Q4 data or clearly flag illustrative demo records when filling charts.",
        }
    )

    formula_info = read_excel_formula_status("Scope 1", "H", len(df) + 1)
    effective_total = float(df["recalculated_emission_tco2"].sum())
    reported_non_null = int(df["reported_emission_tco2"].notna().sum())
    max_abs_diff = float(df["formula_diff"].abs().max()) if reported_non_null else None

    summary = {
        "rows": int(len(df)),
        "columns": int(len(raw.columns) - 1),
        "quarters_present": sorted(df["quarter"].unique().tolist()),
        "sections": int(df["section"].nunique()),
        "materials": int(df["material"].nunique()),
        "missing_values": {k: int(v) for k, v in raw.drop(columns=["source_row"]).isna().sum().items() if v > 0},
        "duplicate_rows_excl_source_row": int(df.duplicated(subset=["section", "material", "quarter"]).sum()),
        "unit_match_counts": {k: int(v) for k, v in df["unit_match_status"].value_counts().items()},
        "non_combustion_material_rows": int(
            df["material"].str.strip().str.lower().isin(NON_COMBUSTION_MATERIALS).sum()
        ),
        "formula_audit": formula_info,
        "cached_values_present": reported_non_null,
        "max_abs_formula_diff": max_abs_diff,
        "raw_sum_recalculated_tco2": round(effective_total, 2),
        "exact_unit_match_sum_tco2": round(
            float(df.loc[df["unit_match_status"] == "exact_match", "recalculated_emission_tco2"].sum()), 2
        ),
        "by_quarter_tco2": {
            q: round(float(v), 2) for q, v in df.groupby("quarter")["recalculated_emission_tco2"].sum().items()
        },
        "top_5_sections_tco2": {
            s: round(float(v), 2)
            for s, v in df.groupby("section")["recalculated_emission_tco2"].sum().sort_values(ascending=False).head(5).items()
        },
        "top_5_materials_tco2": {
            m: round(float(v), 2)
            for m, v in df.groupby("material")["recalculated_emission_tco2"].sum().sort_values(ascending=False).head(5).items()
        },
    }
    return df, issues, summary


def audit_scope2() -> tuple[pd.DataFrame, list[dict], dict]:
    raw = load_raw_sheet("Scope 2")
    issues: list[dict] = []

    df = raw.rename(
        columns={
            "Section/Process": "section",
            "Energy Type": "energy_type",
            "Supplier/Source": "supplier_source",
            "Unit": "unit",
            "Energy Consumed": "energy_consumed",
            "Emission Factor (tCO₂/unit)": "emission_factor",
            "Scope 2 Emissions (tCO₂)": "reported_emission_tco2",
            "Renewable Share (%)": "renewable_share_raw",
            "Data Frequency": "data_frequency",
            "Notes": "notes",
            "Time-of-Use (ToU) Category": "tou_category",
            "Grid Emission Factor Source": "ef_source",
            "Load Factor (%)": "load_factor_pct",
            "Power Factor": "power_factor",
            "Location (Plant)": "location_plant",
            "Uncertainty (%)": "uncertainty_pct",
            "GHG Intensity (tCO2/MWh)": "reported_intensity_tco2_per_mwh",
            "Quarter": "quarter",
        }
    ).copy()

    # Fallback rename in case Excel encodes subscript differently
    for col in list(df.columns):
        if "Emission Factor" in col and col != "emission_factor":
            df = df.rename(columns={col: "emission_factor"})
        elif "Scope 2 Emissions" in col and col != "reported_emission_tco2":
            df = df.rename(columns={col: "reported_emission_tco2"})

    for col in ["energy_consumed", "emission_factor", "reported_emission_tco2", "load_factor_pct", "power_factor", "uncertainty_pct", "reported_intensity_tco2_per_mwh"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["renewable_share_pct"] = (
        df["renewable_share_raw"]
        .astype(str)
        .str.replace("%", "", regex=False)
        .pipe(pd.to_numeric, errors="coerce")
    )
    # Excel percentage-formatted cells read as 0.0..1.0 decimals; convert to 0..100 for clarity
    if df["renewable_share_pct"].dropna().max() <= 1.0:
        df["renewable_share_pct"] = (df["renewable_share_pct"] * 100).round(2)

    df["quarter"] = df["quarter"].astype(str).str.strip()
    df["data_source"] = "company_raw"
    df["reporting_year_assumed"] = ASSUMED_YEAR
    df["recalculated_raw_formula_tco2"] = df["energy_consumed"] * df["emission_factor"]
    df["formula_diff"] = df["reported_emission_tco2"] - df["recalculated_raw_formula_tco2"]

    # Estimate unit-corrected emissions: for kWh rows where intensity ~= EF*1000,
    # EF is actually kgCO2/kWh (same numeric value as tCO2/MWh), so divide by 1000.
    is_kwh = df["unit"].str.strip().str.lower() == "kwh"
    looks_like_kg_per_kwh = is_kwh & np.isclose(df["reported_intensity_tco2_per_mwh"], df["emission_factor"] * 1000, rtol=1e-2)
    df["unit_match_status"] = np.where(looks_like_kg_per_kwh, "ef_unit_label_1000x_error", "unit_ok_or_verify")
    df["adjusted_emission_tco2"] = np.where(
        looks_like_kg_per_kwh,
        df["recalculated_raw_formula_tco2"] / 1000.0,
        df["recalculated_raw_formula_tco2"],
    )

    row_flags: list[str] = []
    for _, row in df.iterrows():
        flags = ["year_missing_assumed_2024"]
        if row["unit_match_status"] == "ef_unit_label_1000x_error":
            flags.append("ef_likely_kgco2_per_kwh_not_tco2")
            issues.append(
                {
                    "sheet": "Scope 2",
                    "source_row": int(row["source_row"]),
                    "issue_type": "unit_scale_mismatch_1000x",
                    "severity": "critical",
                    "detail": (
                        f"{row['section']} ({row['quarter']}): {row['energy_consumed']:.0f} kWh * EF {row['emission_factor']} "
                        f"labeled tCO2/unit gives {row['recalculated_raw_formula_tco2']:.0f} tCO2, but col Q intensity is "
                        f"{row['reported_intensity_tco2_per_mwh']:.0f} (= EF*1000). True unit is likely kgCO2/kWh."
                    ),
                    "recommended_action": "Confirm EF unit with CEA India 2023 reference (~0.71-0.82 kgCO2/kWh = tCO2/MWh).",
                }
            )
        if str(row["supplier_source"]).strip().lower() == "solar" and row["emission_factor"] > 0:
            flags.append("solar_positive_ef_anomaly")
            issues.append(
                {
                    "sheet": "Scope 2",
                    "source_row": int(row["source_row"]),
                    "issue_type": "domain_plausibility_solar_ef",
                    "severity": "high",
                    "detail": (
                        f"{row['section']} ({row['quarter']}): Supplier listed as 'Solar' yet EF={row['emission_factor']} "
                        f"and Renewable Share={row['renewable_share_pct']}%."
                    ),
                    "recommended_action": "Verify whether this power is grid-purchased or genuine solar PPA/captive solar.",
                }
            )
        if pd.isna(row["notes"]):
            flags.append("missing_notes")
        row_flags.append(";".join(flags))

    df["quality_flags"] = row_flags

    issues.append(
        {
            "sheet": "Scope 2",
            "source_row": 0,
            "issue_type": "missing_quarters",
            "severity": "medium",
            "detail": "Only Q1, Q2, and Q3 are present; Q4 is missing from Scope 2.",
            "recommended_action": "Obtain Q4 utility bills or flag illustrative demo records separately.",
        }
    )
    issues.append(
        {
            "sheet": "Scope 2",
            "source_row": 1,
            "issue_type": "missing_reporting_year",
            "severity": "high",
            "detail": "Quarter column has 'Q1'..'Q3' with no calendar year.",
            "recommended_action": "Confirm year with data owner; assumed 2024 in processed copy to align with Scope 3.",
        }
    )

    formula_info = read_excel_formula_status("Scope 2", "G", len(df) + 1)
    reported_non_null = int(df["reported_emission_tco2"].notna().sum())

    summary = {
        "rows": int(len(df)),
        "columns": int(len(raw.columns) - 1),
        "quarters_present": sorted(df["quarter"].unique().tolist()),
        "sections": int(df["section"].nunique()),
        "missing_values": {k: int(v) for k, v in raw.drop(columns=["source_row"]).isna().sum().items() if v > 0},
        "duplicate_rows_excl_source_row": int(df.duplicated(subset=["section", "energy_type", "supplier_source", "quarter"]).sum()),
        "unit_match_counts": {k: int(v) for k, v in df["unit_match_status"].value_counts().items()},
        "formula_audit": formula_info,
        "cached_values_present": reported_non_null,
        "raw_sum_recalculated_tco2": round(float(df["recalculated_raw_formula_tco2"].sum()), 2),
        "unit_adjusted_sum_tco2": round(float(df["adjusted_emission_tco2"].sum()), 2),
        "by_quarter_raw_tco2": {
            q: round(float(v), 2) for q, v in df.groupby("quarter")["recalculated_raw_formula_tco2"].sum().items()
        },
        "by_quarter_adjusted_tco2": {
            q: round(float(v), 2) for q, v in df.groupby("quarter")["adjusted_emission_tco2"].sum().items()
        },
        "solar_row_share_of_raw_pct": round(
            float(
                df.loc[df["supplier_source"].str.strip().str.lower() == "solar", "recalculated_raw_formula_tco2"].sum()
                / df["recalculated_raw_formula_tco2"].sum()
                * 100
            ),
            2,
        ),
    }
    return df, issues, summary


def audit_scope3() -> tuple[pd.DataFrame, list[dict], dict]:
    raw = load_raw_sheet("Scope 3")
    issues: list[dict] = []

    df = raw.rename(
        columns={
            "Month": "month",
            "Scope 3 Category": "category",
            "Activity Description": "activity_description",
            "Unit of Activity": "activity_unit",
            "Quantity": "quantity",
            "Emission Factor (tCO2/unit)": "emission_factor",
            "Scope 3 Emissions (tCO2)": "reported_emission_tco2",
            "Scope Type": "scope_type",
            "Transportation Mode": "transport_mode",
            "Vendor Involved": "vendor",
            "Lifecycle Stage": "lifecycle_stage",
            "Emission Factor Source": "ef_source",
            "Measurement Method": "measurement_method",
            "Uncertainty (%)": "uncertainty_pct",
            "Quarter": "quarter",
        }
    ).copy()

    for col in ["quantity", "emission_factor", "reported_emission_tco2", "uncertainty_pct"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df["month"] = df["month"].astype(str).str.strip()
    df["quarter"] = df["quarter"].astype(str).str.strip()
    df["scope_type"] = df["scope_type"].astype(str).str.strip()
    df["data_source"] = "company_raw"
    df["recalculated_emission_tco2"] = df["quantity"] * df["emission_factor"]
    df["formula_diff"] = df["reported_emission_tco2"] - df["recalculated_emission_tco2"]
    df["ghg_protocol_expected_direction"] = df["category"].map(GHG_PROTOCOL_DIRECTION).fillna("Verify")
    df["direction_match_status"] = np.where(
        df["scope_type"] == df["ghg_protocol_expected_direction"],
        "matches_ghg_protocol",
        "direction_mismatch",
    )

    row_flags: list[str] = []
    for _, row in df.iterrows():
        flags = []
        if row["direction_match_status"] == "direction_mismatch":
            flags.append("upstream_downstream_label_mismatch")
        if row["emission_factor"] < 0.005:
            flags.append("ef_display_rounds_to_0_00")
        if pd.isna(row["vendor"]):
            flags.append("vendor_missing")
        row_flags.append(";".join(flags) if flags else "clean")

    df["quality_flags"] = row_flags

    mismatch_cats = (
        df.loc[df["direction_match_status"] == "direction_mismatch"]
        .groupby(["category", "scope_type", "ghg_protocol_expected_direction"])
        .size()
        .reset_index(name="row_count")
    )
    for _, mrow in mismatch_cats.iterrows():
        issues.append(
            {
                "sheet": "Scope 3",
                "source_row": 0,
                "issue_type": "upstream_downstream_label_mismatch",
                "severity": "medium",
                "detail": (
                    f"'{mrow['category']}' ({int(mrow['row_count'])} rows) labeled '{mrow['scope_type']}' "
                    f"but GHG Protocol classifies it as '{mrow['ghg_protocol_expected_direction']}'."
                ),
                "recommended_action": "Map categories using GHG Protocol Scope 3 standard definitions in reporting layer.",
            }
        )

    small_ef_count = int((df["emission_factor"] < 0.005).sum())
    issues.append(
        {
            "sheet": "Scope 3",
            "source_row": 0,
            "issue_type": "display_precision_truncation",
            "severity": "low",
            "detail": f"{small_ef_count} rows have emission factors < 0.005 formatted as '0.00' in Excel (underlying float values are preserved).",
            "recommended_action": "Store emission factors with DECIMAL(14, 8) in MySQL so precision is never lost.",
        }
    )

    formula_info = read_excel_formula_status("Scope 3", "G", len(df) + 1)
    reported_non_null = int(df["reported_emission_tco2"].notna().sum())

    summary = {
        "rows": int(len(df)),
        "columns": int(len(raw.columns) - 1),
        "months_present": sorted(df["month"].unique().tolist()),
        "categories": int(df["category"].nunique()),
        "missing_values": {k: int(v) for k, v in raw.drop(columns=["source_row"]).isna().sum().items() if v > 0},
        "direction_match_counts": {k: int(v) for k, v in df["direction_match_status"].value_counts().items()},
        "small_ef_display_rounded_rows": small_ef_count,
        "formula_audit": formula_info,
        "cached_values_present": reported_non_null,
        "raw_sum_recalculated_tco2": round(float(df["recalculated_emission_tco2"].sum()), 2),
        "monthly_totals_tco2": {
            m: round(float(v), 2) for m, v in df.groupby("month")["recalculated_emission_tco2"].sum().items()
        },
        "top_5_categories_tco2": {
            c: round(float(v), 2)
            for c, v in df.groupby("category")["recalculated_emission_tco2"].sum().sort_values(ascending=False).head(5).items()
        },
    }
    return df, issues, summary


def generate_eda_charts(s1: pd.DataFrame, s2: pd.DataFrame, s3: pd.DataFrame) -> list[str]:
    """Generate clean, readable EDA figures for docs/screenshots/."""
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid", context="notebook")
    saved: list[str] = []

    # 1. Scope 1 emissions by plant section (raw formula sum, in million tCO2)
    fig, ax = plt.subplots(figsize=(9, 4.8))
    sec = (
        s1.groupby("section")["recalculated_emission_tco2"]
        .sum()
        .sort_values(ascending=True)
        / 1e6
    )
    sec.plot(kind="barh", color="#2B5B84", ax=ax)
    ax.set_title("Scope 1 Raw Workbook Emissions by Plant Section (Q1-Q2, Unadjusted Units)")
    ax.set_xlabel("Emissions (Million tCO2 — raw formula E × F)")
    ax.set_ylabel("Section")
    for idx, val in enumerate(sec.values):
        ax.text(val + sec.max() * 0.01, idx, f"{val:.1f}M", va="center", fontsize=8.5)
    plt.tight_layout()
    p1 = FIGURES_DIR / "eda_scope1_by_section.png"
    fig.savefig(p1, dpi=140)
    plt.close(fig)
    saved.append(p1.name)

    # 2. Scope 1 unit compatibility audit
    fig, ax = plt.subplots(figsize=(7.5, 4.2))
    unit_counts = s1["unit_match_status"].value_counts()
    labels_map = {
        "exact_match": "Exact Unit Match",
        "scale_mismatch_1000x": "kNm3 vs Nm3 (1000x)",
        "unit_mismatch": "Incompatible Units",
    }
    color_map = {
        "exact_match": "#2E8B57",
        "scale_mismatch_1000x": "#E69F00",
        "unit_mismatch": "#C0392B",
    }
    colors = [color_map.get(k, "#7F8C8D") for k in unit_counts.index]
    ax.bar([labels_map.get(k, k) for k in unit_counts.index], unit_counts.values, color=colors)
    ax.set_title("Scope 1 Unit Compatibility Audit (123 Raw Rows)")
    ax.set_ylabel("Number of Records")
    for i, val in enumerate(unit_counts.values):
        ax.text(i, val + 1.5, f"{val} ({val / len(s1) * 100:.1f}%)", ha="center", fontsize=9.5, fontweight="bold")
    ax.set_ylim(0, unit_counts.max() * 1.18)
    plt.tight_layout()
    p2 = FIGURES_DIR / "eda_scope1_unit_audit.png"
    fig.savefig(p2, dpi=140)
    plt.close(fig)
    saved.append(p2.name)

    # 3. Scope 2 raw vs unit-adjusted quarterly comparison
    fig, ax = plt.subplots(figsize=(8, 4.4))
    q_raw = s2.groupby("quarter")["recalculated_raw_formula_tco2"].sum() / 1e3
    q_adj = s2.groupby("quarter")["adjusted_emission_tco2"].sum() / 1e3
    x = np.arange(len(q_raw))
    width = 0.36
    b1 = ax.bar(x - width / 2, q_raw.values, width, label="Raw Excel Sum (kWh × EF as tCO2)", color="#C0392B")
    b2 = ax.bar(x + width / 2, q_adj.values, width, label="Unit-Adjusted (EF as kgCO2/kWh)", color="#2E8B57")
    ax.set_xticks(x)
    ax.set_xticklabels(q_raw.index)
    ax.set_yscale("log")
    ax.set_title("Scope 2 Quarterly Emissions: Raw vs Unit-Adjusted (Log Scale)")
    ax.set_ylabel("Thousand tCO2 (log scale)")
    ax.set_ylim(5, q_raw.max() * 2.2)
    ax.legend(frameon=True)
    for bar in b1:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, h * 1.15, f"{h:,.0f}k", ha="center", fontsize=8)
    for bar in b2:
        h = bar.get_height()
        ax.text(bar.get_x() + bar.get_width() / 2, h * 1.15, f"{h:.2f}k", ha="center", fontsize=8)
    plt.tight_layout()
    p3 = FIGURES_DIR / "eda_scope2_quarterly_comparison.png"
    fig.savefig(p3, dpi=140)
    plt.close(fig)
    saved.append(p3.name)

    # 4. Scope 3 monthly trend (2024)
    fig, ax = plt.subplots(figsize=(9.5, 4.3))
    monthly = s3.groupby("month")["recalculated_emission_tco2"].sum().sort_index() / 1e3
    ax.plot(monthly.index, monthly.values, marker="o", linewidth=2.2, color="#1F6F78")
    ax.fill_between(monthly.index, monthly.values, alpha=0.12, color="#1F6F78")
    ax.set_title("Scope 3 Monthly Emissions Trend (2024 Raw Workbook)")
    ax.set_ylabel("Emissions (Thousand tCO2)")
    ax.set_xlabel("Month")
    plt.xticks(rotation=35, ha="right")
    plt.tight_layout()
    p4 = FIGURES_DIR / "eda_scope3_monthly_trend.png"
    fig.savefig(p4, dpi=140)
    plt.close(fig)
    saved.append(p4.name)

    # 5. Scope 3 top categories
    fig, ax = plt.subplots(figsize=(9, 4.6))
    cat = (
        s3.groupby("category")["recalculated_emission_tco2"]
        .sum()
        .sort_values(ascending=True)
        / 1e6
    )
    cat.plot(kind="barh", color="#3A6B7C", ax=ax)
    ax.set_title("Scope 3 Emissions by Category (Full Year 2024)")
    ax.set_xlabel("Emissions (Million tCO2)")
    ax.set_ylabel("Category")
    for idx, val in enumerate(cat.values):
        ax.text(val + cat.max() * 0.01, idx, f"{val:.2f}M", va="center", fontsize=8)
    plt.tight_layout()
    p5 = FIGURES_DIR / "eda_scope3_top_categories.png"
    fig.savefig(p5, dpi=140)
    plt.close(fig)
    saved.append(p5.name)

    return saved


def run_audit() -> dict:
    if not RAW_WORKBOOK.exists():
        raise FileNotFoundError(f"Raw workbook not found at {RAW_WORKBOOK}")

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    s1_df, s1_issues, s1_summary = audit_scope1()
    s2_df, s2_issues, s2_summary = audit_scope2()
    s3_df, s3_issues, s3_summary = audit_scope3()

    all_issues = s1_issues + s2_issues + s3_issues
    issues_df = pd.DataFrame(all_issues)

    s1_df.to_csv(PROCESSED_DIR / "scope1_cleaned.csv", index=False)
    s2_df.to_csv(PROCESSED_DIR / "scope2_cleaned.csv", index=False)
    s3_df.to_csv(PROCESSED_DIR / "scope3_cleaned.csv", index=False)
    issues_df.to_csv(PROCESSED_DIR / "data_quality_issues.csv", index=False)

    charts = generate_eda_charts(s1_df, s2_df, s3_df)

    summary = {
        "raw_workbook": str(RAW_WORKBOOK.relative_to(ROOT_DIR)).replace("\\", "/"),
        "assumed_year_for_scope1_and_2": ASSUMED_YEAR,
        "scope1": s1_summary,
        "scope2": s2_summary,
        "scope3": s3_summary,
        "quality_issue_counts": {
            "total": int(len(issues_df)),
            "by_severity": {k: int(v) for k, v in issues_df["severity"].value_counts().items()},
            "by_sheet": {k: int(v) for k, v in issues_df["sheet"].value_counts().items()},
        },
        "generated_charts": charts,
    }

    with open(PROCESSED_DIR / "eda_summary.json", "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2)

    return summary


if __name__ == "__main__":
    result = run_audit()
    print(json.dumps(result, indent=2))
