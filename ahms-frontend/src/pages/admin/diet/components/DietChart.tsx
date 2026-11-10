import { useCallback, useEffect, useState } from 'react'
import { dietApi } from '@/lib/api'
import { Button } from '@/components/ui'
import { Loader2, Printer, UtensilsCrossed } from 'lucide-react'
import type { DietPlan, DietPlanMenu } from '../types'

interface Props {
  plan: DietPlan
  onPrint?: () => void
  compact?: boolean
}

const MEAL_COLUMNS = [
  { type: 'BREAKFAST', label: 'Breakfast' },
  { type: 'LUNCH', label: 'Lunch' },
  { type: 'DINNER', label: 'Dinner' },
  { type: 'SNACKS', label: 'Snacks' },
]

function formatDate(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

export function DietChart({ plan, onPrint, compact }: Props) {
  const [menu, setMenu] = useState<DietPlanMenu | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await dietApi.getDietPlanMenu(plan.id)
      if (res.data.success) setMenu(res.data.data)
    } catch {
      setError('Could not load the day-wise menu for this plan.')
    } finally {
      setLoading(false)
    }
  }, [plan.id])

  useEffect(() => { load() }, [load])

  const cell = (dayNo: number, mealType: string) => {
    const day = menu?.days.find(d => d.day_no === dayNo)
    const meal = day?.meals.find(m => m.meal_type === mealType)
    return meal?.groups ?? []
  }

  const configuredDays = menu?.days.filter(day =>
    day.meals.some(meal => meal.groups.some(group => group.items.length > 0)),
  ).length ?? 0

  return (
    <div className="rounded-2xl border border-teal-200 bg-white p-4 dark:border-teal-900 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UtensilsCrossed size={15} className="text-teal-700 dark:text-teal-300" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
            Day-wise Diet Chart
          </h4>
          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
            {configuredDays}/{menu?.days.length ?? 0} days configured
          </span>
        </div>
        {onPrint && (
          <Button variant="secondary" className="h-7 px-2.5 text-xs" onClick={onPrint}>
            <Printer size={12} className="mr-1" /> Print chart
          </Button>
        )}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
          <Loader2 size={14} className="animate-spin" /> Loading chart...
        </p>
      ) : error ? (
        <p className="py-6 text-xs text-rose-600">{error}</p>
      ) : !menu || configuredDays === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700">
          No day-wise menu configured yet. Meal orders will not be generated for this plan until the menu is saved.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-teal-100 bg-teal-50/60 dark:border-teal-900 dark:bg-teal-950/20">
                <th className="whitespace-nowrap px-3 py-2 font-bold text-teal-900 dark:text-teal-200">Day</th>
                {MEAL_COLUMNS.map(col => (
                  <th key={col.type} className="min-w-[150px] px-3 py-2 font-bold text-teal-900 dark:text-teal-200">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(menu.days ?? []).map(day => (
                <tr key={day.day_no} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2">
                    <span className="font-bold text-slate-800 dark:text-slate-200">Day {day.day_no}</span>
                    <span className="block text-[10px] text-slate-500">{formatDate(day.date)}</span>
                  </td>
                  {MEAL_COLUMNS.map(col => {
                    const groups = cell(day.day_no, col.type)
                    return (
                      <td key={col.type} className={`px-3 py-2 ${compact ? 'leading-5' : ''}`}>
                        {groups.length === 0 ? (
                          <span className="text-[10px] text-slate-400">—</span>
                        ) : (
                          <div className="space-y-1">
                            {groups.map(group => (
                              <p key={group.group_id} className="text-slate-700 dark:text-slate-300">
                                <span className="mr-1 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {group.group_code}
                                </span>
                                {group.items.map(item => item.text).join(', ')}
                              </p>
                            ))}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
