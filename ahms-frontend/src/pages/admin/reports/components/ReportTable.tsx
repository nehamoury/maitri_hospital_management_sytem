import type { ReportTable as ReportTableType } from '../types'
import { Card, CardHeader } from '@/components/ui'

interface ReportTableProps {
  table: ReportTableType
}

export function ReportTable({ table }: ReportTableProps) {
  if (!table || !table.columns) return null

  return (
    <Card className="overflow-hidden border-teal-200/70 shadow-sm dark:border-slate-800">
      <div className="border-b border-teal-100 bg-gradient-to-r from-teal-50/80 via-emerald-50/50 to-transparent px-5 py-3.5 dark:border-slate-800 dark:from-teal-950/40 dark:via-emerald-950/20 dark:to-transparent">
        <CardHeader title={table.title} />
      </div>
      <div className="p-0">
        <div className="overflow-x-auto touch-pan-x">
          <table className="w-full text-left text-sm text-foreground">
            <thead className="bg-gradient-to-r from-teal-700 to-emerald-600 dark:from-teal-900 dark:to-emerald-800 text-[11px] uppercase tracking-wider text-white">
              <tr>
                {table.columns.map((col, idx) => (
                  <th key={idx} className="px-6 py-3 font-bold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIdx) => {
                const isLast = rowIdx === table.rows.length - 1
                return (
                  <tr
                    key={rowIdx}
                    className={`border-b border-border transition-colors hover:bg-teal-50/40 dark:hover:bg-teal-950/20 ${
                      isLast
                        ? 'border-t-2 border-teal-500/40 bg-teal-50/60 font-bold dark:bg-teal-950/25'
                        : rowIdx % 2 === 1
                          ? 'bg-slate-50/70 dark:bg-slate-900/30'
                          : 'bg-card'
                    }`}
                  >
                    {row.map((cell, cellIdx) => {
                      const num = typeof cell === 'number' ? cell : Number.NaN
                      const highlightNum = cellIdx > 0 && !Number.isNaN(num) && num > 0 && !isLast
                      return (
                        <td key={cellIdx} className="px-6 py-3.5 whitespace-nowrap text-xs">
                          {highlightNum ? (
                            <span className="inline-flex min-w-[26px] items-center justify-center rounded-full bg-teal-100 px-2 py-0.5 font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                              {cell}
                            </span>
                          ) : (
                            <span className={cellIdx === 0 ? 'font-semibold text-slate-800 dark:text-slate-100' : 'text-slate-600 dark:text-slate-300'}>
                              {cell}
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
              {table.rows.length === 0 && (
                <tr>
                  <td colSpan={table.columns.length} className="px-6 py-12 text-center text-xs text-muted-foreground">
                    No data available for the selected filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  )
}
