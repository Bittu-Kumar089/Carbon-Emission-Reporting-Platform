# Data Directory

## Structure

- `raw/` — Original company-provided workbook (`company_emissions_raw.xlsx`). **Never modify, overwrite, or delete files in this folder.**
- `processed/` — Cleaned, validated, and structured CSV outputs generated reproducibly from Python scripts/notebooks (Phase 1 & Phase 3).

## Raw Dataset Provenance

| File | Sheets | Source | Status |
|---|---|---|---|
| `raw/company_emissions_raw.xlsx` | `Scope 1`, `Scope 2`, `Scope 3` | Assignment workbook provided for Carbon Emissions Reporting Platform | Read-only source of truth |

## Data Handling Rules

1. Original values from `raw/company_emissions_raw.xlsx` are preserved unchanged.
2. Any unit conversions, missing-value handling, or flagged anomalies are written to `processed/` and documented clearly.
3. Illustrative/demo rows added for missing periods (such as prior-year YoY comparisons or business metrics) will carry an explicit `data_source` label (`company_raw` vs `demo_illustrative`).
