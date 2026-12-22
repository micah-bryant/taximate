import { formatCurrency } from "@/lib/format"
import type { AssignableItem } from "@/types"

interface ItemsListProps {
  items: AssignableItem[]
  assignments: Record<string, string>
  selected: Set<string>
  onToggle: (key: string) => void
}

/** Step 2 (left): typed rows and CSV items, multi-select, with [category] tags. */
export function ItemsList({ items, assignments, selected, onToggle }: ItemsListProps) {
  if (items.length === 0) {
    return (
      <p className="flex min-h-40 items-center justify-center rounded-md border border-border p-4 text-center text-sm text-muted-foreground">
        Items you type or import appear here. Select them, then assign a category.
      </p>
    )
  }
  return (
    <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-md border border-border">
      {items.map(({ key, label, total }) => {
        const category = assignments[key]
        const isSelected = selected.has(key)
        return (
          <li key={key}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggle(key)}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                isSelected ? "bg-primary/15" : "hover:bg-accent"
              }`}
            >
              <span className="truncate">
                {label}
                {total !== undefined && (
                  <span className="ml-2 text-muted-foreground tabular-nums">
                    {formatCurrency(total)}
                  </span>
                )}
              </span>
              {category && (
                <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
                  {category}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
