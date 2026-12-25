# CarbonTrack AI

A full-stack Greenhouse Gas (GHG) emissions reporting app built for the Data Developer Intern assignment. It tracks Scope 1, Scope 2, and Scope 3 activity data in MySQL, runs emission math and analytics in Python (Pandas/NumPy), exposes REST endpoints in Express, and renders charts with React and Recharts.

![CarbonTrack AI Dashboard](docs/screenshots/dashboard_overview.png)

## Problem & Why I Built It This Way

When I audited the raw Excel workbook (`data/raw/company_emissions_raw.xlsx`) before designing the database, I found **136 data quality issues**:
- **Scope 1 (123 rows):** Only Q1 and Q2 are present, with no calendar year (assumed `2024` to match Scope 3). `81` rows mix incompatible material and factor units (e.g. `tonnes` multiplied by `tCO2/KL`), `8` rows mix `kNm3` with `Nm3`, and `20` rows assign combustion factors to non-fuel items like `Oxygen` and `Argon`.
- **Scope 2 (18 rows):** Only Q1-Q3, no year. `15` `kWh` rows multiply `kWh` by factors like `0.8` labeled `tCO2/unit` even though column Q (`GHG Intensity tCO2/MWh`) says `800`. That means the factors are actually `kgCO2/kWh` and the raw formula is overstated by 1,000x (`17.71M tCO2` vs `26,700.66 tCO2` unit-adjusted). The `Power Plant / Solar` row also carries `EF = 0.71` (`98.62%` of raw Scope 2).
- **Scope 3 (120 rows):** Covers `2024-01` to `2024-12` (`6.50M tCO2`). `26` rows have Upstream/Downstream labels reversed compared to GHG Protocol definitions, and `42` rows have factors below `0.005` that Excel visually rounds to `0.00`.

Rather than editing the original spreadsheet, I kept it untouched in `data/raw/`, logged every issue in `data/processed/data_quality_issues.csv`, and built the app so `company_raw`, `user_entry`, and `demo_illustrative` rows stay clearly separated.

Full EDA notebook: [notebooks/emissions_analysis.ipynb](notebooks/emissions_analysis.ipynb)

| Scope 1 Unit Audit | Scope 2 Raw vs Adjusted (Log Scale) |
|---|---|
| ![Scope 1 Unit Audit](docs/screenshots/eda_scope1_unit_audit.png) | ![Scope 2 Raw vs Adjusted](docs/screenshots/eda_scope2_quarterly_comparison.png) |

## Stack

- **Data & EDA:** Python 3.13, Pandas, NumPy, Jupyter Notebook, Matplotlib, Seaborn
- **Database:** MySQL 8.0
- **Backend:** Node.js, Express.js
- **Frontend:** React.js (Vite), Recharts
- **Testing:** Postman + Node's built-in `node:test`
- **DevOps / Hosting:** Docker, Docker Compose, Git/GitHub, Vercel (frontend), Render/Railway (Docker backend + MySQL)

## Folder Layout

```text
data/raw/company_emissions_raw.xlsx      # Read-only source workbook
data/processed/                          # Annotated CSVs + data_quality_issues.csv
notebooks/emissions_analysis.ipynb       # Executed EDA notebook
python-analytics/
  calculations/engine.py                 # Unit checks, historical lookup, YoY, intensity, hotspots
  validation/eda_audit.py                # Workbook audit script
  validation/verify_engine.py            # 8 unit tests for engine.py
database/
  schema.sql                             # 6 tables, constraints, generated column, 3 views
  seed/                                  # Versioned factors, metrics, raw company & demo seeds
backend/
  Dockerfile                             # Node 20 + Python 3 (pandas/numpy)
  src/                                   # config, services, models, controllers, routes, middleware
  tests/api.test.js                      # 14 live API integration tests
frontend/
  Dockerfile, nginx.conf, vercel.json
  src/                                   # charts/, components/, pages/, services/
docs/
  architecture.md                        # System diagram (Mermaid)
  database-design.md                     # ER diagram (Mermaid) + schema notes
  api-documentation.md                   # Endpoint reference
  deployment-guide.md                    # Hosted MySQL + Render + Vercel steps
  CarbonTrack-AI.postman_collection.json # 15-request Postman test suite
  screenshots/
docker-compose.yml
render.yaml
```

## How Calculations Work

- Formula: `Emissions = Activity Data x Emission Factor`, with explicit unit conversion in `python-analytics/calculations/engine.py` (`kNm3` to `Nm3` x1000, `liters` to `KL` /1000, `kgCO2e/kWh` to `tCO2e` /1000). Incompatible unit pairs throw an error instead of multiplying blindly.
- **Historical factors:** `emission_factors` stores `factor_version`, `valid_from`, and `valid_to` with `DECIMAL(16,8)` precision. Saving an activity dated `2023-06-15` uses the expired 2023 factor (e.g., Grid Electricity `0.79 kgCO2e/kWh`, Diesel `2.68 tCO2e/KL`) instead of the active 2024 factor (`0.716`, `2.695`).
- **Manual overrides:** `calculated_emission_tco2e` is never overwritten. `effective_emission_tco2e` is a MySQL generated column (`COALESCE(override_emission_tco2e, calculated_emission_tco2e)`), and every create, override, and revert appends a row to `audit_logs`.

## Running With Docker Compose

```powershell
Copy-Item .env.example .env
# Optional if port 8080 is already taken on your machine:
# $env:FRONTEND_HOST_PORT = "8088"
docker-compose up --build
```

- Frontend: `http://localhost:8080` (or `$FRONTEND_HOST_PORT`)
- Backend API: `http://localhost:5000/api/health`
- MySQL 8.0: `localhost:3306` (auto-loads `schema.sql` and all seed files on first start)

To stop and clear the local DB volume:
```powershell
docker-compose down -v
```

## Running Locally (Without Docker Compose)

```powershell
# Python venv + tests
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r python-analytics\requirements.txt
.\.venv\Scripts\python.exe python-analytics\validation\verify_engine.py

# Backend (expects MySQL running with schema + seeds loaded)
npm --prefix backend install
npm --prefix backend start

# Frontend (new terminal)
npm --prefix frontend install
npm --prefix frontend run dev
```

## API Endpoints

See [docs/api-documentation.md](docs/api-documentation.md) for request/response examples.

- `GET /api/health`
- `GET /api/factors`, `GET /api/factors/lookup`
- `GET /api/records`, `GET /api/records/:id`, `POST /api/records`
- `PATCH /api/records/:id/override`, `DELETE /api/records/:id/override`
- `GET /api/metrics`, `POST /api/metrics`
- `GET /api/analytics/yoy`, `/intensity`, `/hotspots`, `/monthly`, `/historical-accuracy`
- `GET /api/audit-logs`, `GET /api/quality-issues`

## What Was Tested

- `verify_engine.py`: **8/8 passed** (unit conversions, mismatch rejection, historical lookup, accuracy variance, YoY/intensity/hotspots/monthly, CLI JSON bridge)
- `npm --prefix backend test`: **14/14 passed** against live Express + MySQL 8.0 + Python
- Postman collection (`docs/CarbonTrack-AI.postman_collection.json`): 15 requests with assertions
- Docker Compose smoke test: MySQL auto-seeded, backend healthy in 14s, Nginx served `200`, proxied YoY returned `prev=26202.2`, `curr=31126.47`, `pct=18.79`
- Browser walkthrough: checked all 4 tabs, dataset warning banner, `2023-06-15` vs `2024-06-15` factor lookup, record submit (`#302`, `53.9 tCO2e`), override (`55.5`), revert (`53.9`), and audit trail

## Assignment Coverage

- **Milestone 1 (15 pts):** Architecture doc, ER diagram, versioned `emission_factors`, `business_metrics`, expired + active seeds.
- **Milestone 2 (45 pts):** Dynamic YoY, Intensity, Hotspot, and Historical Accuracy APIs computed via Python Pandas/NumPy + SQL.
- **Milestone 3 (15 pts):** Scope 1 & 2 record creation, manual overrides in MySQL transactions, revert flow, append-only `audit_logs`, input validation.
- **Milestone 4 (25 pts):** Scope 1/2 & Business Metric forms with live factor preview, plus YoY stacked bar, hotspot donut, intensity gauge, and monthly line chart.
- **Packaging:** `Dockerfile`s, `docker-compose.yml`, Postman collection, executed EDA notebook, docs.

## Limitations & Notes

- Because the workbook lacks calendar years for Scope 1/2, Scope 1 Q3-Q4, Scope 2 Q4, 2023 baseline rows, and production/headcount figures, those gaps are filled with rows tagged `demo_illustrative`.
- Raw workbook unit mismatches are flagged and kept intact for review instead of being silently rewritten.
- **Frontend (live on Vercel):** https://carbon-emission-reporting-platform.vercel.app
- **Backend API (live on Railway, Docker + Python + MySQL):** https://carbontrack-api-production.up.railway.app/api/health
- **Deployment setup:** auto-deploys from `main` on both Vercel (`frontend/`) and Railway (`backend/Dockerfile`); manual setup steps are in [docs/deployment-guide.md](docs/deployment-guide.md).
- No login/RBAC layer is included in this prototype; analyst names are submitted in requests for audit logging.
