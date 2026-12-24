# System Architecture — CarbonTrack AI

## 1. Architecture Overview

CarbonTrack AI separates data storage, analytical processing, API orchestration, and visualization into four clean layers using only the mandatory technology stack.

```mermaid
flowchart LR
    subgraph Sources["Source Data & User Input"]
        XLSX["Company Excel Workbook\n(data/raw/, read-only)"]
        UIUser["Sustainability Analyst\n(Browser)"]
    end

    subgraph Analytics["Python Data Science Layer"]
        EDA["validation/eda_audit.py\n& emissions_analysis.ipynb\n(Pandas, NumPy, Matplotlib, Seaborn)"]
        Calc["calculations/engine.py\n(Historical EF lookup,\nUnit checks, YoY, Intensity, Hotspots)"]
    end

    subgraph DB["MySQL 8.0 Database"]
        EF[("emission_factors\n(versioned + dates)")]
        ER[("emission_records\n(raw + user + demo tagged)")]
        BM[("business_metrics")]
        AL[("audit_logs\n(append-only)")]
        DQI[("data_quality_issues")]
    end

    subgraph API["Node.js + Express.js Backend"]
        Routes["REST API\n/api/records, /api/overrides,\n/api/metrics, /api/analytics,\n/api/factors, /api/audit-logs"]
        Val["Input Validation &\nError Middleware"]
    end

    subgraph FE["React.js + Recharts Frontend"]
        Dash["Interactive Dashboard\n(YoY Stacked Bar, Hotspot Donut,\nIntensity KPI/Gauge, Monthly Line)"]
        Forms["Submission Forms\n(Scope 1, Business Metrics,\nManual Override Modal)"]
    end

    XLSX --> EDA
    EDA -->|"data/processed/*.csv"| DB
    UIUser --> FE
    Forms -->|"HTTP JSON"| Routes
    Dash -->|"HTTP JSON"| Routes
    Routes --> Val
    Val -->|"mysql2 pool"| DB
    Routes -->|"spawn / JSON stdout"| Calc
    Calc -->|"read CSV / MySQL"| DB
```

## 2. Technology Stack & Rationale

| Layer | Technology | Why Selected |
|---|---|---|
| **Data Audit & Analytics** | Python 3.13, Pandas, NumPy, Jupyter Notebook | Industry standard for Excel auditing, unit checks, vectorized aggregations, YoY deltas, and reproducible notebooks. |
| **Static EDA Plots** | Matplotlib, Seaborn | Crisp static charts embedded directly inside the executed Jupyter notebook and README. |
| **Database** | MySQL 8.0 | Relational integrity (FKs, CHECK constraints, generated columns), `DECIMAL(16,8)` precision, native date-range indexing for historical factor validity, and audit trails. |
| **Backend API** | Node.js, Express.js | Lightweight REST API with clean middleware validation, parameterized SQL queries, and seamless integration with the Python calculation module. |
| **Frontend & Charts** | React.js, Recharts | Component-based enterprise UI with composable, responsive SVG charts directly supporting Stacked Bar, Donut, Gauge/KPI, and Line visualizations. |
| **API Testing** | Postman | Repeatable collection verifying happy paths, validation errors, manual overrides, audit logs, and analytics endpoints. |
| **Containerization & Hosting** | Docker, Docker Compose, Git/GitHub, Vercel | Reproducible local stack (`mysql` + `backend` + `frontend`), static React hosting on Vercel, and compatible cloud hosting for Express + MySQL. |

## 3. Core Request Flows

### A. Creating a Scope 1 or Scope 2 Emission Record
1. Analyst submits `facility`, `scope`, `activity_name`, `activity_date`, `activity_quantity`, and `activity_unit` via React form (or Postman).
2. Express validates required fields, positive numeric quantities, valid dates, and unit format.
3. Express queries `emission_factors` for the version active on **`activity_date`** (`valid_from <= activity_date AND (valid_to IS NULL OR valid_to >= activity_date)`) with matching `scope`, `activity_name`, and `activity_unit`.
4. Calculation computes `emissions = activity_quantity * co2e_factor` with explicit unit conversion (e.g., `kgCO2e/kWh` → `tCO2e` divides by `1000`; `kNm3` with `/Nm3` multiplies by `1000`).
5. Express stores both the snapshot (`factor_value_used`, `factor_unit_used`) and the calculated `kgCO2e` / `tCO2e` inside `emission_records` with `data_source = 'user_entry'`, then logs a `CREATE` entry in `audit_logs`.

### B. Manual Emission Override
1. Analyst submits `override_emission_tco2e`, `reason`, and `changed_by` to `PATCH /api/records/:id/override`.
2. Express executes inside a **MySQL transaction**:
   - Reads the current record (preserving `calculated_emission_tco2e` untouched!).
   - Updates `override_emission_tco2e`, `is_overridden = 1`, and `override_reason` (`effective_emission_tco2e` updates automatically via MySQL generated column).
   - Inserts an append-only `MANUAL_OVERRIDE` row in `audit_logs` capturing `old_emission_tco2e`, `new_emission_tco2e`, `changed_by`, and `reason`.

### C. Advanced Analytics Endpoints
1. `GET /api/analytics/yoy` — Aggregates `effective_emission_tco2e` by year & scope (`Scope 1`, `Scope 2`, optionally `Scope 3`), returning absolute and percentage deltas, filterable by `data_source` / `exclude_unverified_units`.
2. `GET /api/analytics/intensity` — Joins emissions with `business_metrics` (e.g., `Tons of Steel Produced`, `Employee Count`) to compute `kgCO2e / unit` and `tCO2e / unit`.
3. `GET /api/analytics/hotspots` — Breaks down total emissions and share (%) by source/activity for a selected year and scope.
4. `GET /api/analytics/monthly` — Monthly time series for the selected year (stackable or total).
5. `GET /api/analytics/historical-accuracy` — Demonstrates that past-dated records select expired historical emission factors rather than the latest active factor.

## 4. Planned Deployment Architecture (Phase 9)

Vercel hosts static SPAs and short-lived serverless functions rather than a persistent Express + MySQL stack. Therefore:
- **Frontend (`frontend/`)** → Deployed to **Vercel** (configured via `VITE_API_BASE_URL`).
- **Backend (`backend/`)** → Deployed to a persistent Node.js + Python Docker host (e.g., **Render** or **Railway**).
- **Database** → Hosted **MySQL 8.0** (e.g., **Aiven for MySQL** or **Railway MySQL**), connected strictly via environment variables over TLS.
