import type { InventoryRow } from "@/types"

let nextId = 1

/** A new empty row. The id is also its assignment key; the prefix sets it apart from CSV item names. */
export function newRow(): InventoryRow {
  return { id: `typed-row:${nextId++}`, item: "", price: null, quantity: 1 }
}

/** No item name or price yet, so Calculate skips it. Quantity is ignored because it starts at 1. */
export function isBlankRow(row: InventoryRow): boolean {
  return row.item.trim() === "" && row.price === null
}

export function isCompleteRow(row: InventoryRow): boolean {
  return row.item.trim() !== "" && row.price !== null && row.quantity !== null
}
