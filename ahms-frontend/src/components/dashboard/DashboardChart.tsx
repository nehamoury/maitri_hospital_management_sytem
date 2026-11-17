import type { ReactNode } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'

export interface DonutSlice {
  name: string
  value: number
  color: string
  percentage?: number
}

export function DashboardDonutCard({
  title,
  subtitle,
  badge,
  centerValue,
  centerLabel,
  items,
  emptyMessage = 'No data available.',
}: {
  title: string
  subtitle?: string
  badge?: ReactNode
  centerValue: string | number
  centerLabel: string
  items: DonutSlice[]
  emptyMessage?: string
}) {
  const hasValues = items.some((i) => i.value > 0)

  return (
    <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {badge}
      </div>

      {hasValues || items.length > 0 ? (
        <>
          <div className="relative my-3 flex items-center justify-center">
            <div className="h-52 w-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={items}
                    innerRadius={64}
                    outerRadius={88}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {items.map((entry, idx) => (
                      <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-[#1e2b60] dark:text-white">{centerValue}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{centerLabel}</span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
            {items.map((c) => (
              <span key={c.name} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span>{c.name}:</span>
                <strong className="text-foreground">{c.value}</strong>
                {c.percentage !== undefined && <span className="text-slate-400">({c.percentage}%)</span>}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div className="my-auto py-12 text-center text-xs text-muted-foreground">{emptyMessage}</div>
      )}
    </div>
  )
}

export function DashboardAreaCard({
  title,
  controls,
  data,
  xKey,
  series,
}: {
  title: string
  controls?: ReactNode
  data: Record<string, string | number>[]
  xKey: string
  series: { key: string; label: string; color: string }[]
}) {
  const maxVal = Math.max(
    5,
    ...data.map((row) => Math.max(...series.map((s) => Number(row[s.key] || 0)))),
  )

  return (
    <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <h3 className="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200">{title}</h3>
          {controls}
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={s.color} stopOpacity={0.0} />
                </linearGradient>
              ))}
            </defs>
            <XAxis dataKey={xKey} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} domain={[0, maxVal]} allowDecimals={false} />
            <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '12px' }} />
            {series.map((s) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                stroke={s.color}
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#grad-${s.key})`}
                name={s.label}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

