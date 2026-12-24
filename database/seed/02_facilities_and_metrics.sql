-- Seed 02: Facilities and Illustrative Business Metrics (2023-2024)
-- Company Excel workbook does not include production volume or headcount,
-- so business metrics are explicitly labeled 'demo_illustrative' to power Emission Intensity APIs.

USE carbontrack;

INSERT INTO facilities (name, code, city, country, facility_type)
VALUES
  ('Central Steel Plant', 'CSP-01', 'Jamshedpur', 'India', 'Integrated Steel Plant')
ON DUPLICATE KEY UPDATE
  city = VALUES(city);

INSERT INTO business_metrics (
  facility_id, metric_date, reporting_year, reporting_quarter,
  metric_name, metric_value, unit, data_source, notes
) VALUES
  -- 2023 Production & Headcount (demo_illustrative)
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2023-03-31', 2023, 'Q1', 'Tons of Steel Produced', 52000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume for YoY intensity comparison.'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2023-06-30', 2023, 'Q2', 'Tons of Steel Produced', 54000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume for YoY intensity comparison.'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2023-09-30', 2023, 'Q3', 'Tons of Steel Produced', 51500.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume for YoY intensity comparison.'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2023-12-31', 2023, 'Q4', 'Tons of Steel Produced', 55000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume for YoY intensity comparison.'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2023-12-31', 2023, 'Q4', 'Employees', 1200.0000, 'employees', 'demo_illustrative', 'Illustrative year-end headcount for kgCO2e/employee intensity.'),

  -- 2024 Production & Headcount (demo_illustrative)
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2024-03-31', 2024, 'Q1', 'Tons of Steel Produced', 56000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume (not from company workbook).'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2024-06-30', 2024, 'Q2', 'Tons of Steel Produced', 58500.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume (not from company workbook).'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2024-09-30', 2024, 'Q3', 'Tons of Steel Produced', 57000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume (not from company workbook).'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2024-12-31', 2024, 'Q4', 'Tons of Steel Produced', 61000.0000, 'tonnes', 'demo_illustrative', 'Illustrative quarterly production volume (not from company workbook).'),
  ((SELECT id FROM facilities WHERE code = 'CSP-01'), '2024-12-31', 2024, 'Q4', 'Employees', 1250.0000, 'employees', 'demo_illustrative', 'Illustrative year-end headcount for kgCO2e/employee intensity.');
