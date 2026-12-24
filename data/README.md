# Data Directory

## Structure

- `raw/` — Original company-provided workbook (`company_emissions_raw.xlsx`). **Never modify, overwrite, or delete files in this folder.**
- `processed/` — Cleaned, annotated, non-destructive outputs generated reproducibly by `python-analytics/validation/eda_audit.py` and `notebooks/emissions_analysis.ipynb`.

## Raw Dataset Provenance

| File | Sheets | Source | Status |
|---|---|---|---|
| `raw/company_emissions_raw.xlsx` | `Scope 1` (123 rows), `Scope 2` (18 rows), `Scope 3` (120 rows) | Assignment workbook provided for Carbon Emissions Reporting Platform | Read-only source of truth |

## Processed Outputs (Phase 1)

| File | Purpose |
|---|---|
| `processed/scope1_cleaned.csv` | All 123 Scope 1 raw rows + `source_row`, `data_source`, `reporting_year_assumed`, `ef_denominator_unit`, `unit_match_status`, `recalculated_emission_tco2`, `formula_diff`, `quality_flags`. |
| `processed/scope2_cleaned.csv` | All 18 Scope 2 raw rows + `adjusted_emission_tco2` (side-by-side unit check where `EF` behaves like `kgCO2/kWh`), `unit_match_status`, `formula_diff`, `quality_flags`. |
| `processed/scope3_cleaned.csv` | All 120 Scope 3 raw rows + `ghg_protocol_expected_direction`, `direction_match_status`, `formula_diff`, `quality_flags`. |
| `processed/data_quality_issues.csv` | Structured log of all **136** data quality issues flagged across the three sheets (`15` critical, `94` high, `25` medium, `2` low). |
| `processed/eda_summary.json` | Machine-readable summary metrics, totals, missingness, and chart list. |

## Documented Transformations & Working Assumptions

1. **No raw values overwritten:** Both original `reported_emission_tco2` and `recalculated_*` values are kept side-by-side.
2. **Missing reporting year:** `Scope 1` (`Q1`–`Q2`) and `Scope 2` (`Q1`–`Q3`) do not specify a calendar year; `reporting_year_assumed = 2024` is added explicitly to align with `Scope 3` (`2024-01` to `2024-12`).
3. **Header normalization:** Column names are normalized to `snake_case`. Notably, Scope 1 column E (`Q1 Quantity`) also holds `Q2` values (rows 65–124) and is renamed `quantity`.
4. **Unit mismatch detection (not silently fixed):**
   - Scope 1: `81` incompatible unit pairs, `8` `kNm3` vs `Nm3` (1,000×) scale mismatches, `34` exact matches; `20` rows involve non-fuel/inert materials (`Oxygen`, `Argon`, `Nitrogen`, scrap/metals) carrying combustion factors.
   - Scope 2: `15` `kWh` rows use factors `0.60–0.85` labeled `tCO2/unit` while column Q (`GHG Intensity (tCO2/MWh)`) is `600–850`, confirming `kgCO2/kWh` basis (1,000× inflated in raw workbook). `Power Plant / Solar` accounts for `98.62%` of raw Scope 2 emissions despite carrying a `Solar` label (`EF = 0.71`, renewable share `4%–6%`).
   - Scope 3: `26` rows mismatch GHG Protocol Upstream/Downstream labels (`Business Travel`, `Capital Goods`, `Fuel- and Energy-Related Activities`); `42` rows have `EF < 0.005` that display as `0.00` in Excel formatting.
5. **Demo records rule:** Future seed data for missing periods (e.g., 2023 prior-year YoY rows, Scope 1 Q3–Q4, Scope 2 Q4, business metrics) will be inserted with `data_source = 'demo_illustrative'` so they are never mixed silently with `company_raw` rows.
