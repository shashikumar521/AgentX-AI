from __future__ import annotations

import sys
import unittest
from pathlib import Path

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent
for p in (str(TESTS_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.tools.calculator import CalculationError, calculate_expression


class TestCalculator(unittest.TestCase):
    def test_addition_and_subtraction(self) -> None:
        self.assertEqual(calculate_expression("125 + 375 - 50")["value"], 450)

    def test_multiplication_and_division(self) -> None:
        self.assertEqual(calculate_expression("1250 * 48")["value"], 60000)
        self.assertEqual(calculate_expression("987654 * 876543")["value"], 865721200122)
        self.assertEqual(calculate_expression("144 / 12")["value"], 12)

    def test_percentages(self) -> None:
        self.assertAlmostEqual(calculate_expression("5% of 1000")["value"], 50.0)
        self.assertAlmostEqual(calculate_expression("15% * 200")["value"], 30.0)

    def test_powers_roots_and_parentheses(self) -> None:
        self.assertEqual(calculate_expression("(12 + 8) * 3 - 4 ** 2")["value"], 44)
        self.assertEqual(calculate_expression("2^10")["value"], 1024)
        self.assertEqual(calculate_expression("sqrt(144)")["value"], 12)
        self.assertEqual(calculate_expression("√(81) + sqrt(16)")["value"], 13)
        self.assertEqual(calculate_expression("√25 * 2")["value"], 10)
        self.assertAlmostEqual(calculate_expression("round(1.2345, 999)")["value"], 1.2345)

    def test_invalid_expressions(self) -> None:
        with self.assertRaises(CalculationError):
            calculate_expression("__import__('os').system('echo hacked')")
        with self.assertRaises(CalculationError):
            calculate_expression("2 + * 3")
        with self.assertRaises(CalculationError):
            calculate_expression("   ")
        with self.assertRaises(CalculationError) as ctx_neg:
            calculate_expression("sqrt(-4)")
        self.assertIn("negative", str(ctx_neg.exception).lower())

    def test_division_by_zero(self) -> None:
        with self.assertRaises(CalculationError) as ctx:
            calculate_expression("42 / 0")
        self.assertIn("zero", str(ctx.exception).lower())


if __name__ == "__main__":
    unittest.main()
