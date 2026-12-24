# API Reference

Local base URL: `http://localhost:5000/api`

Analytics endpoints default to `data_source=clean` (`demo_illustrative` + `user_entry`) so raw workbook rows with unit mismatches (`company_raw`) don't skew the dashboard by default. Pass `?data_source=company_raw` or `?data_source=all` when you want to inspect the raw Excel rows.

## Health
- `GET /api/health` - checks MySQL connection and runs a quick calculation through Python.

## Emission Factors
- `GET /api/factors` - list versioned factors (`?scope=Scope 1&include_expired=true`).
- `GET /api/factors/lookup` - fetch the factor valid on a given date:
  ```
  GET /api/factors/lookup?scope=Scope%202&activity_name=Grid%20Electricity&activity_unit=kWh&activity_date=2023-06-15
  ```

## Records and Overrides
- `GET /api/records` - filterable list (`scope`, `year`, `data_source`, `unit_match_status`, `search`, `limit`, `offset`).
- `GET /api/records/:id` - one record plus its `audit_logs`.
- `POST /api/records` - creates a Scope 1/2/3 record using the factor valid on `activity_date`, calculates emissions in Python, and logs a `CREATE` audit row in one transaction.
  ```json
  {
    "scope": "Scope 1",
    "section_or_category": "Pellet Plant",
    "activity_name": "Diesel",
    "activity_date": "2023-06-15",
    "activity_quantity": 100,
    "activity_unit": "KL",
    "notes": "June diesel log",
    "created_by": "analyst"
  }
  ```
- `PATCH /api/records/:id/override` - sets `override_emission_tco2e` without touching `calculated_emission_tco2e`, and writes a `MANUAL_OVERRIDE` entry to `audit_logs`.
  ```json
  {
    "override_emission_tco2e": 275.0,
    "reason": "Updated after checking fuel meter log",
    "changed_by": "senior_analyst"
  }
  ```
- `DELETE /api/records/:id/override` - clears the override and logs `REVERT_OVERRIDE`.

## Business Metrics
- `GET /api/metrics` - list metrics (`year`, `metric_name`, `data_source`).
- `POST /api/metrics` - add a metric row:
  ```json
  {
    "metric_date": "2024-12-31",
    "metric_name": "Tons of Steel Produced",
    "metric_value": 50000,
    "unit": "tonnes",
    "changed_by": "analyst"
  }
  ```

## Analytics (Python Pandas / NumPy)
- `GET /api/analytics/yoy?current_year=2024&previous_year=2023&scopes=Scope%201,Scope%202`
- `GET /api/analytics/intensity?year=2024&metric_name=Tons%20of%20Steel%20Produced`
- `GET /api/analytics/hotspots?year=2024&scope=All&top_n=8`
- `GET /api/analytics/monthly?year=2024&scopes=Scope%201,Scope%202`
- `GET /api/analytics/historical-accuracy` - compares each row's date-valid factor against using the latest active factor.

## Audit Logs and Data Quality
- `GET /api/audit-logs?action_type=MANUAL_OVERRIDE&limit=50`
- `GET /api/quality-issues?sheet=Scope%201&severity=high`
