import { useEffect, useState } from 'react'
import { portalApi, getPortalUser, errorMessage } from '../../lib/api'
import { Card, CardHeader, Badge, Spinner, EmptyState, Button } from '../../components/ui'
import { Apple, Hospital, Printer, UtensilsCrossed } from 'lucide-react'

interface DietGroup {
  group_code: string
  group_name: string
  items: string[]
}

interface DietMeal {
  meal_type: string
  groups: DietGroup[]
}

interface DietDay {
  day_no: number
  date: string
  meals: DietMeal[]
}

interface DietChart {
  id: string
  admission_id: string
  admission_no: string
  ward_name?: string
  bed_no?: string
  diet_type: string
  pathya?: string
  apathya?: string
  special_instructions?: string
  start_date: string
  end_date: string
  is_active: boolean
  cancellation_reason?: string
  ordered_by_name?: string
  days: DietDay[]
}

const MEALS = [
  { type: 'BREAKFAST', label: 'Breakfast' },
  { type: 'LUNCH', label: 'Lunch' },
  { type: 'DINNER', label: 'Dinner' },
  { type: 'SNACKS', label: 'Snacks' },
]

function fmtDate(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function mealGroups(day: DietDay, mealType: string) {
  return day.meals.find(m => m.meal_type === mealType)?.groups ?? []
}

export default function PortalDiet() {
  const user = getPortalUser()
  const [charts, setCharts] = useState<DietChart[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    portalApi
      .get<{ data: DietChart[] }>('/portal/diet')
      .then(res => setCharts(res.data.data ?? []))
      .catch(err => setError(errorMessage(err, 'Diet charts are not available right now')))
      .finally(() => setLoading(false))
  }, [])

  if (!user) return null
  if (loading) return <Spinner label="Loading your diet chart..." />
  if (error) return <EmptyState message={error} />

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
            <Apple className="h-6 w-6 text-emerald-600" /> My Diet Chart
          </h1>
          <p className="text-sm text-slate-500">
            Day-wise diet prescribed during your IPD stay. Please follow the Pathya and avoid Apathya items.
          </p>
        </div>
        <div className="flex gap-2 print:hidden">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" /> Print
          </Button>
        </div>
      </div>

      {charts.length === 0 ? (
        <EmptyState message="No IPD diet plan has been prescribed for you yet." />
      ) : (
        <div className="space-y-6">
          {charts.map(chart => {
            const configuredDays = chart.days.filter(day =>
              day.meals.some(meal => meal.groups.some(group => group.items.length > 0)),
            ).length
            return (
              <Card key={chart.id} className="overflow-hidden border-slate-100 shadow-sm print:break-inside-avoid">
                <CardHeader
                  title={chart.diet_type}
                  subtitle={`${chart.admission_no} · ${fmtDate(chart.start_date)} to ${fmtDate(chart.end_date)}`}
                  action={
                    <Badge color={chart.is_active ? 'green' : chart.cancellation_reason ? 'red' : 'slate'}>
                      {chart.is_active ? 'Active' : chart.cancellation_reason ? 'Cancelled' : 'Past'}
                    </Badge>
                  }
                />
                <div className="px-6 pb-6 space-y-4">
                  <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
                    <p className="flex items-center gap-1.5">
                      <Hospital className="h-3.5 w-3.5 text-teal-600" />
                      {chart.ward_name ? `${chart.ward_name}${chart.bed_no ? ` / ${chart.bed_no}` : ''}` : 'IPD'}
                    </p>
                    <p>Prescribed by: {chart.ordered_by_name || 'Ayurvedic Consultant'}</p>
                    <p>{configuredDays}/{chart.days.length} days configured</p>
                  </div>

                  {(chart.pathya || chart.apathya) && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {chart.pathya && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                          <p className="text-[11px] font-bold text-emerald-800">✓ Pathya (recommended)</p>
                          <p className="mt-1 text-xs text-slate-700">{chart.pathya}</p>
                        </div>
                      )}
                      {chart.apathya && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                          <p className="text-[11px] font-bold text-rose-800">✗ Apathya (avoid)</p>
                          <p className="mt-1 text-xs text-slate-700">{chart.apathya}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {chart.special_instructions && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Special instructions: </span>
                      {chart.special_instructions}
                    </p>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-teal-100 bg-teal-50/60">
                          <th className="whitespace-nowrap px-3 py-2 font-bold text-teal-900">Day</th>
                          {MEALS.map(meal => (
                            <th key={meal.type} className="min-w-[150px] px-3 py-2 font-bold text-teal-900">
                              {meal.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {chart.days.map(day => (
                          <tr key={day.day_no} className="align-top">
                            <td className="whitespace-nowrap px-3 py-2">
                              <span className="font-bold text-slate-800">Day {day.day_no}</span>
                              <span className="block text-[10px] text-slate-500">
                                {new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                              </span>
                            </td>
                            {MEALS.map(meal => {
                              const groups = mealGroups(day, meal.type)
                              return (
                                <td key={meal.type} className="px-3 py-2">
                                  {groups.length === 0 ? (
                                    <span className="text-[10px] text-slate-400">—</span>
                                  ) : (
                                    <div className="space-y-1">
                                      {groups.map(group => (
                                        <p key={group.group_code + group.group_name} className="text-slate-700">
                                          <span className="mr-1 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-bold text-slate-600">
                                            {group.group_code}
                                          </span>
                                          {group.items.join(', ')}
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

                  {chart.cancellation_reason && (
                    <p className="text-xs text-rose-600">Cancelled: {chart.cancellation_reason}</p>
                  )}
                  <p className="flex items-center gap-1 text-[10px] text-slate-400">
                    <UtensilsCrossed className="h-3 w-3" /> This chart is a record of your prescribed diet. Ask your doctor before changing it.
                  </p>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
