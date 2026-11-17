import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/utils'

export type StatAccent = 'blue' | 'emerald' | 'amber' | 'rose' | 'teal' | 'purple'

const ACCENT_CIRCLE: Record<StatAccent, string> = {
  blue: 'bg-[#25388c] shadow-[0_8px_20px_rgba(37,56,140,0.38)]',
  emerald: 'bg-[#10b981] shadow-[0_8px_20px_rgba(16,185,129,0.38)]',
  amber: 'bg-[#f59e0b] shadow-[0_8px_20px_rgba(245,158,11,0.38)]',
  rose: 'bg-[#ef4444] shadow-[0_8px_20px_rgba(239,68,68,0.38)]',
  teal: 'bg-[#0d9488] shadow-[0_8px_20px_rgba(13,148,136,0.38)]',
  purple: 'bg-[#6366f1] shadow-[0_8px_20px_rgba(99,102,241,0.38)]',
}

const ACCENT_HOVER: Record<StatAccent, string> = {
  blue: 'hover:shadow-[0_4px_20px_rgba(37,56,140,0.08)]',
  emerald: 'hover:shadow-[0_4px_20px_rgba(16,185,129,0.08)]',
  amber: 'hover:shadow-[0_4px_20px_rgba(245,158,11,0.08)]',
  rose: 'hover:shadow-[0_4px_20px_rgba(239,68,68,0.08)]',
  teal: 'hover:shadow-[0_4px_20px_rgba(13,148,136,0.08)]',
  purple: 'hover:shadow-[0_4px_20px_rgba(99,102,241,0.08)]',
}

const BADGE_TONE: Record<StatAccent, string> = {
  blue: 'bg-[#25388c] text-white',
  emerald: 'bg-[#059669] text-white',
  amber: 'bg-[#f59e0b] text-white',
  rose: 'bg-[#ef4444] text-white',
  teal: 'bg-[#0d9488] text-white',
  purple: 'bg-[#6366f1] text-white',
}

export interface StatCardProps {
  title: string
  value: string | number
  subtitle: string
  icon: LucideIcon
  accent?: StatAccent
  badge?: string
  badgeActive?: boolean
  pulseBadge?: boolean
  to?: string
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'blue',
  badge,
  badgeActive = true,
  pulseBadge = false,
  to,
}: StatCardProps) {
  const content = (
    <div
      className={cn(
        'rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] transition-all flex items-start justify-between h-full',
        ACCENT_HOVER[accent],
        to && 'cursor-pointer',
      )}
    >
      <div className="min-w-0 pr-2">
        <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 truncate">{title}</p>
        <div className="mt-2 sm:mt-2.5 flex items-baseline gap-1.5 sm:gap-2 flex-wrap">
          <span className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
            {value}
          </span>
          {badge && (
            <span
              className={cn(
                'inline-flex items-center rounded-md px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-xs font-semibold shadow-xs',
                badgeActive
                  ? cn('font-bold', BADGE_TONE[accent], pulseBadge && 'animate-pulse')
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shadow-none',
              )}
            >
              {badge}
            </span>
          )}
        </div>
        <p className="mt-2 sm:mt-2.5 text-[11px] sm:text-xs font-normal text-slate-400 dark:text-slate-500 truncate">{subtitle}</p>
      </div>
      <div className={cn('flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full text-white', ACCENT_CIRCLE[accent])}>
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
    </div>
  )

  return to ? <Link to={to} className="block">{content}</Link> : content
}

export interface CompactMetricProps {
  label: string
  value: string | number
  icon: LucideIcon
  iconWrapClass: string
  to?: string
}

export function CompactMetricCard({ label, value, icon: Icon, iconWrapClass, to }: CompactMetricProps) {
  const inner = (
    <div className="flex items-center gap-2.5 sm:gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-2.5 sm:p-3.5 shadow-xs hover:shadow-sm transition-shadow">
      <div className={cn('grid h-8 w-8 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl', iconWrapClass)}>
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground truncate">{label}</div>
        <div className="text-sm sm:text-lg font-semibold text-foreground truncate">{value}</div>
      </div>
    </div>
  )
  return to ? <Link to={to} className="block">{inner}</Link> : inner
}

