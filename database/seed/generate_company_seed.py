"""Generate deterministic SQL seed files from Phase 1 processed CSV outputs.

Outputs:
  - database/seed/03_company_records.sql  (strictly `data_source = 'company_raw'` + audit issues)
  - database/seed/04_demo_records.sql     (strictly `data_source = 'demo_illustrative'` for missing periods,
                                           historical-factor accuracy showcase, and sample override audit log)
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
PROCESSED = ROOT / "data" / "processed"
SEED_DIR = ROOT / "database" / "seed"

QUARTER_END_DATES = {
    "Q1": "2024-03-31",
    "Q2": "2024-06-30",
    "Q3": "2024-09-30",
    "Q4": "2024-12-31",
}


def sql_str(value) -> str:
    if pd.isna(value):
        return "NULL"
    text = str(value).replace("\\", "\\\\").replace("'", "''")
    return f"'{text}'"


def sql_num(value, decimals: int = 6) -> str:
    if pd.isna(value):
        return "NULL"
    return f"{float(value):.{decimals}f}"


def generate_company_sql() -> tuple[int, int]:
    s1 = pd.read_csv(PROCESSED / "scope1_cleaned.csv")
    s2 = pd.read_csv(PROCESSED / "scope2_cleaned.csv")
    s3 = pd.read_csv(PROCESSED / "scope3_cleaned.csv")
    issues = pd.read_csv(PROCESSED / "data_quality_issues.csv")

    lines = [
        "-- Seed 03: Original Company Workbook Records (NEVER silently altered)",
        "-- Generated reproducibly by database/seed/generate_company_seed.py",
        "-- All emission rows here carry data_source = 'company_raw' and keep source_sheet/source_row.",
        "",
        "USE carbontrack;",
        "",
        "SET @csp_id = (SELECT id FROM facilities WHERE code = 'CSP-01' LIMIT 1);",
        "",
        "INSERT INTO emission_records (",
        "  facility_id, emission_factor_id, scope, section_or_category, activity_name,",
        "  activity_date, reporting_year, reporting_quarter, activity_quantity, activity_unit,",
        "  factor_value_used, factor_unit_used, calculated_emission_kgco2e, calculated_emission_tco2e,",
        "  scope_direction, supplier_or_vendor, transport_mode, renewable_share_pct,",
        "  carbon_content_pct, combustion_efficiency_pct, uncertainty_pct,",
        "  data_source, source_sheet, source_row, unit_match_status, year_assumed, quality_flags, notes, created_by",
        ") VALUES",
    ]

    values: list[str] = []

    # Scope 1 (123 rows) — preserves exact raw values and quality flags
    for _, r in s1.iterrows():
        q = str(r["quarter"]).strip()
        act_date = QUARTER_END_DATES[q]
        tco2 = float(r["recalculated_emission_tco2"])
        kgco2 = tco2 * 1000.0
        values.append(
            f"  (@csp_id, NULL, 'Scope 1', {sql_str(r['section'])}, {sql_str(r['material'])}, "
            f"'{act_date}', 2024, '{q}', {sql_num(r['quantity'], 4)}, {sql_str(r['material_unit'])}, "
            f"{sql_num(r['emission_factor'], 8)}, {sql_str(r['ef_unit'])}, {sql_num(kgco2, 4)}, {sql_num(tco2, 6)}, "
            f"'Direct', NULL, NULL, NULL, "
            f"{sql_num(r['carbon_content_pct'], 2)}, {sql_num(r['combustion_efficiency_pct'], 2)}, NULL, "
            f"'company_raw', 'Scope 1', {int(r['source_row'])}, {sql_str(r['unit_match_status'])}, 1, "
            f"{sql_str(r['quality_flags'])}, {sql_str('Source: ' + str(r['ef_source']))}, 'company_import')"
        )

    # Scope 2 (18 rows) — stores raw reported workbook value in notes while keeping recalculated raw value visible
    for _, r in s2.iterrows():
        q = str(r["quarter"]).strip()
        act_date = QUARTER_END_DATES[q]
        tco2 = float(r["recalculated_raw_formula_tco2"])
        kgco2 = tco2 * 1000.0
        note_text = (
            f"Workbook notes: {'' if pd.isna(r['notes']) else r['notes']} | "
            f"Unit-adjusted estimate (EF as kgCO2e/kWh): {float(r['adjusted_emission_tco2']):.4f} tCO2e"
        )
        values.append(
            f"  (@csp_id, NULL, 'Scope 2', {sql_str(r['section'])}, {sql_str(r['energy_type'])}, "
            f"'{act_date}', 2024, '{q}', {sql_num(r['energy_consumed'], 4)}, {sql_str(r['unit'])}, "
            f"{sql_num(r['emission_factor'], 8)}, 'tCO2/unit', {sql_num(kgco2, 4)}, {sql_num(tco2, 6)}, "
            f"'Indirect', {sql_str(r['supplier_source'])}, NULL, {sql_num(r['renewable_share_pct'], 2)}, "
            f"NULL, NULL, {sql_num(r['uncertainty_pct'], 2)}, "
            f"'company_raw', 'Scope 2', {int(r['source_row'])}, {sql_str(r['unit_match_status'])}, 1, "
            f"{sql_str(r['quality_flags'])}, {sql_str(note_text)}, 'company_import')"
        )

    # Scope 3 (120 rows) — explicit 2024-MM dates
    for _, r in s3.iterrows():
        month_str = str(r["month"]).strip()
        act_date = f"{month_str}-15"
        year = int(month_str.split("-")[0])
        q_raw = str(r["quarter"]).strip()
        q = q_raw[-2:] if len(q_raw) >= 2 else "Q1"
        tco2 = float(r["recalculated_emission_tco2"])
        kgco2 = tco2 * 1000.0
        direction = str(r["scope_type"]).strip()
        if direction not in ("Upstream", "Downstream"):
            direction = "Upstream"
        note_text = (
            f"Activity: {r['activity_description']} | "
            f"GHG Protocol expected: {r['ghg_protocol_expected_direction']}"
        )
        values.append(
            f"  (@csp_id, NULL, 'Scope 3', {sql_str(r['category'])}, {sql_str(r['activity_description'])}, "
            f"'{act_date}', {year}, '{q}', {sql_num(r['quantity'], 4)}, {sql_str(r['activity_unit'])}, "
            f"{sql_num(r['emission_factor'], 8)}, 'tCO2/unit', {sql_num(kgco2, 4)}, {sql_num(tco2, 6)}, "
            f"'{direction}', {sql_str(r['vendor'])}, {sql_str(r['transport_mode'])}, NULL, "
            f"NULL, NULL, {sql_num(r['uncertainty_pct'], 2)}, "
            f"'company_raw', 'Scope 3', {int(r['source_row'])}, 'exact_match', 0, "
            f"{sql_str(r['quality_flags'])}, {sql_str(note_text)}, 'company_import')"
        )

    lines.append(",\n".join(values) + ";")
    lines.append("")
    lines.append("-- Persist Phase 1 data quality audit findings")
    lines.append("INSERT INTO data_quality_issues (sheet_name, source_row, issue_type, severity, detail, recommended_action) VALUES")

    issue_vals = []
    for _, ir in issues.iterrows():
        issue_vals.append(
            f"  ({sql_str(ir['sheet'])}, {int(ir['source_row'])}, {sql_str(ir['issue_type'])}, "
            f"{sql_str(ir['severity'])}, {sql_str(ir['detail'])}, {sql_str(ir['recommended_action'])})"
        )
    lines.append(",\n".join(issue_vals) + ";")

    SEED_DIR.mkdir(parents=True, exist_ok=True)
    (SEED_DIR / "03_company_records.sql").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(values), len(issue_vals)


def generate_demo_sql() -> int:
    """Create clearly tagged illustrative records for missing 2023 YoY, 2024 monthly trends,
    historical factor accuracy demonstration, and a sample manual override audit log."""
    demo_rows = [
        # --- 2023 Scope 1 Monthly Diesel & Natural Gas (uses EXPIRED v1 historical factors!) ---
        ("Scope 1", "Pellet Plant", "Diesel", "2023-01-15", 2023, "Q1", 420.0, "KL", 2.68, "tCO2e/KL", "2022-01-01", "Direct", "Expired v1 factor (2.68 tCO2e/KL) valid in 2023."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2023-02-15", 2023, "Q1", 1250.0, "kNm3", 1.98, "tCO2e/kNm3", "2022-01-01", "Direct", "Expired v1 factor (1.98 tCO2e/kNm3) valid in 2023."),
        ("Scope 1", "DRI", "Anthracite Coal", "2023-03-15", 2023, "Q1", 980.0, "tonnes", 2.86, "tCO2e/t", "2022-01-01", "Direct", "Illustrative 2023 baseline using expired v1 factor."),
        ("Scope 1", "Pellet Plant", "Diesel", "2023-04-15", 2023, "Q2", 410.0, "KL", 2.68, "tCO2e/KL", "2022-01-01", "Direct", "Illustrative 2023 Q2 baseline."),
        ("Scope 1", "SMS", "Bituminous Coal", "2023-05-15", 2023, "Q2", 1100.0, "tonnes", 2.42, "tCO2e/t", "2022-01-01", "Direct", "Illustrative 2023 Q2 baseline."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2023-06-15", 2023, "Q2", 1180.0, "kNm3", 1.98, "tCO2e/kNm3", "2022-01-01", "Direct", "Illustrative 2023 Q2 baseline."),
        ("Scope 1", "DRI", "LPG", "2023-07-15", 2023, "Q3", 310.0, "tonnes", 2.98, "tCO2e/t", "2022-01-01", "Direct", "Illustrative 2023 Q3 baseline."),
        ("Scope 1", "Rolling Mill", "Fuel Oil", "2023-08-15", 2023, "Q3", 280.0, "KL", 2.96, "tCO2e/KL", "2022-01-01", "Direct", "Illustrative 2023 Q3 baseline."),
        ("Scope 1", "Pellet Plant", "Diesel", "2023-09-15", 2023, "Q3", 450.0, "KL", 2.68, "tCO2e/KL", "2022-01-01", "Direct", "Illustrative 2023 Q3 baseline."),
        ("Scope 1", "DRI", "Anthracite Coal", "2023-10-15", 2023, "Q4", 1040.0, "tonnes", 2.86, "tCO2e/t", "2022-01-01", "Direct", "Illustrative 2023 Q4 baseline."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2023-11-15", 2023, "Q4", 1290.0, "kNm3", 1.98, "tCO2e/kNm3", "2022-01-01", "Direct", "Illustrative 2023 Q4 baseline."),
        ("Scope 1", "Pellet Plant", "Diesel", "2023-12-15", 2023, "Q4", 460.0, "KL", 2.68, "tCO2e/KL", "2022-01-01", "Direct", "Illustrative 2023 Q4 baseline."),

        # --- 2023 Scope 2 Monthly Grid Electricity (EXPIRED v2 factor = 0.79 kgCO2e/kWh!) ---
        ("Scope 2", "EAF", "Grid Electricity", "2023-01-15", 2023, "Q1", 1200000.0, "kWh", 0.79, "kgCO2e/kWh", "2023-01-01", "Indirect", "Expired 2023 factor (0.79 kgCO2e/kWh)."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2023-04-15", 2023, "Q2", 1280000.0, "kWh", 0.79, "kgCO2e/kWh", "2023-01-01", "Indirect", "Expired 2023 factor (0.79 kgCO2e/kWh)."),
        ("Scope 2", "EAF", "Grid Electricity", "2023-07-15", 2023, "Q3", 1250000.0, "kWh", 0.79, "kgCO2e/kWh", "2023-01-01", "Indirect", "Expired 2023 factor (0.79 kgCO2e/kWh)."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2023-10-15", 2023, "Q4", 1310000.0, "kWh", 0.79, "kgCO2e/kWh", "2023-01-01", "Indirect", "Expired 2023 factor (0.79 kgCO2e/kWh)."),

        # --- 2024 Clean Monthly Scope 1 (ALL 12 months, using ACTIVE v2 factors!) ---
        ("Scope 1", "Pellet Plant", "Diesel", "2024-01-15", 2024, "Q1", 390.0, "KL", 2.695, "tCO2e/KL", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series (active v2 factor)."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2024-02-15", 2024, "Q1", 1180.0, "kNm3", 2.02, "tCO2e/kNm3", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series."),
        ("Scope 1", "DRI", "Anthracite Coal", "2024-03-15", 2024, "Q1", 920.0, "tonnes", 2.89, "tCO2e/t", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series."),
        ("Scope 1", "Pellet Plant", "Diesel", "2024-04-15", 2024, "Q2", 370.0, "KL", 2.695, "tCO2e/KL", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series."),
        ("Scope 1", "SMS", "Bituminous Coal", "2024-05-15", 2024, "Q2", 1040.0, "tonnes", 2.46, "tCO2e/t", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2024-06-15", 2024, "Q2", 1120.0, "kNm3", 2.02, "tCO2e/kNm3", "2024-01-01", "Direct", "Illustrative clean 2024 monthly series."),
        ("Scope 1", "DRI", "LPG", "2024-07-15", 2024, "Q3", 295.0, "tonnes", 3.00, "tCO2e/t", "2024-01-01", "Direct", "Illustrative Q3 fill (missing from workbook)."),
        ("Scope 1", "Rolling Mill", "Fuel Oil", "2024-08-15", 2024, "Q3", 260.0, "KL", 3.01, "tCO2e/KL", "2024-01-01", "Direct", "Illustrative Q3 fill (missing from workbook)."),
        ("Scope 1", "Pellet Plant", "Diesel", "2024-09-15", 2024, "Q3", 405.0, "KL", 2.695, "tCO2e/KL", "2024-01-01", "Direct", "Illustrative Q3 fill (missing from workbook)."),
        ("Scope 1", "DRI", "Anthracite Coal", "2024-10-15", 2024, "Q4", 990.0, "tonnes", 2.89, "tCO2e/t", "2024-01-01", "Direct", "Illustrative Q4 fill (missing from workbook)."),
        ("Scope 1", "Pellet Plant", "Natural Gas", "2024-11-15", 2024, "Q4", 1210.0, "kNm3", 2.02, "tCO2e/kNm3", "2024-01-01", "Direct", "Illustrative Q4 fill (missing from workbook)."),
        ("Scope 1", "Pellet Plant", "Diesel", "2024-12-15", 2024, "Q4", 415.0, "KL", 2.695, "tCO2e/KL", "2024-01-01", "Direct", "Illustrative Q4 fill (missing from workbook)."),

        # --- 2024 Clean Monthly Scope 2 (active v3 factor = 0.716 kgCO2e/kWh) ---
        ("Scope 2", "EAF", "Grid Electricity", "2024-01-15", 2024, "Q1", 1180000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series (active v3 factor)."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-02-15", 2024, "Q1", 1090000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "EAF", "Grid Electricity", "2024-03-15", 2024, "Q1", 1210000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-04-15", 2024, "Q2", 1150000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "EAF", "Grid Electricity", "2024-05-15", 2024, "Q2", 1190000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-06-15", 2024, "Q2", 1140000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "EAF", "Grid Electricity", "2024-07-15", 2024, "Q3", 1160000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-08-15", 2024, "Q3", 1120000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "EAF", "Grid Electricity", "2024-09-15", 2024, "Q3", 1175000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative clean 2024 monthly series."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-10-15", 2024, "Q4", 1200000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative Q4 fill (missing from workbook)."),
        ("Scope 2", "EAF", "Grid Electricity", "2024-11-15", 2024, "Q4", 1185000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative Q4 fill (missing from workbook)."),
        ("Scope 2", "Rolling Mill", "Grid Electricity", "2024-12-15", 2024, "Q4", 1220000.0, "kWh", 0.716, "kgCO2e/kWh", "2024-01-01", "Indirect", "Illustrative Q4 fill (missing from workbook)."),
    ]

    lines = [
        "-- Seed 04: Illustrative Demo Records (STRICTLY tagged data_source = 'demo_illustrative')",
        "-- Provides 2023 historical baseline (linked to EXPIRED emission factors) and missing 2024 monthly",
        "-- periods so YoY, Monthly Trend, Intensity, and Historical Accuracy APIs work out of the box.",
        "-- NEVER mixed silently with 'company_raw' records — every API accepts a source filter.",
        "",
        "USE carbontrack;",
        "",
        "SET @csp_id = (SELECT id FROM facilities WHERE code = 'CSP-01' LIMIT 1);",
        "",
        "INSERT INTO emission_records (",
        "  facility_id, emission_factor_id, scope, section_or_category, activity_name,",
        "  activity_date, reporting_year, reporting_quarter, activity_quantity, activity_unit,",
        "  factor_value_used, factor_unit_used, calculated_emission_kgco2e, calculated_emission_tco2e,",
        "  scope_direction, data_source, unit_match_status, year_assumed, quality_flags, notes, created_by",
        ") VALUES",
    ]

    sql_rows = []
    for scope, section, activity, act_date, year, q, qty, unit, ef_val, ef_unit, valid_from, direction, note in demo_rows:
        if ef_unit.startswith("kgCO2e/"):
            kgco2 = qty * ef_val
            tco2 = kgco2 / 1000.0
        else:
            tco2 = qty * ef_val
            kgco2 = tco2 * 1000.0
        ef_lookup = (
            f"(SELECT id FROM emission_factors "
            f"WHERE scope = '{scope}' AND activity_name = '{activity}' "
            f"AND activity_unit = '{unit}' AND valid_from = '{valid_from}' LIMIT 1)"
        )
        sql_rows.append(
            f"  (@csp_id, {ef_lookup}, '{scope}', {sql_str(section)}, {sql_str(activity)}, "
            f"'{act_date}', {year}, '{q}', {sql_num(qty, 4)}, {sql_str(unit)}, "
            f"{sql_num(ef_val, 8)}, {sql_str(ef_unit)}, {sql_num(kgco2, 4)}, {sql_num(tco2, 6)}, "
            f"'{direction}', 'demo_illustrative', 'exact_match', 0, 'demo_baseline', {sql_str(note)}, 'demo_seed')"
        )

    lines.append(",\n".join(sql_rows) + ";")
    lines += [
        "",
        "-- Sample manual override audit trail (demonstrates Milestone 3 auditability)",
        "SET @sample_rec = (",
        "  SELECT id FROM emission_records",
        "  WHERE data_source = 'demo_illustrative' AND scope = 'Scope 1'",
        "    AND activity_name = 'Diesel' AND activity_date = '2024-01-15' LIMIT 1",
        ");",
        "SET @orig_tco2 = (SELECT calculated_emission_tco2e FROM emission_records WHERE id = @sample_rec);",
        "",
        "UPDATE emission_records",
        "SET override_emission_tco2e = 1045.000000,",
        "    is_overridden = 1,",
        "    override_reason = 'Reconciled against calibrated flowmeter invoice #INV-2024-0108 (demo).'",
        "WHERE id = @sample_rec;",
        "",
        "INSERT INTO audit_logs (",
        "  emission_record_id, entity_type, entity_id, action_type, field_changed,",
        "  old_value, new_value, old_emission_tco2e, new_emission_tco2e, changed_by, reason",
        ") VALUES (",
        "  @sample_rec, 'emission_record', @sample_rec, 'MANUAL_OVERRIDE', 'effective_emission_tco2e',",
        "  CAST(@orig_tco2 AS CHAR), '1045.000000', @orig_tco2, 1045.000000,",
        "  'sustainability_analyst', 'Reconciled against calibrated flowmeter invoice #INV-2024-0108 (demo).'",
        ");",
    ]

    (SEED_DIR / "04_demo_records.sql").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(demo_rows)


if __name__ == "__main__":
    company_count, issue_count = generate_company_sql()
    demo_count = generate_demo_sql()
    print(f"Generated 03_company_records.sql: {company_count} records, {issue_count} quality issues")
    print(f"Generated 04_demo_records.sql: {demo_count} demo_illustrative records + 1 sample override audit log")
