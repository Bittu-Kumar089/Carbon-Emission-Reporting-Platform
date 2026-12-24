# CarbonTrack AI — GHG Emissions Reporting & Analytics Platform

A Greenhouse Gas (GHG) emissions reporting and analytics platform built around the GHG Protocol (Scope 1, Scope 2, and Scope 3) to track activity data, apply historically valid emission factors, audit manual overrides, and visualize emission intensity, hotspots, and Year-over-Year trends.

> **Status:** Phase 9 complete (Vercel config, Render Docker blueprint, and deployment guide ready). Ready for Phase 10 final verification.

## Technology Stack

- **Data Analytics:** Python, Pandas, NumPy, Jupyter Notebook, Matplotlib, Seaborn
- **Database:** MySQL
- **Backend:** Node.js, Express.js
- **Frontend:** React.js, Recharts
- **API Testing:** Postman
- **DevOps & Deployment:** Docker, Docker Compose, Git, GitHub, Vercel

## Repository Structure (Phase 1)

```text
Carbon-Emission-Reporting-Platform/
├── data/
│   ├── raw/
│   │   └── company_emissions_raw.xlsx    # Untouched source workbook
│   ├── processed/
│   │   ├── scope1_cleaned.csv
│   │   ├── scope2_cleaned.csv
│   │   ├── scope3_cleaned.csv
│   │   ├── data_quality_issues.csv
│   │   └── eda_summary.json
│   └── README.md
├── docs/
│   └── screenshots/                      # Generated EDA figures
├── notebooks/
│   └── emissions_analysis.ipynb          # Executed EDA notebook
├── python-analytics/
│   ├── validation/
│   │   └── eda_audit.py                  # Reproducible audit script
│   └── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

## Phase 1 Data Quality Audit Highlights

| Sheet | Rows | Formula Audit | Key Findings |
|---|---|---|---|
| **Scope 1** | 123 | 123/123 match (`diff = 0.0`) | Only Q1–Q2 (no year). `81` incompatible unit pairs, `8` `kNm3` vs `Nm3` scale mismatches, `34` exact matches, `20` non-fuel/inert material rows (e.g., Argon, Oxygen). |
| **Scope 2** | 18 | 18/18 match | Only Q1–Q3 (no year). `15` `kWh` rows show a 1,000× EF unit-label error (`kgCO2/kWh` labeled as `tCO2/unit`); raw `17.71M tCO2` vs unit-adjusted `26,700.66 tCO2`. |
| **Scope 3** | 120 | 120/120 match | Full `2024-01`–`2024-12` (`6.50M tCO2`). `26` Upstream/Downstream label mismatches vs GHG Protocol; `42` small EFs (`< 0.005`) rounded to `0.00` by Excel display formatting. |

Full audit log: `data/processed/data_quality_issues.csv` (**136** flagged issues).

### Live Dashboard Preview

![CarbonTrack AI Dashboard](docs/screenshots/dashboard_overview.png)

### EDA Visualizations

![Scope 1 by Section](docs/screenshots/eda_scope1_by_section.png)
![Scope 1 Unit Audit](docs/screenshots/eda_scope1_unit_audit.png)
![Scope 2 Raw vs Adjusted](docs/screenshots/eda_scope2_quarterly_comparison.png)
![Scope 3 Monthly Trend](docs/screenshots/eda_scope3_monthly_trend.png)

## Development Phases

- [x] Phase 0 — Inspect workspace, verify tools, preserve raw dataset, initialize Git
- [x] Phase 1 — Exploratory Data Analysis & data quality audit (`notebooks/emissions_analysis.ipynb`)
- [x] Phase 2 — System architecture & MySQL schema (`database/schema.sql`, `docs/`)
- [x] Phase 3 — Python emission calculation & analytics engine
- [x] Phase 4 — Node.js / Express.js backend APIs
- [x] Phase 5 — React.js + Recharts frontend dashboard
- [x] Phase 6 — End-to-end integration
- [x] Phase 7 — Postman testing & calculation verification
- [x] Phase 8 — Docker & Docker Compose setup
- [x] Phase 9 — Deployment config & guide (Vercel frontend + hosted Node/Python Docker backend + hosted MySQL)
- [ ] Phase 10 — Final documentation & assignment checklist verification

## Reproducing Phase 1 (Windows PowerShell)

```powershell
Copy-Item .env.example .env
.\.venv\Scripts\python.exe python-analytics\validation\eda_audit.py
.\.venv\Scripts\python.exe -m jupyter nbconvert --to notebook --execute --inplace notebooks\emissions_analysis.ipynb
```
