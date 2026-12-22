import { useState, type ReactNode } from "react"
import { NumericFormat, type NumericFormatProps } from "react-number-format"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { formatCurrency } from "@/lib/format"
import { inputClass } from "@/lib/utils"
import type { CarInputs, HomeOfficeInputs } from "@/types"

function NumberField({
  label,
  value,
  onChange,
  ...format
}: {
  label: string
  value: number
  onChange: (value: number) => void
} & Pick<NumericFormatProps, "prefix" | "suffix" | "decimalScale" | "isAllowed">) {
  // A cleared field stays empty while it counts as 0; showing "0" would turn a retyped 750 into 7500.
  const [cleared, setCleared] = useState(false)
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <NumericFormat
        className={inputClass}
        value={cleared ? "" : value}
        thousandSeparator
        allowNegative={false}
        onValueChange={(v, { source }) => {
          if (source !== "event") return // only react to typing, not to our own updates
          setCleared(v.floatValue === undefined)
          onChange(v.floatValue ?? 0)
        }}
        {...format}
      />
    </label>
  )
}

const money = { prefix: "$", decimalScale: 2 }

/** One method's radio + fields. Both methods stay visible; only the picked one counts. */
function Method({
  value,
  label,
  active,
  children,
}: {
  value: string
  label: string
  active: boolean
  children?: ReactNode
}) {
  return (
    <div className={`flex flex-col gap-3 ${active ? "" : "opacity-60"}`}>
      <label className="flex items-center gap-2 text-sm font-medium">
        <RadioGroupItem value={value} /> {label}
      </label>
      {children && <div className="grid gap-3 sm:grid-cols-2">{children}</div>}
    </div>
  )
}

function DeductionCard({
  title,
  description,
  amount,
  children,
}: {
  title: string
  description: string
  amount: number
  children: ReactNode
}) {
  return (
    <div
      role="group"
      aria-label={title}
      className="flex flex-col gap-4 rounded-md border border-border p-4"
    >
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-medium">{title}</h3>
          <span className="text-sm tabular-nums">{formatCurrency(amount)}</span>
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

interface DeductionsProps {
  months: number
  homeOffice: HomeOfficeInputs
  homeOfficeAmount: number
  onHomeOfficeChange: (value: HomeOfficeInputs) => void
  car: CarInputs
  carAmount: number
  onCarChange: (value: CarInputs) => void
}

/**
 * Step 3: home office and car deduction inputs, all shown inline. Typing in a method's
 * field also selects that method, so nothing typed is silently ignored.
 */
export function Deductions({
  months,
  homeOffice: ho,
  homeOfficeAmount,
  onHomeOfficeChange,
  car,
  carAmount,
  onCarChange,
}: DeductionsProps) {
  const setHo = (patch: Partial<HomeOfficeInputs>) => onHomeOfficeChange({ ...ho, ...patch })
  const setCar = (patch: Partial<CarInputs>) => onCarChange({ ...car, ...patch })

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <DeductionCard
        title="Home office deduction"
        description={`Optional. Prorated over ${months} month${months === 1 ? "" : "s"}.`}
        amount={homeOfficeAmount}
      >
        <RadioGroup
          value={ho.method}
          onValueChange={(v) => setHo({ method: v as HomeOfficeInputs["method"] })}
          className="flex flex-col gap-4"
        >
          <Method
            value="regular"
            label="Regular: monthly costs × office %"
            active={ho.method === "regular"}
          >
            <NumberField
              label="Monthly rent"
              value={ho.rent}
              onChange={(rent) => setHo({ method: "regular", rent })}
              {...money}
            />
            <NumberField
              label="Monthly utilities"
              value={ho.utilities}
              onChange={(utilities) => setHo({ method: "regular", utilities })}
              {...money}
            />
            <NumberField
              label="Monthly insurance"
              value={ho.insurance}
              onChange={(insurance) => setHo({ method: "regular", insurance })}
              {...money}
            />
            <NumberField
              label="Office % of home"
              value={ho.officePct}
              onChange={(officePct) => setHo({ method: "regular", officePct })}
              suffix="%"
              decimalScale={1}
              isAllowed={(v) => (v.floatValue ?? 0) <= 100}
            />
          </Method>
          <Method
            value="simplified"
            label="Simplified: $5 per sq ft"
            active={ho.method === "simplified"}
          >
            <NumberField
              label="Office square feet (max 300)"
              value={ho.squareFeet}
              onChange={(squareFeet) => setHo({ method: "simplified", squareFeet })}
              decimalScale={0}
            />
          </Method>
        </RadioGroup>
      </DeductionCard>

      <DeductionCard
        title="Car / vehicle deduction"
        description="Optional. Business miles apply to both methods."
        amount={carAmount}
      >
        <NumberField
          label="Business miles"
          value={car.businessMiles}
          onChange={(businessMiles) => setCar({ businessMiles })}
        />
        <RadioGroup
          value={car.method}
          onValueChange={(v) => setCar({ method: v as CarInputs["method"] })}
          className="flex flex-col gap-4"
        >
          <Method
            value="standard"
            label="Standard mileage"
            active={car.method === "standard"}
          />
          <Method
            value="actual"
            label="Actual expense: business share of car cost"
            active={car.method === "actual"}
          >
            <NumberField
              label="Total miles (all purposes)"
              value={car.totalMiles}
              onChange={(totalMiles) => setCar({ method: "actual", totalMiles })}
            />
            <NumberField
              label="Total car cost"
              value={car.carCost}
              onChange={(carCost) => setCar({ method: "actual", carCost })}
              {...money}
            />
          </Method>
        </RadioGroup>
      </DeductionCard>
    </div>
  )
}
