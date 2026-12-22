"""Python facade run inside Pyodide: holds the parsed CSV rows and exposes JSON I/O.

Loaded as text by pyodide-runner.ts.
"""

import json
from dataclasses import asdict
from decimal import ROUND_HALF_UP, Decimal

from taximate.core import deductions as _ded
from taximate.core.data_loader import TransactionRow, load_csvs_from_strings, unique_items
from taximate.core.tax_calculator import CATEGORY_EXPENSES, DEFAULT_STATE, TaxCalculator
from taximate.core.tax_calculator import supported_states as _supported_states

_rows = []


def supported_states():
    return json.dumps(_supported_states())


def load_files(files_json):
    global _rows
    pairs = [(n, t) for n, t in json.loads(files_json)]
    _rows = load_csvs_from_strings(pairs)
    return json.dumps(
        {
            "items": unique_items(_rows),
            "count": len(_rows),
            "files": len({r.source_file for r in _rows}),
        }
    )


def categories(state=DEFAULT_STATE):
    calc = TaxCalculator(state=state)
    return json.dumps(
        [{"name": c.name, "description": c.description} for c in calc.categories.values()]
    )


def _line_total(row):
    total = Decimal(str(row["price"])) * Decimal(str(row["quantity"]))
    return float(total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def line_totals(rows_json):
    return json.dumps({r["id"]: _line_total(r) for r in json.loads(rows_json)})


def compute(assignments_json, home_office, car, months, state=DEFAULT_STATE, typed_json="[]"):
    assignments = json.loads(assignments_json)
    typed = json.loads(typed_json)
    # Typed rows are keyed by id, so rows sharing a name can differ in category.
    labels = {r["id"]: r["item"] for r in typed}
    rows = list(_rows)
    # Expenses are typed as positives but EveryDollar exports them as negatives. Give typed
    # ones the sign the CSV expenses have, or the two would cancel out when summed.
    csv_expenses = sum(r.amount for r in _rows if assignments.get(r.item) == CATEGORY_EXPENSES)
    expense_sign = 1 if csv_expenses > 0 else -1
    for r in typed:
        sign = expense_sign if assignments.get(r["id"]) == CATEGORY_EXPENSES else 1
        rows.append(TransactionRow(item=r["id"], amount=sign * _line_total(r)))
    calc = TaxCalculator(state=state)
    for item, cat in assignments.items():
        if cat:
            calc.assign_item_to_category(item, cat)
    calc.home_office_deduction = float(home_office)
    calc.car_deduction = float(car)
    summary = calc.generate_summary(rows, int(months))
    return json.dumps(
        {
            "period": [asdict(r) for r in summary.period_taxes.display_rows()],
            "annual": [asdict(r) for r in summary.annual_taxes.display_rows()],
            "uncategorized": sorted(labels.get(i, i) for i in calc.get_uncategorized_items(rows)),
            "months": int(months),
        }
    )


def calc_home_office(rent, utilities, insurance, office_pct, months):
    return _ded.home_office_deduction(
        float(rent), float(utilities), float(insurance), float(office_pct), int(months)
    )


def calc_home_office_simplified(square_feet, months):
    return _ded.home_office_deduction_simplified(float(square_feet), int(months))


def calc_car_standard(miles):
    return _ded.car_standard_mileage_deduction(float(miles))


def calc_car_actual(business_miles, total_miles, car_cost):
    return _ded.car_actual_expense_deduction(
        float(business_miles), float(total_miles), float(car_cost)
    )
