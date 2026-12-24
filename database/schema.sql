-- CarbonTrack AI — MySQL 8.0+ Database Schema
-- Milestone 1: Normalized, versioned schema supporting GHG Protocol Scope 1, 2, 3,
-- historical emission factor validity, manual override auditing, and data provenance.

CREATE DATABASE IF NOT EXISTS carbontrack
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE carbontrack;

-- ---------------------------------------------------------------------------
-- 1. Facilities (plant / location dimension)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facilities (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(32) NOT NULL,
  city VARCHAR(80) DEFAULT NULL,
  country VARCHAR(80) NOT NULL DEFAULT 'India',
  facility_type VARCHAR(80) DEFAULT 'Steel Manufacturing',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_facilities_name (name),
  UNIQUE KEY uq_facilities_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. Versioned Emission Factors (with historical validity windows)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emission_factors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  scope ENUM('Scope 1', 'Scope 2', 'Scope 3') NOT NULL,
  category VARCHAR(120) NOT NULL,
  activity_name VARCHAR(150) NOT NULL,
  activity_unit VARCHAR(40) NOT NULL,
  ef_unit VARCHAR(50) NOT NULL,
  -- DECIMAL(16, 8) avoids Excel's '0.00' display truncation on small Scope 3 factors
  co2e_factor DECIMAL(16, 8) NOT NULL,
  factor_version INT UNSIGNED NOT NULL DEFAULT 1,
  valid_from DATE NOT NULL,
  valid_to DATE DEFAULT NULL,
  source_name VARCHAR(180) NOT NULL,
  data_source ENUM('company_raw', 'reference_standard', 'demo_illustrative') NOT NULL DEFAULT 'demo_illustrative',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  notes TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_ef_positive CHECK (co2e_factor >= 0),
  CONSTRAINT chk_ef_dates CHECK (valid_to IS NULL OR valid_to >= valid_from),
  UNIQUE KEY uq_ef_version (scope, activity_name, activity_unit, factor_version, valid_from),
  INDEX idx_ef_lookup (scope, activity_name, activity_unit, valid_from, valid_to)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 3. Business Metrics (denominator for Emission Intensity KPIs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS business_metrics (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id INT UNSIGNED DEFAULT NULL,
  metric_date DATE NOT NULL,
  reporting_year SMALLINT UNSIGNED NOT NULL,
  reporting_quarter ENUM('Q1', 'Q2', 'Q3', 'Q4') DEFAULT NULL,
  metric_name VARCHAR(120) NOT NULL,
  metric_value DECIMAL(18, 4) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  data_source ENUM('company_raw', 'user_entry', 'demo_illustrative') NOT NULL DEFAULT 'user_entry',
  notes VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bm_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT chk_bm_value CHECK (metric_value > 0),
  INDEX idx_bm_period (reporting_year, metric_name, metric_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 4. Emission Records (Scope 1, 2, 3 activity & calculated emissions)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emission_records (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  facility_id INT UNSIGNED DEFAULT NULL,
  emission_factor_id INT UNSIGNED DEFAULT NULL,
  scope ENUM('Scope 1', 'Scope 2', 'Scope 3') NOT NULL,
  section_or_category VARCHAR(120) NOT NULL,
  activity_name VARCHAR(180) NOT NULL,
  activity_date DATE NOT NULL,
  reporting_year SMALLINT UNSIGNED NOT NULL,
  reporting_quarter ENUM('Q1', 'Q2', 'Q3', 'Q4') NOT NULL,
  activity_quantity DECIMAL(20, 4) NOT NULL,
  activity_unit VARCHAR(40) NOT NULL,
  -- Snapshot of the emission factor applied on activity_date (reproducibility)
  factor_value_used DECIMAL(16, 8) NOT NULL,
  factor_unit_used VARCHAR(50) NOT NULL,
  -- Calculated value (stored in both kgCO2e and tCO2e for GHG Protocol compatibility)
  calculated_emission_kgco2e DECIMAL(24, 4) NOT NULL,
  calculated_emission_tco2e DECIMAL(22, 6) NOT NULL,
  -- Optional manual override (original calculated value is NEVER overwritten)
  override_emission_tco2e DECIMAL(22, 6) DEFAULT NULL,
  effective_emission_tco2e DECIMAL(22, 6) GENERATED ALWAYS AS (
    COALESCE(override_emission_tco2e, calculated_emission_tco2e)
  ) STORED,
  is_overridden TINYINT(1) NOT NULL DEFAULT 0,
  override_reason VARCHAR(255) DEFAULT NULL,
  -- Optional technical attributes from workbook
  scope_direction ENUM('Direct', 'Indirect', 'Upstream', 'Downstream') NOT NULL,
  supplier_or_vendor VARCHAR(150) DEFAULT NULL,
  transport_mode VARCHAR(40) DEFAULT NULL,
  renewable_share_pct DECIMAL(5, 2) DEFAULT NULL,
  carbon_content_pct DECIMAL(5, 2) DEFAULT NULL,
  combustion_efficiency_pct DECIMAL(5, 2) DEFAULT NULL,
  uncertainty_pct DECIMAL(5, 2) DEFAULT NULL,
  -- Provenance & data quality metadata (strictly separates company vs demo data)
  data_source ENUM('company_raw', 'user_entry', 'demo_illustrative') NOT NULL,
  source_sheet VARCHAR(40) DEFAULT NULL,
  source_row INT UNSIGNED DEFAULT NULL,
  unit_match_status VARCHAR(40) NOT NULL DEFAULT 'exact_match',
  year_assumed TINYINT(1) NOT NULL DEFAULT 0,
  quality_flags VARCHAR(255) DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  created_by VARCHAR(80) NOT NULL DEFAULT 'system_seed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_er_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL,
  CONSTRAINT fk_er_factor FOREIGN KEY (emission_factor_id) REFERENCES emission_factors(id) ON DELETE SET NULL,
  CONSTRAINT chk_er_qty CHECK (activity_quantity >= 0),
  CONSTRAINT chk_er_factor CHECK (factor_value_used >= 0),
  CONSTRAINT chk_er_override CHECK (override_emission_tco2e IS NULL OR override_emission_tco2e >= 0),
  INDEX idx_er_scope_year (scope, reporting_year, reporting_quarter),
  INDEX idx_er_date (activity_date),
  INDEX idx_er_source (data_source),
  INDEX idx_er_unit_status (unit_match_status),
  INDEX idx_er_activity (activity_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 5. Audit Logs (append-only trail for manual overrides & changes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  emission_record_id INT UNSIGNED DEFAULT NULL,
  entity_type ENUM('emission_record', 'emission_factor', 'business_metric') NOT NULL DEFAULT 'emission_record',
  entity_id INT UNSIGNED NOT NULL,
  action_type ENUM('CREATE', 'MANUAL_OVERRIDE', 'REVERT_OVERRIDE', 'UPDATE', 'DELETE') NOT NULL,
  field_changed VARCHAR(80) DEFAULT NULL,
  old_value VARCHAR(255) DEFAULT NULL,
  new_value VARCHAR(255) DEFAULT NULL,
  old_emission_tco2e DECIMAL(22, 6) DEFAULT NULL,
  new_emission_tco2e DECIMAL(22, 6) DEFAULT NULL,
  changed_by VARCHAR(80) NOT NULL,
  reason TEXT NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_al_record FOREIGN KEY (emission_record_id) REFERENCES emission_records(id) ON DELETE SET NULL,
  INDEX idx_al_record (emission_record_id, changed_at),
  INDEX idx_al_action (action_type, changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 6. Data Quality Issues (persisted from Phase 1 audit)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_quality_issues (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sheet_name VARCHAR(40) NOT NULL,
  source_row INT UNSIGNED NOT NULL DEFAULT 0,
  issue_type VARCHAR(80) NOT NULL,
  severity ENUM('low', 'medium', 'high', 'critical') NOT NULL,
  detail TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  status ENUM('open', 'acknowledged', 'resolved') NOT NULL DEFAULT 'open',
  detected_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dqi_severity (severity, status),
  INDEX idx_dqi_sheet (sheet_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Reporting Views (never mix unverified unit mismatches silently)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_yoy_emissions_by_scope AS
SELECT
  reporting_year,
  scope,
  data_source,
  COUNT(*) AS record_count,
  ROUND(SUM(effective_emission_tco2e), 4) AS total_tco2e,
  ROUND(SUM(effective_emission_tco2e) * 1000, 2) AS total_kgco2e
FROM emission_records
GROUP BY reporting_year, scope, data_source;

CREATE OR REPLACE VIEW v_monthly_emissions AS
SELECT
  DATE_FORMAT(activity_date, '%Y-%m') AS month_key,
  reporting_year,
  scope,
  ROUND(SUM(effective_emission_tco2e), 4) AS total_tco2e,
  COUNT(*) AS record_count
FROM emission_records
GROUP BY DATE_FORMAT(activity_date, '%Y-%m'), reporting_year, scope;

CREATE OR REPLACE VIEW v_emission_hotspots AS
SELECT
  reporting_year,
  scope,
  activity_name AS source_name,
  data_source,
  unit_match_status,
  COUNT(*) AS record_count,
  ROUND(SUM(effective_emission_tco2e), 4) AS total_tco2e
FROM emission_records
GROUP BY reporting_year, scope, activity_name, data_source, unit_match_status;
