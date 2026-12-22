# Taximate

Estimate self-employment taxes from items you type in (price × quantity) or your [EveryDollar](https://www.everydollar.com/) CSV exports. [**Live app**](https://micah-bryant.github.io/taximate/), running entirely in your browser.

> ⚠️ **Estimates only, not tax advice.** Taximate approximates your taxes to help you plan. Have a certified tax professional verify every figure before you file.

## How it works

Type in rows of item, price and quantity, load EveryDollar CSVs, or do both. Assign each item to a category, then **Calculate**. Each typed row counts as `price × quantity`; enter expenses as positive prices. Results cover the number of months you enter, plus a projection for a full year.

- **Categories:** Freelance (Tax Already Paid), Revenue (Sales Tax Bundled), Revenue (Sales Tax Applied), Business Expenses.
- **Deductions:** home office — regular `(Rent + Utilities + Insurance) × Office% × Months` or simplified `$5 × min(sq ft, 300)` (max $1,500/yr); car standard-mileage `miles × $0.725`; car actual-expense `(Business ÷ Total miles) × Car cost`.
- **Calc flow:** extract bundled sales tax, then business profit (`sales-taxable + applied revenue - expenses - deductions`), SE tax (92.35% × 15.3%, SS capped at $184,500), taxable income (`profit - ½ SE tax`), federal + state brackets, take-home.

Rates are data, not code: `src/python/taximate/tax_rates/*.csv` (2026 federal, 2025 CA, 2026 MA, 7.75% San Diego), bundled into the wheel. Edit the CSVs for new years.

## Privacy

No backend; nothing is uploaded. A `<meta>` CSP locks `connect-src` to this origin plus the Pyodide CDN, so your data physically can't be sent elsewhere.

## Architecture

A UI-free Python core (`src/python/taximate/core/`, stdlib + pydantic) builds to a wheel via `uv build --wheel` and runs client-side via **Pyodide**. The React/TS/Vite frontend (`src/js/`) loads the wheel and renders `display_rows()`. All math stays in Python, auditable in one language.

## Develop

```bash
# Python core (needs uv)
make install | test | check | format | build      # check = ruff + mypy (CI gate); build = wheel

# Web app (needs Node >=22): stage the wheel, then run Vite
make build && cp dist/*.whl src/js/public/
WHEEL=$(basename dist/*.whl); V=$(grep -m1 '^version' pyproject.toml | cut -d'"' -f2)
printf '{"wheel":"%s","version":"%s"}\n' "$WHEEL" "$V" > src/js/public/manifest.json
npm --prefix src/js install && npm --prefix src/js run dev     # or: run build
```

## Structure

```
src/python/taximate/   core/ (engine) + tax_rates/ (bundled CSVs)
src/python/tests/      pytest + fixtures/
src/js/app/            React app (pyodide-runner.ts, components/)
pyproject.toml         deps + uv_build + ruff/mypy/pytest config
```

## Deploy

`.github/workflows/deploy.yml` on a `v*` tag: pytest gate, wheel, Vite build, GitHub Pages at `micah-bryant.github.io/taximate/`. Bump `version` in `pyproject.toml` first.
