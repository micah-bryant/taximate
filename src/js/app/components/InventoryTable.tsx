import { Trash2 } from "lucide-react"
import { NumericFormat } from "react-number-format"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency } from "@/lib/format"
import { inputClass } from "@/lib/utils"
import { isBlankRow } from "@/lib/inventory"
import type { InventoryRow } from "@/types"

// Largest price or quantity a cell accepts; stops runaway typing.
const MAX_VALUE = 1_000_000_000

interface InventoryTableProps {
  rows: InventoryRow[]
  totals: Record<string, number>
  /** Highlight missing cells in partly filled rows (after a failed Calculate). */
  showErrors: boolean
  onChange: (id: string, patch: Partial<Omit<InventoryRow, "id">>) => void
  onAdd: () => void
  onRemove: (id: string) => void
}

/** Step 1: typed line items, each worth price x quantity. */
export function InventoryTable({
  rows,
  totals,
  showErrors,
  onChange,
  onAdd,
  onRemove,
}: InventoryTableProps) {
  return (
    <div className="flex flex-col gap-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-40">Item</TableHead>
            <TableHead className="w-36 min-w-28">Price</TableHead>
            <TableHead className="w-28 min-w-24">Quantity</TableHead>
            <TableHead className="w-32 text-right">Total</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => {
            const flag = showErrors && !isBlankRow(row)
            const total = totals[row.id]
            return (
              <TableRow key={row.id}>
                <TableCell>
                  <input
                    className={inputClass}
                    value={row.item}
                    placeholder="Item name"
                    aria-label={`Item, row ${i + 1}`}
                    aria-invalid={flag && row.item.trim() === ""}
                    onChange={(e) => onChange(row.id, { item: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <NumericFormat
                    className={inputClass}
                    value={row.price}
                    placeholder="$0.00"
                    aria-label={`Price, row ${i + 1}`}
                    aria-invalid={flag && row.price === null}
                    thousandSeparator
                    prefix="$"
                    allowNegative={false}
                    decimalScale={2}
                    isAllowed={(v) => (v.floatValue ?? 0) <= MAX_VALUE}
                    onValueChange={(v) => onChange(row.id, { price: v.floatValue ?? null })}
                  />
                </TableCell>
                <TableCell>
                  <NumericFormat
                    className={inputClass}
                    value={row.quantity}
                    placeholder="Qty"
                    aria-label={`Quantity, row ${i + 1}`}
                    aria-invalid={flag && row.quantity === null}
                    thousandSeparator
                    allowNegative={false}
                    decimalScale={4}
                    isAllowed={(v) => (v.floatValue ?? 0) <= MAX_VALUE}
                    onValueChange={(v) => onChange(row.id, { quantity: v.floatValue ?? null })}
                  />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {total === undefined ? "–" : formatCurrency(total)}
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove row ${i + 1}`}
                    onClick={() => onRemove(row.id)}
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <div>
        <Button type="button" variant="secondary" onClick={onAdd}>
          Add row
        </Button>
      </div>
    </div>
  )
}
