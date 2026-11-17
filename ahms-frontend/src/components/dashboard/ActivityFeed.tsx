import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '../../lib/utils'
import { statusBadgeClass } from './dashboardHelpers'

export interface ActivityFeedItem {
  id: string
  badgeText?: string
  badgeClass?: string
  title: string
  subtitle: string
  status?: string
  to?: string
  action?: ReactNode
}

export function ActivityFeed({
  title,
  subtitle,
  viewAllTo,
  viewAllLabel = 'View All →',
  items,
  emptyTitle = 'No items found',
  emptySubtitle = 'Records will appear here in real time.',
  emptyIcon,
  footer,
}: {
  title: string
  subtitle?: string
  viewAllTo?: string
  viewAllLabel?: string
  items: ActivityFeedItem[]
  emptyTitle?: string
  emptySubtitle?: string
  emptyIcon?: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4 gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground text-sm truncate">{title}</h3>
            {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
          </div>
          {viewAllTo && (
            <Link to={viewAllTo} className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline shrink-0">
              {viewAllLabel}
            </Link>
          )}
        </div>

        <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
          {items.length > 0 ? (
            items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 p-3 bg-card hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  {item.badgeText && (
                    <div
                      className={cn(
                        'grid h-9 min-w-9 px-1.5 shrink-0 place-items-center rounded-xl font-bold text-xs',
                        item.badgeClass || 'bg-teal-50 text-[#25388c] dark:bg-teal-950/50 dark:text-teal-300',
                      )}
                    >
                      {item.badgeText}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground truncate">{item.title}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{item.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.status && (
                    <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase', statusBadgeClass(item.status))}>
                      {item.status.replace(/_/g, ' ')}
                    </span>
                  )}
                  {item.action}
                  {item.to && (
                    <Link
                      to={item.to}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Open"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center bg-card">
              {emptyIcon && <div className="mb-2 flex justify-center">{emptyIcon}</div>}
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{emptyTitle}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{emptySubtitle}</p>
            </div>
          )}
        </div>
      </div>

      {footer && <div className="mt-4 border-t border-border/50 pt-3">{footer}</div>}
    </div>
  )
}

