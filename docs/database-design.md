# Database Design — CarbonTrack AI (MySQL 8.0)

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    facilities ||--o{ emission_records : "occurs at"
    facilities ||--o{ business_metrics : "measured at"
    emission_factors ||--o{ emission_records : "applied on activity_date"
    emission_records ||--o{ audit_logs : "tracks overrides"

    facilities {
        int id PK
        varchar name UK
        varchar code UK
        varchar city
        varchar country
        varchar facility_type
        tinyint is_active
    }

    emission_factors {
        int id PK
        enum scope
        varchar category
        varchar activity_name
        varchar activity_unit
        varchar ef_unit
        decimal co2e_factor "DECIMAL(16,8)"
        int factor_version
        date valid_from
        date valid_to "NULL = active"
        varchar source_name
        enum data_source
        tinyint is_active
    }

    business_metrics {
        int id PK
        int facility_id FK
        date metric_date
        smallint reporting_year
        enum reporting_quarter
        varchar metric_name
        decimal metric_value "DECIMAL(18,4)"
        varchar unit
        enum data_source
    }

    emission_records {
        int id PK
        int facility_id FK
        int emission_factor_id FK
        enum scope
        varchar section_or_category
        varchar activity_name
        date activity_date
        smallint reporting_year
        enum reporting_quarter
        decimal activity_quantity
        varchar activity_unit
        decimal factor_value_used "Snapshot"
        varchar factor_unit_used
        decimal calculated_emission_kgco2e
        decimal calculated_emission_tco2e
        decimal override_emission_tco2e "Nullable"
        decimal effective_emission_tco2e "GENERATED STORED"
        tinyint is_overridden
        enum data_source "company_raw | user_entry | demo_illustrative"
        varchar source_sheet
        int source_row
        varchar unit_match_status
        tinyint year_assumed
        varchar quality_flags
    }

    audit_logs {
        bigint id PK
        int emission_record_id FK
        enum entity_type
        int entity_id
        enum action_type
        varchar field_changed
        decimal old_emission_tco2e
        decimal new_emission_tco2e
        varchar changed_by
        text reason
        timestamp changed_at
    }

    data_quality_issues {
        int id PK
        varchar sheet_name
        int source_row
        varchar issue_type
        enum severity
        text detail
        text recommended_action
        enum status
    }
```

## 2. How Phase 1 Audit Findings Shaped This Schema

| Phase 1 Finding | Schema Design Response |
|---|---|
| `42` Scope 3 rows have `EF < 0.005` truncated to `0.00` by Excel display formatting | `co2e_factor` and `factor_value_used` use **`DECIMAL(16, 8)`** so precision is never lost. |
| Scope 2 `kWh` rows had a **1,000×** unit-label error (`kgCO2/kWh` labeled `tCO2/unit`) | Explicit `activity_unit`, `ef_unit`, and `unit_match_status` columns enforce transparent unit handling. |
| Scope 1 (`Q1`–`Q2`) and Scope 2 (`Q1`–`Q3`) lack a reporting year | `year_assumed` boolean flags rows whose year (`2024`) was inferred from Scope 3. |
| Assignment requires **historical accuracy** (valid factor on `activity_date`) | `emission_factors` stores `factor_version`, `valid_from`, and `valid_to` with composite index `idx_ef_lookup`. |
| Original calculated results must **never be overwritten** by manual overrides | `calculated_emission_tco2e` is preserved untouched; `override_emission_tco2e` is separate; `effective_emission_tco2e` is a `GENERATED STORED` column (`COALESCE(override, calculated)`). |
| Company records must never mix silently with illustrative/demo data | Mandatory `data_source ENUM('company_raw', 'user_entry', 'demo_illustrative')` on `emission_records`, `business_metrics`, and `emission_factors`. |
| All 136 Phase 1 anomalies should stay visible to analysts | Persisted in `data_quality_issues` with `sheet_name`, `source_row`, `severity`, and `recommended_action`. |

## 3. Historical Emission Factor Lookup Query

To resolve the emission factor valid on a given `activity_date` (e.g., `2023-06-15` for `Grid Electricity` in `kWh`):

```sql
SELECT id, factor_version, co2e_factor, ef_unit, valid_from, valid_to, source_name
FROM emission_factors
WHERE scope = 'Scope 2'
  AND activity_name = 'Grid Electricity'
  AND activity_unit = 'kWh'
  AND valid_from <= '2023-06-15'
  AND (valid_to IS NULL OR valid_to >= '2023-06-15')
ORDER BY valid_from DESC, factor_version DESC
LIMIT 1;
```

- For `2023-06-15`, this returns **v2 (`0.79000000 kgCO2e/kWh`, expired `2023-12-31`)**.
- For `2024-06-15`, this returns **v3 (`0.71600000 kgCO2e/kWh`, currently active)**.

## 4. Seed File Loading Order

1. `database/schema.sql` — creates database, tables, constraints, indexes, and reporting views.
2. `database/seed/01_emission_factors.sql` — versioned historical + active emission factors.
3. `database/seed/02_facilities_and_metrics.sql` — `Central Steel Plant` and illustrative 2023–2024 business metrics.
4. `database/seed/03_company_records.sql` — all 261 untouched `company_raw` rows + 136 `data_quality_issues` (generated by `generate_company_seed.py`).
5. `database/seed/04_demo_records.sql` — 40 `demo_illustrative` rows (2023 baseline + missing 2024 months) + 1 sample manual override audit log.
