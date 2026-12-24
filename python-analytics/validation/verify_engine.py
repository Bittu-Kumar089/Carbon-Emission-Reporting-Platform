"""Verification suite for Python calculation and analytics engine.

Tests independently hand-calculated values for Scope 1, Scope 2, unit checks,
historical factor date lookup, YoY deltas, intensity, hotspots, monthly fill,
and the stdin/stdout JSON CLI bridge used by the Node.js backend.
"""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

import pandas as pd

ENGINE_DIR = Path(__file__).resolve().parents[1] / "calculations"
sys.path.insert(0, str(ENGINE_DIR))

from engine import (  # noqa: E402
    compute_emission_hotspots,
    compute_emission_intensity,
    compute_monthly_trend,
    compute_yoy_emissions,
    convert_and_calculate,
    evaluate_historical_accuracy,
    select_historical_factor,
)


class TestEmissionEngine(unittest.TestCase):
    def setUp(self) -> None:
        self.factors = [
            {
                "id": 1,
                "scope": "Scope 1",
                "activity_name": "Diesel",
                "activity_unit": "KL",
                "ef_unit": "tCO2e/KL",
                "co2e_factor": 2.68,
                "factor_version": 1,
                "valid_from": "2022-01-01",
                "valid_to": "2023-12-31",
                "source_name": "IPCC 2006 v1",
                "is_active": 0,
            },
            {
                "id": 2,
                "scope": "Scope 1",
                "activity_name": "Diesel",
                "activity_unit": "KL",
                "ef_unit": "tCO2e/KL",
                "co2e_factor": 2.695,
                "factor_version": 2,
                "valid_from": "2024-01-01",
                "valid_to": None,
                "source_name": "IPCC 2006 v2",
                "is_active": 1,
            },
            {
                "id": 3,
                "scope": "Scope 2",
                "activity_name": "Grid Electricity",
                "activity_unit": "kWh",
                "ef_unit": "kgCO2e/kWh",
                "co2e_factor": 0.79,
                "factor_version": 2,
                "valid_from": "2023-01-01",
                "valid_to": "2023-12-31",
                "source_name": "CEA 2023",
                "is_active": 0,
            },
            {
                "id": 4,
                "scope": "Scope 2",
                "activity_name": "Grid Electricity",
                "activity_unit": "kWh",
                "ef_unit": "kgCO2e/kWh",
                "co2e_factor": 0.716,
                "factor_version": 3,
                "valid_from": "2024-01-01",
                "valid_to": None,
                "source_name": "CEA 2024",
                "is_active": 1,
            },
        ]

    def test_scope1_diesel_exact_kl(self) -> None:
        # 100 KL * 2.695 tCO2e/KL = 269.5 tCO2e = 269,500 kgCO2e
        res = convert_and_calculate(100, "KL", 2.695, "tCO2e/KL")
        self.assertAlmostEqual(res["calculated_emission_tco2e"], 269.5, places=6)
        self.assertAlmostEqual(res["calculated_emission_kgco2e"], 269500.0, places=4)
        self.assertEqual(res["unit_match_status"], "exact_match")

    def test_scope1_natural_gas_knm3_to_nm3_conversion(self) -> None:
        # 5 kNm3 = 5,000 Nm3 * 2.02 kgCO2e/Nm3 = 10,100 kgCO2e = 10.1 tCO2e
        res = convert_and_calculate(5, "kNm3", 2.02, "kgCO2e/Nm3")
        self.assertAlmostEqual(res["calculated_emission_kgco2e"], 10100.0, places=4)
        self.assertAlmostEqual(res["calculated_emission_tco2e"], 10.1, places=6)
        self.assertEqual(res["unit_match_status"], "converted_match")

    def test_scope2_electricity_no_1000x_error(self) -> None:
        # 1,200,000 kWh * 0.79 kgCO2e/kWh = 948,000 kgCO2e = 948.0 tCO2e
        res = convert_and_calculate(1_200_000, "kWh", 0.79, "kgCO2e/kWh")
        self.assertAlmostEqual(res["calculated_emission_kgco2e"], 948000.0, places=4)
        self.assertAlmostEqual(res["calculated_emission_tco2e"], 948.0, places=6)

    def test_incompatible_units_rejected(self) -> None:
        with self.assertRaises(ValueError):
            convert_and_calculate(100, "tonnes", 2.849, "tCO2e/KL")

    def test_historical_factor_selection(self) -> None:
        df = pd.DataFrame(self.factors)
        f2023 = select_historical_factor(df, "Scope 2", "Grid Electricity", "kWh", "2023-06-15")
        f2024 = select_historical_factor(df, "Scope 2", "Grid Electricity", "kWh", "2024-06-15")
        self.assertIsNotNone(f2023)
        self.assertIsNotNone(f2024)
        self.assertEqual(f2023["factor_version"], 2)
        self.assertAlmostEqual(f2023["co2e_factor"], 0.79)
        self.assertEqual(f2024["factor_version"], 3)
        self.assertAlmostEqual(f2024["co2e_factor"], 0.716)

    def test_historical_accuracy_variance(self) -> None:
        # 2023 Grid Electricity: 1,200,000 kWh
        # Accurate (2023 EF = 0.79): 948.0 tCO2e
        # Naive latest (2024 EF = 0.716): 859.2 tCO2e
        # Avoided variance: 859.2 - 948.0 = -88.8 tCO2e
        recs = [
            {
                "id": 10,
                "scope": "Scope 2",
                "activity_name": "Grid Electricity",
                "activity_date": "2023-06-15",
                "activity_quantity": 1_200_000,
                "activity_unit": "kWh",
                "factor_value_used": 0.79,
            }
        ]
        audit = evaluate_historical_accuracy(recs, self.factors)
        self.assertEqual(audit["records_checked"], 1)
        self.assertEqual(audit["records_where_latest_differs"], 1)
        self.assertAlmostEqual(audit["comparisons"][0]["accurate_tco2e"], 948.0, places=4)
        self.assertAlmostEqual(audit["comparisons"][0]["naive_latest_tco2e"], 859.2, places=4)
        self.assertAlmostEqual(audit["comparisons"][0]["avoided_variance_tco2e"], -88.8, places=4)

    def test_yoy_intensity_hotspots_monthly(self) -> None:
        records = [
            {"scope": "Scope 1", "activity_name": "Diesel", "activity_date": "2023-03-15", "reporting_year": 2023, "reporting_quarter": "Q1", "effective_emission_tco2e": 1000.0},
            {"scope": "Scope 2", "activity_name": "Grid Electricity", "activity_date": "2023-06-15", "reporting_year": 2023, "reporting_quarter": "Q2", "effective_emission_tco2e": 500.0},
            {"scope": "Scope 1", "activity_name": "Diesel", "activity_date": "2024-03-15", "reporting_year": 2024, "reporting_quarter": "Q1", "effective_emission_tco2e": 900.0},
            {"scope": "Scope 2", "activity_name": "Grid Electricity", "activity_date": "2024-06-15", "reporting_year": 2024, "reporting_quarter": "Q2", "effective_emission_tco2e": 300.0},
        ]
        metrics = [
            {"reporting_year": 2024, "reporting_quarter": "Q1", "metric_name": "Tons of Steel Produced", "metric_value": 1000.0, "unit": "tonnes"},
            {"reporting_year": 2024, "reporting_quarter": "Q2", "metric_name": "Tons of Steel Produced", "metric_value": 1000.0, "unit": "tonnes"},
        ]

        yoy = compute_yoy_emissions(records, current_year=2024, previous_year=2023)
        self.assertAlmostEqual(yoy["previous_total_tco2e"], 1500.0)
        self.assertAlmostEqual(yoy["current_total_tco2e"], 1200.0)
        self.assertAlmostEqual(yoy["change_pct"], -20.0)

        intensity = compute_emission_intensity(records, metrics, year=2024)
        # 1,200 tCO2e = 1,200,000 kgCO2e / 2,000 tonnes = 600 kgCO2e/tonne
        self.assertAlmostEqual(intensity["kgco2e_per_unit"], 600.0)
        self.assertAlmostEqual(intensity["tco2e_per_unit"], 0.6)

        hotspots = compute_emission_hotspots(records, year=2024)
        self.assertEqual(hotspots["hotspots"][0]["source"], "Diesel")
        self.assertAlmostEqual(hotspots["hotspots"][0]["share_pct"], 75.0)
        self.assertAlmostEqual(sum(h["share_pct"] for h in hotspots["hotspots"]), 100.0)

        monthly = compute_monthly_trend(records, year=2024)
        self.assertEqual(len(monthly["monthly"]), 12)
        self.assertAlmostEqual(monthly["monthly"][2]["total_tco2e"], 900.0)

    def test_cli_json_bridge(self) -> None:
        proc = subprocess.run(
            [sys.executable, str(ENGINE_DIR / "engine.py")],
            input=json.dumps({
                "action": "calculate",
                "quantity": 500,
                "activity_unit": "liters",
                "factor_value": 2.695,
                "ef_unit": "kgCO2e/liter",
            }),
            text=True,
            capture_output=True,
            check=True,
        )
        out = json.loads(proc.stdout)
        # 500 liters * 2.695 kgCO2e/liter = 1,347.5 kgCO2e = 1.3475 tCO2e
        self.assertAlmostEqual(out["calculated_emission_kgco2e"], 1347.5, places=4)
        self.assertAlmostEqual(out["calculated_emission_tco2e"], 1.3475, places=6)


if __name__ == "__main__":
    unittest.main(verbosity=2)
