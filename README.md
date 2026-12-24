# CarbonTrack AI — GHG Emissions Reporting & Analytics Platform

A Greenhouse Gas (GHG) emissions reporting and analytics platform built around the GHG Protocol (Scope 1, Scope 2, and Scope 3) to track activity data, apply historically valid emission factors, audit manual overrides, and visualize emission intensity, hotspots, and Year-over-Year trends.

> **Status:** Phase 0 complete (environment initialized and raw dataset preserved). Building phase by phase.

## Technology Stack

- **Data Analytics:** Python, Pandas, NumPy, Jupyter Notebook, Matplotlib, Seaborn
- **Database:** MySQL
- **Backend:** Node.js, Express.js
- **Frontend:** React.js, Recharts
- **API Testing:** Postman
- **DevOps & Deployment:** Docker, Docker Compose, Git, GitHub, Vercel

## Repository Structure (Phase 0)

```text
Carbon-Emission-Reporting-Platform/
├── data/
│   ├── raw/
│   │   └── company_emissions_raw.xlsx   # Untouched source workbook
│   ├── processed/                       # Populated in Phase 1
│   └── README.md
├── docs/                                # Architecture, schema, API docs (Phase 2+)
├── notebooks/                           # EDA notebook (Phase 1)
├── .env.example
├── .gitignore
└── README.md
```

## Development Phases

- [x] Phase 0 — Inspect workspace, verify tools, preserve raw dataset, initialize Git
- [ ] Phase 1 — Exploratory Data Analysis & data quality audit (`notebooks/emissions_analysis.ipynb`)
- [ ] Phase 2 — System architecture & MySQL schema (`database/schema.sql`, `docs/`)
- [ ] Phase 3 — Python emission calculation & analytics engine
- [ ] Phase 4 — Node.js / Express.js backend APIs
- [ ] Phase 5 — React.js + Recharts frontend dashboard
- [ ] Phase 6 — End-to-end integration
- [ ] Phase 7 — Postman testing & calculation verification
- [ ] Phase 8 — Docker & Docker Compose setup
- [ ] Phase 9 — Deployment (Vercel frontend + hosted Node backend + hosted MySQL)
- [ ] Phase 10 — Final documentation & assignment checklist verification

## Local Setup (Initial)

Copy `.env.example` to `.env` before adding local credentials:

```powershell
Copy-Item .env.example .env
```

Never commit `.env` or any real passwords to GitHub.
