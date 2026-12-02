import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, AlertTriangle, type LucideIcon } from 'lucide-react'
import { Can } from '../../lib/can'
import { cn } from '../../lib/utils'

export interface QuickActionItem {
  label: string
  to: string
  icon: LucideIcon
  perm?: string | string[]
  variant?: 'primary' | 'secondary'
}

export function QuickActions({
  actions,
  onRefresh,
  refreshing,
}: {
  actions: QuickActionItem[]
  onRefresh?: () => void
  refreshing?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
      {actions.map((action) => {
        const Icon = action.icon
        const btn = (
          <Link
            key={`${action.to}-${action.label}`}
            to={action.to}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium transition-all cursor-pointer shadow-xs',
              action.variant === 'primary'
                ? 'bg-[#25388c] hover:bg-[#1d2d73] text-white font-semibold shadow-sm'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200',
            )}
          >
            <Icon className={cn('h-3.5 w-3.5 sm:h-4 sm:w-4', action.variant === 'primary' ? 'text-white' : 'text-slate-500 dark:text-slate-400')} />
            <span>{action.label}</span>
          </Link>
        )

        if (action.perm) {
          return (
            <Can key={`${action.to}-${action.label}`} permission={action.perm}>
              {btn}
            </Can>
          )
        }
        return btn
      })}

      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors shadow-xs cursor-pointer"
          title="Refresh Dashboard Data"
        >
          <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
        </button>
      )}
    </div>
  )
}

export function DashboardHeader({
  title,
  subtitle,
  badge,
  actions,
  onRefresh,
  refreshing,
  extra,
}: {
  title: string
  subtitle?: string
  badge?: string
  actions: QuickActionItem[]
  onRefresh?: () => void
  refreshing?: boolean
  extra?: ReactNode
}) {
  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pt-1">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl md:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
              {title}
            </h1>
            {badge && (
              <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {extra}
      </div>

      <QuickActions actions={actions} onRefresh={onRefresh} refreshing={refreshing} />
    </div>
  )
}

export function DashboardLoading({ label = 'Loading Dashboard...' }: { label?: string }) {
  return (
    <div className="flex h-96 flex-col items-center justify-center space-y-4">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#25388c] border-t-transparent" />
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground animate-pulse">{label}</p>
    </div>
  )
}

export function DashboardErrorBanner({ error }: { error?: string }) {
  if (!error) return null
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:bg-rose-950/20 dark:border-rose-900/30">
      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
      <span>{error}</span>
    </div>
  )
}

