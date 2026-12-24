-- Seed 01: Versioned Emission Factors (including expired 2022/2023 versions and 2024-2026 active versions)
-- Note on provenance:
--   - 'reference_standard': illustrative values aligned with standard IPCC / CEA India units (kgCO2e/unit or tCO2e/unit)
--     to support clean Scope 1 & Scope 2 calculations and historical accuracy demonstrations.
--   - 'demo_illustrative': synthetic historical version steps created solely to demonstrate date-bounded factor lookup.
--   - 'company_raw': values observed directly in the company Excel workbook (flagged where unit labels need review).

USE carbontrack;

INSERT INTO emission_factors (
  scope, category, activity_name, activity_unit, ef_unit,
  co2e_factor, factor_version, valid_from, valid_to,
  source_name, data_source, is_active, notes
) VALUES
-- ---------------------------------------------------------------------------
-- SCOPE 1 — Versioned Standard Fuel Factors (tCO2e per unit shown)
-- ---------------------------------------------------------------------------
-- Diesel (KL): 2022-2023 expired v1, 2024+ active v2
('Scope 1', 'Stationary Combustion', 'Diesel', 'KL', 'tCO2e/KL', 2.68000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor retained to demonstrate date-based lookup.'),
('Scope 1', 'Stationary Combustion', 'Diesel', 'KL', 'tCO2e/KL', 2.69500000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for Diesel combustion in kiloliters (KL).'),

-- Diesel (liters) — matches assignment brief example ("Liters of Diesel")
('Scope 1', 'Mobile Combustion', 'Diesel', 'liters', 'kgCO2e/liter', 2.68000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor (kgCO2e per liter of diesel).'),
('Scope 1', 'Mobile Combustion', 'Diesel', 'liters', 'kgCO2e/liter', 2.69500000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor (kgCO2e per liter of diesel).'),

-- Natural Gas (Nm3 & kNm3)
('Scope 1', 'Stationary Combustion', 'Natural Gas', 'Nm3', 'kgCO2e/Nm3', 1.98000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor per Nm3.'),
('Scope 1', 'Stationary Combustion', 'Natural Gas', 'Nm3', 'kgCO2e/Nm3', 2.02000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor per Nm3.'),
('Scope 1', 'Stationary Combustion', 'Natural Gas', 'kNm3', 'tCO2e/kNm3', 1.98000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, '1 kNm3 = 1,000 Nm3; 1.98 kgCO2e/Nm3 = 1.98 tCO2e/kNm3.'),
('Scope 1', 'Stationary Combustion', 'Natural Gas', 'kNm3', 'tCO2e/kNm3', 2.02000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor per thousand Nm3 (tCO2e/kNm3).'),

-- Coal & Process Fuels (tonnes)
('Scope 1', 'Stationary Combustion', 'Anthracite Coal', 'tonnes', 'tCO2e/t', 2.86000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor for Anthracite Coal.'),
('Scope 1', 'Stationary Combustion', 'Anthracite Coal', 'tonnes', 'tCO2e/t', 2.89000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for Anthracite Coal (tonnes).'),

('Scope 1', 'Stationary Combustion', 'Bituminous Coal', 'tonnes', 'tCO2e/t', 2.42000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor for Bituminous Coal.'),
('Scope 1', 'Stationary Combustion', 'Bituminous Coal', 'tonnes', 'tCO2e/t', 2.46000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for Bituminous Coal (tonnes).'),

('Scope 1', 'Stationary Combustion', 'LPG', 'tonnes', 'tCO2e/t', 2.98000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor for LPG.'),
('Scope 1', 'Stationary Combustion', 'LPG', 'tonnes', 'tCO2e/t', 3.00000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for LPG (tonnes).'),

('Scope 1', 'Stationary Combustion', 'Fuel Oil', 'KL', 'tCO2e/KL', 2.96000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor for Fuel Oil.'),
('Scope 1', 'Stationary Combustion', 'Fuel Oil', 'KL', 'tCO2e/KL', 3.01000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for Fuel Oil (KL).'),

('Scope 1', 'Process Emissions', 'Limestone', 'tonnes', 'tCO2e/t', 0.44000000, 1, '2022-01-01', NULL, 'IPCC 2006 Calcination Factor (CaCO3)', 'reference_standard', 1, 'Stoichiometric calcination factor for pure limestone (~0.44 tCO2/t).'),

('Scope 1', 'Mobile Combustion', 'Petrol', 'liters', 'kgCO2e/liter', 2.31000000, 1, '2022-01-01', '2023-12-31', 'IPCC 2006 / Illustrative 2022-2023 Version', 'demo_illustrative', 0, 'Expired historical factor for Petrol.'),
('Scope 1', 'Mobile Combustion', 'Petrol', 'liters', 'kgCO2e/liter', 2.33000000, 2, '2024-01-01', NULL, 'IPCC 2006 / Standard Reference (updated 2024)', 'reference_standard', 1, 'Active factor for Petrol.'),

('Scope 1', 'Stationary Combustion', 'Kerosene', 'KL', 'tCO2e/KL', 2.52000000, 1, '2022-01-01', NULL, 'IPCC 2006 / Standard Reference', 'reference_standard', 1, 'Active factor for Kerosene (KL).'),

-- ---------------------------------------------------------------------------
-- SCOPE 2 — Versioned Grid & Steam Factors (explicitly kgCO2e/kWh, NOT tCO2/kWh)
-- ---------------------------------------------------------------------------
('Scope 2', 'Purchased Electricity', 'Grid Electricity', 'kWh', 'kgCO2e/kWh', 0.82000000, 1, '2022-01-01', '2022-12-31', 'CEA India CO2 Baseline (Illustrative 2022 v1)', 'demo_illustrative', 0, 'Expired 2022 grid intensity factor (0.82 kgCO2e/kWh = 0.82 tCO2e/MWh).'),
('Scope 2', 'Purchased Electricity', 'Grid Electricity', 'kWh', 'kgCO2e/kWh', 0.79000000, 2, '2023-01-01', '2023-12-31', 'CEA India CO2 Baseline (Illustrative 2023 v2)', 'demo_illustrative', 0, 'Expired 2023 grid intensity factor (0.79 kgCO2e/kWh).'),
('Scope 2', 'Purchased Electricity', 'Grid Electricity', 'kWh', 'kgCO2e/kWh', 0.71600000, 3, '2024-01-01', NULL, 'CEA India CO2 Baseline (v20 Reference)', 'reference_standard', 1, 'Active grid electricity factor in kgCO2e/kWh (prevents 1000x unit error).'),

('Scope 2', 'Purchased Electricity', 'Purchased Electricity', 'kWh', 'kgCO2e/kWh', 0.80000000, 1, '2023-01-01', '2023-12-31', 'Company Workbook Scope 2 (unit corrected to kgCO2e/kWh)', 'company_raw', 0, 'Workbook col F = 0.80 matches col Q = 800 tCO2/MWh => kgCO2e/kWh.'),
('Scope 2', 'Purchased Electricity', 'Purchased Electricity', 'kWh', 'kgCO2e/kWh', 0.80000000, 2, '2024-01-01', NULL, 'Company Workbook Scope 2 (unit corrected to kgCO2e/kWh)', 'company_raw', 1, 'Active version aligned with workbook 2024 assumption.'),

('Scope 2', 'Purchased Electricity', 'Solar Electricity', 'kWh', 'kgCO2e/kWh', 0.00000000, 1, '2022-01-01', NULL, 'GHG Protocol Scope 2 (Zero operational emissions)', 'reference_standard', 1, 'Zero operational Scope 2 emissions for verified solar PPA/captive power.'),

('Scope 2', 'Imported Steam', 'Imported Steam', 'GJ', 'tCO2e/GJ', 0.20000000, 1, '2023-01-01', NULL, 'Company Workbook Scope 2 (GJ steam)', 'company_raw', 1, 'Matches Scope 2 workbook rows for Utilities imported steam (verify with supplier).'),

-- ---------------------------------------------------------------------------
-- SCOPE 3 — Reference Factors preserving high precision (DECIMAL(16,8))
-- ---------------------------------------------------------------------------
('Scope 3', 'Purchased Goods and Services', 'Iron Ore', 'tonnes', 'tCO2e/t', 0.12000000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Exact factor from Scope 3 sheet.'),
('Scope 3', 'Purchased Goods and Services', 'DRI (from supplier)', 'tonnes', 'tCO2e/t', 0.25000000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Exact factor from Scope 3 sheet.'),
('Scope 3', 'Business Travel', 'Air Travel', 'km', 'tCO2e/km', 0.00018000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Stored with 8 decimals; Excel displayed 0.00 due to formatting.'),
('Scope 3', 'Employee Commuting', 'Bus/Car Travel', 'km', 'tCO2e/km', 0.00012000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Stored with 8 decimals; Excel displayed 0.00 due to formatting.'),
('Scope 3', 'Upstream Transportation and Distribution', 'Inbound logistics', 'tonne-km', 'tCO2e/tonne-km', 0.00005000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Stored with 8 decimals; Excel displayed 0.00 due to formatting.'),
('Scope 3', 'Downstream Transportation and Distribution', 'Outbound logistics', 'tonne-km', 'tCO2e/tonne-km', 0.00006000, 1, '2024-01-01', NULL, 'GHG Protocol Scope 3 Eval Tool (Company Workbook)', 'company_raw', 1, 'Stored with 8 decimals; Excel displayed 0.00 due to formatting.')
ON DUPLICATE KEY UPDATE
  updated_at = CURRENT_TIMESTAMP;
