# Carbon Emission Reporting Platform

A full-stack web application for tracking, calculating, and analyzing Greenhouse Gas (GHG) emissions across Scope 1, Scope 2, and Scope 3.

The project was developed as part of a Data Developer Intern assignment. The main objective was to make emissions data easier to manage, validate, calculate, and understand through a centralized reporting platform.

## Live Demo

**Frontend:** https://carbon-emission-reporting-platform.vercel.app/

**Backend API:** https://carbontrack-api-production.up.railway.app/api/health

## Overview

Organizations collect emissions data from different activities, departments, and reporting periods. Managing this information through spreadsheets can make it difficult to identify inconsistencies, calculate emissions accurately, and track changes over time.

To address this, I built the Carbon Emission Reporting Platform.

The application allows users to:

- Track Scope 1, Scope 2, and Scope 3 emissions.
- Calculate emissions using activity data and emission factors.
- Analyze year-over-year emissions.
- Identify major emission sources.
- Monitor emission intensity and monthly trends.
- Add and manage emission records.
- Maintain an audit trail for manual adjustments.

## Key Features

### 1. Emission Tracking
- Scope 1: Direct emissions.
- Scope 2: Indirect emissions from purchased electricity.
- Scope 3: Other indirect value-chain emissions.

### 2. Emission Calculation
Calculates emissions using:

`Emissions = Activity Data × Emission Factor`

Includes unit conversion and compatibility checks to prevent incorrect calculations.

### 3. Data Analysis
- Year-over-year emission comparison.
- Monthly emission trends.
- Emission intensity analysis.
- Emission hotspot identification.
- Historical emission factor accuracy.

### 4. Data Management
- Create new emission records.
- View existing records.
- Apply manual emission overrides.
- Revert manual overrides.
- Maintain audit logs for important changes.

### 5. Data Quality Checks
The original company-provided Excel workbook is preserved.

Data quality issues, including missing values, inconsistent units, and questionable emission factors, are identified and documented rather than silently changing the original records.

Illustrative demo records are clearly distinguished from company-provided data.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React.js, Vite, Recharts |
| Backend | Node.js, Express.js |
| Data Analysis | Python, Pandas, NumPy |
| Database | MySQL 8.0 |
| Data Exploration | Jupyter Notebook, Matplotlib, Seaborn |
| API Testing | Postman, Node.js Test |
| Containerization | Docker, Docker Compose |
| Deployment | Vercel, Railway |
| Version Control | Git, GitHub |

## Project Structure

```text
Carbon-Emission-Reporting-Platform/
│
├── backend/
│   ├── src/
│   ├── tests/
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── charts/
│   │   ├── components/
│   │   ├── pages/
│   │   └── services/
│   ├── Dockerfile
│   └── package.json
│
├── data/
│   ├── raw/
│   └── processed/
│
├── database/
│   ├── schema.sql
│   └── seed/
│
├── docs/
│   ├── architecture.md
│   ├── database-design.md
│   ├── api-documentation.md
│   ├── deployment-guide.md
│   └── screenshots/
│
├── notebooks/
│   └── emissions_analysis.ipynb
│
├── python-analytics/
│   ├── calculations/
│   └── validation/
│
├── .env.example
├── docker-compose.yml
├── render.yaml
└── README.md
```

## Getting Started

Follow these steps to run the project locally.

### Prerequisites

Make sure you have installed:

- Node.js
- Python 3
- MySQL 8.0
- Docker Desktop (optional)
- Git

### Option 1: Run Using Docker

Clone the repository:

```bash
git clone https://github.com/Bittu-Kumar089/Carbon-Emission-Reporting-Platform.git

cd Carbon-Emission-Reporting-Platform
```

Create your environment file:

```powershell
Copy-Item .env.example .env
```

Start the application:

```bash
docker-compose up --build
```

Once the containers are running:

| Service | URL |
|---|---|
| Frontend | http://localhost:8080 |
| Backend API | http://localhost:5000/api/health |
| MySQL | localhost:3306 |

### Option 2: Run Without Docker

**Step 1: Set up Python environment**

```bash
python -m venv .venv
```

Windows:

```powershell
.\.venv\Scripts\python.exe -m pip install -r python-analytics/requirements.txt
```

Run the analytics tests:

```powershell
.\.venv\Scripts\python.exe python-analytics/validation/verify_engine.py
```

**Step 2: Start the backend**

Make sure MySQL is running and the database schema and seed data are loaded.

```bash
npm --prefix backend install
npm --prefix backend start
```

**Step 3: Start the frontend**

Open another terminal:

```bash
npm --prefix frontend install
npm --prefix frontend run dev
```

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check backend health |
| GET | `/api/factors` | Get emission factors |
| GET | `/api/records` | Fetch emission records |
| POST | `/api/records` | Create emission records |
| PATCH | `/api/records/:id/override` | Apply emission override |
| DELETE | `/api/records/:id/override` | Revert override |
| GET | `/api/metrics` | Fetch business metrics |
| GET | `/api/analytics/yoy` | Year-over-year analysis |
| GET | `/api/analytics/intensity` | Emission intensity |
| GET | `/api/analytics/hotspots` | Identify emission hotspots |
| GET | `/api/audit-logs` | View audit history |

For complete API details, refer to `docs/api-documentation.md`.

## Testing

Testing was performed at different levels:

- Python analytics: 8 unit tests passed.
- Backend API: 14 integration tests passed.
- Postman: 15 API requests with assertions.
- Docker Compose: Container startup and service connectivity checks.
- Manual browser testing: Record creation, emission overrides, reversion, analytics, and audit history.

## Deployment

The project uses separate deployment environments:

- **Frontend:** Vercel
- **Backend:** Railway
- **Database:** MySQL

The deployment is configured to support automatic deployment from the GitHub `main` branch.

For setup instructions, refer to `docs/deployment-guide.md`.

## Current Limitations

- Authentication and role-based access control are not included.
- Some reporting periods and business metrics are missing from the original dataset.
- Illustrative demo records are used for selected missing periods and are kept separate from company records.
- Some original emission factors and units require further verification.

These limitations are documented to keep the reporting process transparent.

## Future Improvements

- Add user authentication and role-based permissions.
- Introduce downloadable PDF and Excel reports.
- Add more detailed data validation.
- Improve historical emissions forecasting.
- Integrate additional emission factor sources.
- Expand audit and reporting capabilities.

## What I Learned

While developing this project, I got practical experience with:

- Working with real-world Excel datasets.
- Data cleaning and exploratory data analysis.
- Building REST APIs using Express.js.
- Designing relational database schemas.
- Implementing calculations using Python and Pandas.
- Connecting frontend, backend, and database layers.
- Testing APIs and application functionality.
- Containerizing and deploying a full-stack application.

## Author

**Bittu Kumar**

B.Tech Computer Science and Engineering

GitHub: https://github.com/Bittu-Kumar089

---

*Built as a hands-on project to understand how data engineering, analytics, backend development, and frontend visualization can work together to solve a real-world emissions reporting problem.*
