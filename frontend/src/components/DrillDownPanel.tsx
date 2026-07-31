import type { ReactNode } from 'react'

export interface DrillDownColumn<T> {
  key: string
  label: string
  render?: (row: T) => ReactNode
}

interface DrillDownPanelProps<T> {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  isLoading?: boolean
  columns: DrillDownColumn<T>[]
  rows: T[]
  emptyMessage?: string
  onRowClick?: (row: T) => void
  getRowKey?: (row: T, index: number) => string | number
}

export function DrillDownPanel<T extends Record<string, any>>({
  open, onClose, title, subtitle, isLoading, columns, rows, emptyMessage, onRowClick, getRowKey,
}: DrillDownPanelProps<T>) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/60" onClick={onClose} />
      <div className="flex h-full w-full max-w-2xl flex-col bg-cat-grey-900 shadow-2xl">
        <div className="flex items-start justify-between border-b border-cat-grey-700 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-cat-grey-100">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-cat-grey-200/70">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-cat-grey-200/70 hover:bg-cat-grey-800 hover:text-cat-yellow"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-auto px-6 py-4">
          {isLoading ? (
            <p className="text-sm text-cat-grey-200/60">Loading backing data…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-cat-grey-200/60">{emptyMessage ?? 'No underlying rows found.'}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-cat-grey-700 text-xs uppercase tracking-wide text-cat-grey-200/60">
                  {columns.map((c) => (
                    <th key={c.key} className="py-2 pr-4 font-medium">{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={getRowKey ? getRowKey(row, i) : i}
                    className={`border-b border-cat-grey-800 ${onRowClick ? 'cursor-pointer hover:bg-cat-grey-800' : ''}`}
                    onClick={() => onRowClick?.(row)}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className="py-2 pr-4 text-cat-grey-100">
                        {c.render ? c.render(row) : String(row[c.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
