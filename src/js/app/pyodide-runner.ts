// Loads Pyodide, installs the taximate wheel (which bundles the rate tables), and
// exposes a small typed calc API to React. All tax math runs in Python.
//
// Bridge: JSON-string in / JSON-string out for structured data; scalars pass through.

import FACADE from "./facade.py?raw"
import type {
  CategoryInfo,
  ComputeResult,
  InventoryRow,
  LoadResult,
  StateOption,
  USState,
} from "./types"

// Pinned Pyodide: Python 3.13, bundles pydantic 2.10.6 + micropip (verified).
const PYODIDE_VERSION = "0.28.2"
const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

export interface TaximateApi {
  loadFiles(files: [string, string][]): LoadResult
  supportedStates(): StateOption[]
  categories(state: USState): CategoryInfo[]
  compute(
    assignments: Record<string, string>,
    homeOffice: number,
    car: number,
    months: number,
    state: USState,
    typedRows?: InventoryRow[],
  ): ComputeResult
  /** price x quantity per row id, rounded to cents. Rows must be complete. */
  lineTotals(rows: InventoryRow[]): Record<string, number>
  homeOffice(
    rent: number,
    utilities: number,
    insurance: number,
    officePct: number,
    months: number,
  ): number
  homeOfficeSimplified(squareFeet: number, months: number): number
  carStandard(miles: number): number
  carActual(businessMiles: number, totalMiles: number, carCost: number): number
}

async function boot(
  onProgress: (msg: string) => void,
  baseUrl: string,
): Promise<TaximateApi> {
  onProgress("Downloading tax engine…")
  // Load Pyodide from the pinned CDN, kept out of the app bundle.
  const mod = await import(/* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`)
  const pyodide = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL })

  onProgress("Loading Python packages…")
  await pyodide.loadPackage(["micropip", "pydantic"])

  onProgress("Installing tax engine…")
  const manifest = await (await fetch(`${baseUrl}manifest.json`)).json()
  const micropip = pyodide.pyimport("micropip")
  const wheelUrl = new URL(`${baseUrl}${manifest.wheel}`, location.origin).href
  await micropip.install.callKwargs(wheelUrl, { deps: false })

  onProgress("Starting…")
  pyodide.runPython(FACADE)
  const g = pyodide.globals
  const loadFilesPy = g.get("load_files")
  const supportedStatesPy = g.get("supported_states")
  const categoriesPy = g.get("categories")
  const computePy = g.get("compute")
  const lineTotalsPy = g.get("line_totals")
  const hoPy = g.get("calc_home_office")
  const hosPy = g.get("calc_home_office_simplified")
  const csPy = g.get("calc_car_standard")
  const caPy = g.get("calc_car_actual")

  const api: TaximateApi = {
    loadFiles: (files) => JSON.parse(loadFilesPy(JSON.stringify(files))),
    supportedStates: () => JSON.parse(supportedStatesPy()),
    categories: (state) => JSON.parse(categoriesPy(state)),
    compute: (a, ho, car, m, state, typedRows = []) =>
      JSON.parse(computePy(JSON.stringify(a), ho, car, m, state, JSON.stringify(typedRows))),
    lineTotals: (rows) => JSON.parse(lineTotalsPy(JSON.stringify(rows))),
    homeOffice: (r, u, i, p, m) => hoPy(r, u, i, p, m),
    homeOfficeSimplified: (sqft, m) => hosPy(sqft, m),
    carStandard: (mi) => csPy(mi),
    carActual: (b, t, c) => caPy(b, t, c),
  }
  // Expose the API for programmatic/testing access (harmless debug handle on a public app).
  ;(globalThis as unknown as { __taximateApi?: TaximateApi }).__taximateApi = api
  return api
}

let bootPromise: Promise<TaximateApi> | null = null

/** Initialise Pyodide + the tax engine once (idempotent under React StrictMode). */
export function initTaximate(
  onProgress: (msg: string) => void,
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<TaximateApi> {
  bootPromise ??= boot(onProgress, baseUrl)
  return bootPromise
}
