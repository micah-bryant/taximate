import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CategoryPanel } from "@/components/CategoryPanel"
import { Deductions } from "@/components/Deductions"
import { FileLoader } from "@/components/FileLoader"
import { InventoryTable } from "@/components/InventoryTable"
import { ItemsList } from "@/components/ItemsList"
import { ResultsTable } from "@/components/ResultsTable"
import { isBlankRow, isCompleteRow, newRow } from "@/lib/inventory"
import { initTaximate, type TaximateApi } from "@/pyodide-runner"
import {
  DEFAULT_STATE,
  type AssignableItem,
  type CarInputs,
  type CategoryInfo,
  type ComputeResult,
  type HomeOfficeInputs,
  type InventoryRow,
  type StateOption,
  type USState,
} from "@/types"

const STATE_STORAGE_KEY = "taximate.state"
const MIN_MONTHS = 1
const MAX_MONTHS = 12
const STARTING_ROWS = 3

const EMPTY_HOME_OFFICE: HomeOfficeInputs = {
  method: "regular",
  rent: 0,
  utilities: 0,
  insurance: 0,
  officePct: 0,
  squareFeet: 0,
}
const EMPTY_CAR: CarInputs = { method: "standard", businessMiles: 0, totalMiles: 0, carCost: 0 }

// Read the persisted state as-is; validated against the engine's list after boot.
function loadPersistedState(): USState {
  try {
    const s = localStorage.getItem(STATE_STORAGE_KEY)
    if (s) return s as USState
  } catch {
    // localStorage may be unavailable (private mode); fall back to the default.
  }
  return DEFAULT_STATE
}

export default function App() {
  const [api, setApi] = useState<TaximateApi | null>(null)
  const [status, setStatus] = useState<"booting" | "ready" | "error">("booting")
  const [progress, setProgress] = useState("Starting…")
  const [bootError, setBootError] = useState<string | null>(null)
  const [version, setVersion] = useState("")

  const [categories, setCategories] = useState<CategoryInfo[]>([])
  const [rows, setRows] = useState<InventoryRow[]>(() =>
    Array.from({ length: STARTING_ROWS }, newRow),
  )
  const [showRowErrors, setShowRowErrors] = useState(false)
  const [csvItems, setCsvItems] = useState<string[]>([])
  const [csvLoadId, setCsvLoadId] = useState(0)
  const [fileInfo, setFileInfo] = useState<{ count: number; files: number } | null>(null)
  const [assignments, setAssignments] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [category, setCategory] = useState("")
  const [homeOffice, setHomeOffice] = useState(EMPTY_HOME_OFFICE)
  const [car, setCar] = useState(EMPTY_CAR)
  const [months, setMonths] = useState(MAX_MONTHS)
  const [stateOptions, setStateOptions] = useState<StateOption[]>([])
  const [usState, setUsState] = useState<USState>(loadPersistedState)
  const [computed, setComputed] = useState<{ inputsKey: string; result: ComputeResult } | null>(
    null,
  )

  const completeRows = useMemo(() => rows.filter(isCompleteRow), [rows])
  const totals = useMemo(() => api?.lineTotals(completeRows) ?? {}, [api, completeRows])

  const items = useMemo<AssignableItem[]>(
    () => [
      ...completeRows.map((r) => ({ key: r.id, label: r.item, total: totals[r.id] })),
      ...csvItems.map((name) => ({ key: name, label: name })),
    ],
    [completeRows, totals, csvItems],
  )
  const selectedKeys = items.filter((i) => selected.has(i.key)).map((i) => i.key)

  const homeOfficeAmount = useMemo(() => {
    if (!api) return 0
    return homeOffice.method === "regular"
      ? api.homeOffice(
          homeOffice.rent,
          homeOffice.utilities,
          homeOffice.insurance,
          homeOffice.officePct / 100,
          months,
        )
      : api.homeOfficeSimplified(homeOffice.squareFeet, months)
  }, [api, homeOffice, months])
  const carAmount = useMemo(() => {
    if (!api) return 0
    return car.method === "standard"
      ? api.carStandard(car.businessMiles)
      : api.carActual(car.businessMiles, car.totalMiles, car.carCost)
  }, [api, car])

  // Results only show while they still match the inputs they were computed from.
  const inputsKey = JSON.stringify([
    completeRows,
    csvLoadId,
    assignments,
    homeOfficeAmount,
    carAmount,
    months,
    usState,
  ])
  const result = computed?.inputsKey === inputsKey ? computed.result : null

  useEffect(() => {
    let cancelled = false
    initTaximate(setProgress)
      .then((a) => {
        if (cancelled) return
        setApi(a)
        const options = a.supportedStates()
        setStateOptions(options)
        // Drop a persisted state the engine no longer supports.
        setUsState((prev) => (options.some((o) => o.value === prev) ? prev : DEFAULT_STATE))
        setStatus("ready")
      })
      .catch((e: unknown) => {
        if (cancelled) return
        console.error(e)
        setBootError(String(e))
        setStatus("error")
      })
    fetch(`${import.meta.env.BASE_URL}manifest.json`)
      .then((r) => r.json())
      .then((m) => {
        if (!cancelled) setVersion(m.version)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Reload categories on boot/state change (descriptions embed the state's sales-tax rate).
  useEffect(() => {
    if (!api) return
    try {
      setCategories(api.categories(usState))
    } catch (e) {
      console.error(e)
      toast.error(`Could not load categories: ${e}`)
    }
  }, [api, usState])

  // Persist the chosen state so it survives reloads.
  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORAGE_KEY, usState)
    } catch {
      // ignore unavailable localStorage
    }
  }, [usState])

  const handleLoad = useCallback(
    (files: [string, string][]) => {
      if (!api) return
      try {
        const res = api.loadFiles(files)
        setCsvItems(res.items)
        setCsvLoadId((n) => n + 1)
        setFileInfo({ count: res.count, files: res.files })
        toast.success(
          `Loaded ${res.files} file(s), ${res.count} transactions, ${res.items.length} items.`,
        )
      } catch (e) {
        toast.error(`Could not load CSVs: ${e}`)
      }
    },
    [api],
  )

  const changeRow = useCallback((id: string, patch: Partial<Omit<InventoryRow, "id">>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }, [])

  const removeRow = useCallback((id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id))
    setAssignments((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const toggleSelect = useCallback((item: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(item)) next.delete(item)
      else next.add(item)
      return next
    })
  }, [])

  const assign = () => {
    if (!category) return
    setAssignments((prev) => {
      const next = { ...prev }
      for (const key of selectedKeys) next[key] = category
      return next
    })
    setSelected(new Set())
  }

  const remove = () => {
    setAssignments((prev) => {
      const next = { ...prev }
      for (const key of selectedKeys) delete next[key]
      return next
    })
    setSelected(new Set())
  }

  const calculate = () => {
    if (!api) return
    if (rows.some((r) => !isBlankRow(r) && !isCompleteRow(r))) {
      setShowRowErrors(true)
      toast.error("Finish or remove the partly filled rows first.")
      return
    }
    setShowRowErrors(false)
    if (!items.some((i) => assignments[i.key])) {
      toast.error("Assign at least one item to a category first.")
      return
    }
    try {
      setComputed({
        inputsKey,
        result: api.compute(
          assignments,
          homeOfficeAmount,
          carAmount,
          months,
          usState,
          completeRows,
        ),
      })
    } catch (e) {
      toast.error(`Calculation failed: ${e}`)
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Taximate</h1>
        <p className="text-sm text-muted-foreground">
          Estimate self-employment taxes from items you type in or your EveryDollar exports.
          Everything runs in your browser; your data never leaves your device.
        </p>
      </header>

      <div
        role="note"
        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
      >
        <strong>Estimates only, not tax advice.</strong> Taximate approximates your
        self-employment taxes to help you plan. Have a certified tax professional verify every
        figure before you file.
      </div>

      {status !== "ready" && <EngineStatus progress={progress} error={bootError} />}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-primary">1 · Enter items</h2>
        <p className="text-sm text-muted-foreground">
          Each row counts as price × quantity. Enter expenses as positive prices too.
        </p>
        <InventoryTable
          rows={rows}
          totals={totals}
          showErrors={showRowErrors}
          onChange={changeRow}
          onAdd={() => setRows((prev) => [...prev, newRow()])}
          onRemove={removeRow}
        />
        <p className="mt-2 text-sm text-muted-foreground">
          You can also import EveryDollar CSVs. They count together with the rows above.
        </p>
        <FileLoader onLoad={handleLoad} disabled={!api} />
        {fileInfo && (
          <p className="text-sm text-muted-foreground" data-testid="file-info">
            {fileInfo.files} file(s), {fileInfo.count} transactions, {csvItems.length} unique items.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-primary">2 · Assign items to categories</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <ItemsList
            items={items}
            assignments={assignments}
            selected={selected}
            onToggle={toggleSelect}
          />
          <CategoryPanel
            categories={categories}
            category={category}
            selectedCount={selectedKeys.length}
            onCategoryChange={setCategory}
            onAssign={assign}
            onRemove={remove}
          />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-primary">3 · Calculate</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            State:
            <Select value={usState} onValueChange={(v) => setUsState(v ?? DEFAULT_STATE)}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {stateOptions.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            Months of data:
            <input
              type="number"
              min={MIN_MONTHS}
              max={MAX_MONTHS}
              value={months}
              onChange={(e) =>
                setMonths(
                  Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, Number(e.target.value) || MIN_MONTHS)),
                )
              }
              className="h-9 w-16 rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </label>
        </div>
        <Deductions
          months={months}
          homeOffice={homeOffice}
          homeOfficeAmount={homeOfficeAmount}
          onHomeOfficeChange={setHomeOffice}
          car={car}
          carAmount={carAmount}
          onCarChange={setCar}
        />
        <div>
          <Button onClick={calculate} disabled={!api}>
            Calculate taxes
          </Button>
        </div>
      </section>

      {result && (
        <section className="flex flex-col gap-3" data-testid="results">
          <p className="text-xs text-muted-foreground">
            Estimates, not tax advice. Verify with a certified tax professional before filing.
          </p>
          <ResultsTable result={result} />
        </section>
      )}

      <footer className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
        Taximate {version && `v${version}`} · Estimates only, not tax advice. Verify with a
        certified tax professional before filing.
      </footer>
    </div>
  )
}

/** Boot status shown above the form; the form itself is usable while the engine loads. */
function EngineStatus({ progress, error }: { progress: string; error: string | null }) {
  if (error) {
    return (
      <div role="alert" className="rounded-md border border-destructive/50 px-4 py-3 text-sm">
        <p className="font-semibold text-destructive">Failed to load the tax engine</p>
        <p className="text-muted-foreground">{error}</p>
      </div>
    )
  }
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-md border border-border px-4 py-3 text-sm"
    >
      <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-muted border-t-primary" />
      <p className="text-muted-foreground">
        <span data-testid="progress">{progress}</span> You can start typing now. Categories,
        totals and Calculate unlock when the tax engine is ready (first load downloads it).
      </p>
    </div>
  )
}
