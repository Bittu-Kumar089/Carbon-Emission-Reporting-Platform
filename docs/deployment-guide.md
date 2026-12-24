# Deployment Guide — CarbonTrack AI

## Why Three Services?

Vercel excels at hosting static React/Vite SPAs, not persistent Express servers spawning Python (`pandas`/`numpy`) alongside a stateful MySQL 8.0 connection pool. Therefore, production uses a clean three-service split:

1. **Database:** Hosted **MySQL 8.0** (e.g., Aiven for MySQL or Railway MySQL)
2. **Backend API:** Persistent Docker service running **Node.js + Express + Python 3** (e.g., Render via `render.yaml`, or Railway)
3. **Frontend UI:** Static **React + Vite** app hosted on **Vercel** (`frontend/vercel.json`)

> Replace placeholders (`<...>`) with your actual provisioned URLs after deployment. Never commit real credentials or secrets to GitHub.

---

## Step 1 — Provision Hosted MySQL 8.0 & Load Schema/Seeds

1. Create a MySQL 8.0 instance on **Aiven** or **Railway** and copy:
   - Host, Port, Database Name, Username, Password (TLS enabled)
2. Load schema and seed files in exact order:
   ```powershell
   $files = @(
     "database\schema.sql",
     "database\seed\01_emission_factors.sql",
     "database\seed\02_facilities_and_metrics.sql",
     "database\seed\03_company_records.sql",
     "database\seed\04_demo_records.sql"
   )
   foreach ($f in $files) {
     Get-Content -Raw -Encoding UTF8 $f | mysql -h <MYSQL_HOST> -P <MYSQL_PORT> -u <MYSQL_USER> -p --ssl-mode=REQUIRED <MYSQL_DATABASE>
   }
   ```
   *(If your provider gives a database named something other than `carbontrack`, remove/update the `CREATE DATABASE` / `USE carbontrack;` lines before importing.)*

---

## Step 2 — Deploy Backend API (Render Docker Web Service)

1. Push this repository to GitHub (already done).
2. In **Render** → **New** → **Blueprint** (or **Web Service** using Docker):
   - Repository: `Bittu-Kumar089/Carbon-Emission-Reporting-Platform`
   - Dockerfile path: `backend/Dockerfile`
   - Docker build context: `.` (repository root)
   - Health check path: `/api/health`
3. Set environment variables in Render Dashboard:
   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PORT` | `5000` |
   | `PYTHON_BIN` | `python3` |
   | `MYSQL_SSL` | `true` |
   | `MYSQL_HOST` | `<hosted-mysql-host>` |
   | `MYSQL_PORT` | `<hosted-mysql-port>` |
   | `MYSQL_DATABASE` | `<hosted-mysql-db>` |
   | `MYSQL_USER` | `<hosted-mysql-user>` |
   | `MYSQL_PASSWORD` | `<hosted-mysql-password>` |
   | `CORS_ORIGIN` | `https://<your-frontend>.vercel.app` |
4. Verify once deployed:
   ```powershell
   Invoke-RestMethod "https://<your-backend-url>/api/health"
   ```
   Expected: `{"status":"ok","database":"connected","python_engine":"ready"}`.

---

## Step 3 — Deploy Frontend (Vercel)

1. In **Vercel** → **Add New Project** → import `Bittu-Kumar089/Carbon-Emission-Reporting-Platform`.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add environment variable:
   - `VITE_API_BASE_URL` = `https://<your-backend-url>/api`
4. Deploy!
5. After Vercel assigns your live URL (`https://<your-app>.vercel.app`), update `CORS_ORIGIN` on Render/Railway to match that exact origin (without trailing slash) and redeploy the backend if needed.

---

## Step 4 — Post-Deployment Checklist

- [ ] `GET https://<your-backend-url>/api/health` returns `database: connected` and `python_engine: ready`
- [ ] Frontend Dashboard loads all 4 charts with live MySQL + Python data (no CORS errors)
- [ ] Submit Data form previews historical factors (`2023-06-15` vs `2024-06-15`)
- [ ] Manual override persists and appears in Audit Log
- [ ] Live URLs added to `README.md` (no placeholders or fake links)
