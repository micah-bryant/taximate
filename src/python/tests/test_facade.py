"""Typed-row behaviour of the Pyodide facade (src/js/app/facade.py), run in plain CPython."""

import json
import runpy
from pathlib import Path
from typing import Any

import pytest

from taximate.core.tax_calculator import CATEGORY_EXPENSES, CATEGORY_REVENUE_SALES_TAX_APPLIED

FACADE_PATH = Path(__file__).parents[2] / "js" / "app" / "facade.py"


@pytest.fixture
def facade() -> dict[str, Any]:
    """A fresh facade namespace, so loaded CSV rows never leak between tests."""
    return runpy.run_path(str(FACADE_PATH))


def _typed(row_id: str, item: str, price: float, quantity: float) -> dict[str, Any]:
    return {"id": row_id, "item": item, "price": price, "quantity": quantity}


def _compute(
    facade: dict[str, Any], assignments: dict[str, str], typed: list[dict[str, Any]]
) -> tuple[dict[str, float], list[str]]:
    """Return the period table as {label: value}, plus the uncategorized labels."""
    out = json.loads(
        facade["compute"](json.dumps(assignments), 0, 0, 12, "massachusetts", json.dumps(typed))
    )
    values = {r["label"]: r["value"] for r in out["period"] if not r["is_section_header"]}
    return values, out["uncategorized"]


@pytest.mark.parametrize(
    ("price", "quantity", "expected"),
    [
        (19.99, 3, 59.97),
        (5.35, 0.5, 2.68),  # 2.675: float math rounds this down to 2.67
        (0.25, 0.5, 0.13),  # 0.125: banker's rounding would give 0.12
        (4.5, 0, 0.0),
    ],
)
def test_line_total_rounds_half_up_to_cents(
    facade: dict[str, Any], price: float, quantity: float, expected: float
) -> None:
    rows = [_typed("typed-row:1", "Mug", price, quantity)]
    assert json.loads(facade["line_totals"](json.dumps(rows))) == {"typed-row:1": expected}


@pytest.mark.parametrize("csv_amount", ["-40.00", "40.00"])
def test_typed_expense_adds_to_csv_expense(facade: dict[str, Any], csv_amount: str) -> None:
    """Typed and CSV expenses add up, whichever sign the CSV uses, instead of cancelling."""
    facade["load_files"](
        json.dumps([["a.csv", f"Item,Amount\nPaint,{csv_amount}\nSales,500.00\n"]])
    )
    values, _ = _compute(
        facade,
        {
            "Paint": CATEGORY_EXPENSES,
            "Sales": CATEGORY_REVENUE_SALES_TAX_APPLIED,
            "typed-row:1": CATEGORY_EXPENSES,
        },
        [_typed("typed-row:1", "Brushes", 5, 2)],
    )
    assert values["Business Expenses"] == pytest.approx(50.0)
    assert values["Business Profit"] == pytest.approx(450.0)


def test_same_name_typed_rows_keep_separate_categories(facade: dict[str, Any]) -> None:
    """Rows are matched by id, and uncategorized rows are reported by name."""
    values, uncategorized = _compute(
        facade,
        {"typed-row:1": CATEGORY_REVENUE_SALES_TAX_APPLIED, "typed-row:2": CATEGORY_EXPENSES},
        [
            _typed("typed-row:1", "Mug", 20, 5),
            _typed("typed-row:2", "Mug", 3, 10),
            _typed("typed-row:3", "Mug", 7, 1),
        ],
    )
    assert values["Business Profit"] == pytest.approx(70.0)
    assert uncategorized == ["Mug"]
