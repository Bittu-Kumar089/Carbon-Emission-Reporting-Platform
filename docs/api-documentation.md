# API Documentation — CarbonTrack AI

Base URL (local): `http://localhost:5000/api`

All analytics endpoints default to `data_source=clean` (`demo_illustrative` + `user_entry`) so raw unit-mismatched workbook rows (`company_raw`) are never silently mixed into KPI totals. Pass `?data_source=company_raw` or `?data_source=all` to inspect raw workbook records explicitly.

## Endpoints

### Health
- **`GET /api/health`** — Verifies MySQL connection and Python analytics engine availability.

### Emission Factors
- **`GET /api/factors`** — Lists versioned emission factors (`?scope=Scope 1&include_expired=true`).
- **`GET /api/factors/lookup`** — Resolves the historically valid emission factor on a specific date:
  ```
  GET /api/factors/lookup?scope=Scope%202&activity_name=Grid%20Electricity&activity_unit=kWh&activity_date=2023-06-15
  ```

### Emission Records & Manual Overrides
- **`GET /api/records`** — Paginated, filterable list (`scope`, `year`, `data_source`, `unit_match_status`, `search`, `limit`, `offset`).
- **`GET /api/records/:id`** — Returns a single record plus its `audit_logs` history.
- **`POST /api/records`** — Creates a Scope 1 or Scope 2 record using the emission factor valid on `activity_date`, calculates emissions via Python `engine.py`, and writes a `CREATE` audit log entry inside a MySQL transaction.
  ```json
  {
    "scope": "Scope 1",
    "section_or_category": "Pellet Plant",
    "activity_name": "Diesel",
    "activity_date": "2023-06-15",
    "activity_quantity": 100,
    "activity_unit": "KL",
    "notes": "Historical factor verification test",
    "created_by": "analyst"
  }
  ```
- **`PATCH /api/records/:id/override`** — Manually overrides `effective_emission_tco2e` without overwriting `calculated_emission_tco2e`, appending a `MANUAL_OVERRIDE` entry to `audit_logs`.
  ```json
  {
    "override_emission_tco2e": 275.0,
    "reason": "Reconciled with calibrated fuel flowmeter log",
    "changed_by": "senior_analyst"
  }
  ```
- **`DELETE /api/records/:id/override`** — Reverts an override back to the calculated value and logs `REVERT_OVERRIDE`.

### Business Metrics
- **`GET /api/metrics`** — Lists metrics (`year`, `metric_name`, `data_source`).
- **`POST /api/metrics`** — Adds a business metric:
  ```json
  {
    "metric_date": "2024-12-31",
    "metric_name": "Tons of Steel Produced",
    "metric_value": 50000,
    "unit": "tonnes",
    "changed_by": "analyst"
  }
  ```

### Advanced Analytics (Python Pandas / NumPy)
- **`GET /api/analytics/yoy?current_year=2024&previous_year=2023&scopes=Scope%201,Scope%202`**
- **`GET /api/analytics/intensity?year=2024&metric_name=Tons%20of%20Steel%20Produced`**
- **`GET /api/analytics/hotspots?year=2024&scope=All&top_n=8`**
- **`GET /api/analytics/monthly?year=2024&scopes=Scope%201,Scope%202`**
- **`GET /api/analytics/historical-accuracy`** — Shows exact variance avoided by applying date-valid historical factors vs the latest active factor.

### Audit & Data Quality
- **`GET /api/audit-logs?action_type=MANUAL_OVERRIDE&limit=50`**
- **`GET /api/quality-issues?sheet=Scope%201&severity=high`**
