import type { InventoryRow } from "@/types"

let nextId = 1

/** A new empty row. The id doubles as the row's assignment key. */
export function newRow(): InventoryRow {
  return { id: `typed-row:${nextId++}`, item: "", price: null, quantity: 1 }
}

/** Untouched rows are ignored (quantity starts at 1, so it doesn't count as input). */
export function isBlankRow(row: InventoryRow): boolean {
  return row.item.trim() === "" && row.price === null
}

export function isCompleteRow(row: InventoryRow): boolean {
  return row.item.trim() !== "" && row.price !== null && row.quantity !== null
}
