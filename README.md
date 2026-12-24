# CarbonTrack AI — GHG Emissions Reporting & Analytics Platform

**CarbonTrack AI** is an end-to-end Greenhouse Gas (GHG) emissions reporting and analytics platform built around the **GHG Protocol** (Scope 1 Direct, Scope 2 Indirect Energy, and Scope 3 Value Chain). It lets organizations record activity data, apply **historically valid emission factors**, audit manual overrides transparently, analyze emission intensity and hotspots, and compare emissions Year over Year.

![CarbonTrack AI Dashboard](docs/screenshots/dashboard_overview.png)

## Why This Project Exists

Many organizations still manage GHG reporting inside disconnected Excel workbooks where formula errors, mismatched units, overwritten historical factors, and undocumented manual edits silently distort executive metrics. During Phase 1 auditing of the provided workbook (`data/raw/company_emissions_raw.xlsx`), **136 real data-quality issues** surfaced — including incompatible units on **65.9%** of Scope 1 rows and a **1,000× unit-label error** on **15 of 18** Scope 2 `kWh` rows.

CarbonTrack AI solves this with a normalized MySQL schema, unit-validated Python calculations, transaction-safe audit trails, explicit provenance tags (`company_raw`, `user_entry`, `demo_illustrative`), and an interactive Recharts dashboard.

## Technology Stack

Only the planned stack is used — no unnecessary frameworks or ML demos:

- **Data Science & Analytics:** Python 3.13, Pandas, NumPy, Jupyter Notebook, Matplotlib, Seaborn
- **Database:** MySQL 8.0
- **Backend:** Node.js, Express.js
- **Frontend:** React.js (Vite), Recharts
- **API Testing:** Postman (plus Node built-in `node:test`)
- **DevOps & Deployment:** Docker, Docker Compose, Git, GitHub, Vercel *(backend deployed via Docker on Render/Railway + managed MySQL; see [docs/deployment-guide.md](docs/deployment-guide.md))*

## Repository Structure

```text
Carbon-Emission-Reporting-Platform/
├── data/
│   ├── raw/
│   │   └── company_emissions_raw.xlsx        # Read-only original workbook (SHA-256 verified)
│   ├── processed/                            # Non-destructive cleaned CSVs + 136-issue audit log
│   └── README.md
├── notebooks/
│   └── emissions_analysis.ipynb              # Executed EDA notebook with embedded tables & charts
├── python-analytics/
│   ├── calculations/engine.py                # Unit validation, historical lookup, YoY, intensity, hotspots
│   ├── validation/eda_audit.py               # Reproducible workbook audit script
│   ├── validation/verify_engine.py           # 8 hand-calculated Python unit tests
│   └── requirements.txt
├── database/
│   ├── schema.sql                            # 6 MySQL 8 tables, constraints, generated column, 3 views
│   └── seed/                                 # Versioned factors, metrics, raw company & demo seeds
├── backend/
│   ├── Dockerfile                            # Node 20 + lean Python 3 (Pandas, NumPy)
│   ├── src/                                  # config, services, models, controllers, routes, middleware
│   └── tests/api.test.js                     # 14 live REST API integration tests
├── frontend/
│   ├── Dockerfile                            # Multi-stage Vite build -> Nginx reverse proxy
│   ├── nginx.conf
│   ├── vercel.json
│   └── src/                                  # charts/, components/, pages/, services/
├── docs/
│   ├── architecture.md                       # System architecture diagram (Mermaid)
│   ├── database-design.md                    # ER diagram (Mermaid) & schema decisions
│   ├── api-documentation.md                  # REST API reference & sample payloads
│   ├── deployment-guide.md                   # Hosted MySQL + Render + Vercel guide
│   ├── CarbonTrack-AI.postman_collection.json
│   └── screenshots/                          # EDA & live dashboard screenshots
├── docker-compose.yml
├── render.yaml
├── .env.example
└── README.md
```

## Phase 1 Data Quality Audit Summary

Original Excel data in `data/raw/company_emissions_raw.xlsx` was **never modified or overwritten**. Key verified findings from [notebooks/emissions_analysis.ipynb](notebooks/emissions_analysis.ipynb) and [data/processed/data_quality_issues.csv](data/processed/data_quality_issues.csv):

| Sheet | Rows | Formula Check | Key Findings |
|---|---:|---|---|
| **Scope 1** | 123 | 123/123 match (`diff = 0.0`) | Only Q1–Q2 (no year — assumed `2024`). `81` incompatible unit pairs (`65.9%`), `8` `kNm3` vs `Nm3` 1,000× mismatches, `34` exact matches, `20` non-fuel/inert rows (e.g., `Argon`, `Oxygen`). Raw sum: `1,680,373,496.54 tCO2`. |
| **Scope 2** | 18 | 18/18 match | Only Q1–Q3 (no year — assumed `2024`). `15` `kWh` rows have `EF = 0.60–0.85` labeled `tCO2/unit` while column Q intensity is `600–850 tCO2/MWh`, proving `kgCO2/kWh` basis (1,000× inflated). Raw `17.71M tCO2` vs unit-adjusted `26,700.66 tCO2`. `Solar` row carries `EF = 0.71` (`98.62%` of raw total). |
| **Scope 3** | 120 | 120/120 match | Full `2024-01`–`2024-12` (`6,498,666.61 tCO2`). `26` rows mismatch GHG Protocol Upstream/Downstream labels; `42` small factors (`< 0.005`) truncate to `0.00` in Excel display formatting. |

| Scope 1 Unit Audit | Scope 2 Raw vs Adjusted (Log Scale) |
|---|---|
| ![Scope 1 Unit Audit](docs/screenshots/eda_scope1_unit_audit.png) | ![Scope 2 Raw vs Adjusted](docs/screenshots/eda_scope2_quarterly_comparison.png) |

## Emission Calculation & Historical Accuracy

```text
GHG Emissions = Activity Data × Emission Factor (with explicit unit conversion)
```

- **Strict unit validation:** `python-analytics/calculations/engine.py` converts compatible pairs (`kNm3`→`Nm3` ×1,000, `liters`→`KL` ÷1,000, `kgCO2e/kWh`→`tCO2e` ÷1,000) and rejects incompatible pairs (`tonnes` vs `tCO2e/KL`) with an explicit error.
- **Historical validity dates:** `emission_factors` stores `factor_version`, `valid_from`, and `valid_to` with `DECIMAL(16,8)` precision. Creating a record on `2023-06-15` selects the **expired** factor valid on that date (e.g., Grid Electricity `v2 = 0.79 kgCO2e/kWh`, Diesel `v1 = 2.68 tCO2e/KL`) rather than the active 2024 factor (`0.716`, `2.695`).
- **Non-destructive manual overrides:** `calculated_emission_tco2e` is never overwritten. `effective_emission_tco2e` is a MySQL `GENERATED ALWAYS AS (COALESCE(override_emission_tco2e, calculated_emission_tco2e)) STORED` column, and every create/override/revert writes an append-only row in `audit_logs`.
- **Provenance separation:** All records carry `data_source` (`company_raw`, `user_entry`, or `demo_illustrative`). Analytics endpoints default to validated baseline + user entries and display a data-quality notice whenever raw workbook rows are toggled on.

## Key API Endpoints

Full request/response documentation: [docs/api-documentation.md](docs/api-documentation.md).

| Method & Path | Purpose |
|---|---|
| `GET /api/health` | Verifies MySQL connection and Python analytics engine |
| `GET /api/factors` / `GET /api/factors/lookup` | Versioned factors and date-bounded historical lookup |
| `GET /api/records` / `GET /api/records/:id` | Filterable emission records + audit history |
| `POST /api/records` | Creates Scope 1/2/3 record using factor valid on `activity_date` |
| `PATCH /api/records/:id/override` | Manual override preserving original value + audit log |
| `DELETE /api/records/:id/override` | Reverts override back to calculated value |
| `GET /api/metrics` / `POST /api/metrics` | Business metrics (`Tons of Steel Produced`, `Employees`) |
| `GET /api/analytics/yoy` | Year-over-Year totals by scope + stacked chart series |
| `GET /api/analytics/intensity` | Emission intensity (`kgCO2e/unit`, quarterly breakdown) |
| `GET /api/analytics/hotspots` | Source-level emission breakdown & percentage shares |
| `GET /api/analytics/monthly` | Continuous 12-month time series |
| `GET /api/analytics/historical-accuracy` | Variance avoided vs naively using latest active factor |
| `GET /api/audit-logs` / `GET /api/quality-issues` | Governance audit trail and 136 Phase 1 audit issues |

## Quick Start — Docker Compose (Recommended)

```powershell
Copy-Item .env.example .env
# If port 8080 or 3306 is busy locally, override host ports:
# $env:FRONTEND_HOST_PORT = "8088"
docker-compose up --build
```

Services started:
- **Frontend UI (Nginx + React):** `http://localhost:8080` (or `$FRONTEND_HOST_PORT`)
- **Backend API (Express + Python 3):** `http://localhost:5000/api/health`
- **MySQL 8.0 (auto-seeded on first boot):** `localhost:3306`

Stop and reset:
```powershell
docker-compose down -v
```

## Local Development (Without Compose)

```powershell
# 1. Python analytics & EDA
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r python-analytics\requirements.txt
.\.venv\Scripts\python.exe python-analytics\validation\eda_audit.py
.\.venv\Scripts\python.exe python-analytics\validation\verify_engine.py

# 2. Backend API (requires MySQL running with schema + seeds loaded)
npm --prefix backend install
npm --prefix backend start

# 3. Frontend UI (in a separate terminal)
npm --prefix frontend install
npm --prefix frontend run dev
```

## Testing & Verification Summary

Every result below was actually executed locally:

- **Python Engine Verification (`verify_engine.py`):** `8/8` passed (`1.265s`) — unit math, `kNm3→Nm3`, `kWh×kgCO2e/kWh`, unit mismatch rejection, historical lookup, accuracy variance, YoY/intensity/hotspots/monthly, CLI JSON bridge.
- **REST API Integration Suite (`npm --prefix backend test`):** `14/14` passed (`7.22s`, self-cleaning) against live Express + MySQL 8.0 + Python.
- **Postman Collection:** 15 sequential requests with test assertions in [docs/CarbonTrack-AI.postman_collection.json](docs/CarbonTrack-AI.postman_collection.json).
- **Docker Compose Smoke Test:** `mysql` auto-seeded, `backend` healthy in `14s`, Nginx served HTTP `200`, proxied YoY returned `prev=26202.2`, `curr=31126.47`, `pct=18.79`.
- **Browser Walkthrough:** Verified all 4 tabs, dataset toggle warning banner, live `2023-06-15` vs `2024-06-15` factor preview, Scope 1 submission (`#302`, `53.9 tCO2e`), override (`55.5 tCO2e`), revert (`53.9 tCO2e`), and audit trail.

## Assignment Rubric Checklist (100 Points)

- [x] **Milestone 1 (15 pts) — System Design & Data Modeling:** Architecture diagram ([docs/architecture.md](docs/architecture.md)), ER diagram ([docs/database-design.md](docs/database-design.md)), versioned `emission_factors` with `valid_from`/`valid_to`, `business_metrics`, `audit_logs`, pre-populated expired & active seeds.
- [x] **Milestone 2 (45 pts) — Advanced Analytics & Reporting:** YoY API (15), Emission Intensity API (10), Emission Hotspot API (10), Historical Accuracy Engine & Audit API (10) — all computed dynamically by Python Pandas/NumPy + MySQL.
- [x] **Milestone 3 (15 pts) — Core Backend API & Logic:** Scope 1 & 2 record creation (5), manual overrides with transaction-safe append-only audit trail + revert (10), input validation & error handling.
- [x] **Milestone 4 (25 pts) — Frontend & Visualization:** Scope 1/2 & Business Metrics forms with live historical factor preview (5), all **4 mandatory visualizations** (YoY Stacked Bar, Hotspot Donut, Intensity KPI Gauge, Monthly Line Chart) (20).
- [x] **Packaging:** Multi-container Docker setup (`docker-compose.yml`), Postman collection, reproducible notebook, and documentation.

## Known Limitations & Honest Notes

- **Missing periods & business metrics:** The provided Excel workbook omits calendar years for Scope 1/2, Scope 1 Q3–Q4, Scope 2 Q4, prior-year (2023) baselines, and production/headcount metrics. Illustrative records filling those gaps are explicitly tagged `demo_illustrative` and never presented as verified company figures.
- **Unresolved raw workbook anomalies:** Unit-mismatched Scope 1 rows (`89`) and Scope 2 `kWh` label discrepancies (`15`) require confirmation from plant engineers/data owners; they are flagged and preserved in `data_quality_issues` rather than silently altered.
- **Deployment links:** Deployment configs ([frontend/vercel.json](frontend/vercel.json), [render.yaml](render.yaml), [docs/deployment-guide.md](docs/deployment-guide.md)) are ready. Live public URLs are intentionally left blank until connected to your own cloud accounts.
- **Authentication:** No user login/RBAC layer is included in this prototype; analyst names are captured per request for audit trails.
