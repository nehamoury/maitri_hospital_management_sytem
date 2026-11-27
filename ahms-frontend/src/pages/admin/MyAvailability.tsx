import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import { CalendarRange, CalendarCheck2, CalendarX2, Clock3 } from 'lucide-react'

interface AvailabilityEntry {
  doctor_id: string
  doctor_name: string
  date: string
  status: string
  leave_type?: string
}

const iso = (d: Date) => d.toISOString().slice(0, 10)

function defaultRange() {
  const from = new Date()
  const to = new Date()
  to.setDate(to.getDate() + 13)
  return { from: iso(from), to: iso(to) }
}

export default function MyAvailability() {
  const [{ from, to }, setRange] = useState(defaultRange)
  const [entries, setEntries] = useState<AvailabilityEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // No doctor_id: the backend limits the response to the authenticated
      // doctor's own availability.
      const res = await api.get<{ data: AvailabilityEntry[] }>(
        `/doctor-availability?from=${from}&to=${to}`,
      )
      setEntries(res.data.data ?? [])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load your availability'))
    } finally {
      setLoading(false)
    }
  }, [from, to])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(() => {
    const out = { available: 0, leave: 0, off: 0, half: 0 }
    for (const e of entries) {
      if (e.status === 'On Leave') out.leave += 1
      else if (e.status === 'Half Day') out.half += 1
      else if (e.status === 'Not Scheduled') out.off += 1
      else out.available += 1
    }
    return out
  }, [entries])

  const badgeFor = (status: string) => {
    if (status === 'On Leave') return 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
    if (status === 'Half Day') return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    if (status === 'Not Scheduled') return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
    return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
  }

  const cardThemeFor = (status: string) => {
    if (status === 'On Leave') return 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20'
    if (status === 'Half Day') return 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20'
    if (status === 'Not Scheduled') return 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40'
    return 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="My Availability"
        subtitle="Your working days and approved leave for the selected period."
        action={
          <Button onClick={load} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="flex items-center gap-3.5 border-l-4 border-l-emerald-500 bg-emerald-50/30 p-4 dark:bg-emerald-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Available</p>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{counts.available}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3.5 border-l-4 border-l-amber-500 bg-amber-50/30 p-4 dark:bg-amber-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
            <Clock3 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Half day</p>
            <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">{counts.half}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3.5 border-l-4 border-l-rose-500 bg-rose-50/30 p-4 dark:bg-rose-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
            <CalendarX2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">On leave</p>
            <p className="text-2xl font-bold text-rose-700 dark:text-rose-300">{counts.leave}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3.5 border-l-4 border-l-slate-400 bg-slate-50/40 p-4 dark:bg-slate-900/30">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <CalendarRange className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Day off</p>
            <p className="text-2xl font-bold text-slate-700 dark:text-slate-200">{counts.off}</p>
          </div>
        </Card>
      </div>

      <Card className="flex flex-wrap items-end justify-between gap-4 px-5 py-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">From</label>
            <Input
              type="date"
              value={from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
              className="!h-9 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">To</label>
            <Input
              type="date"
              value={to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
              className="!h-9 text-xs"
            />
          </div>
          <Button onClick={load} disabled={loading} className="!h-9 !px-4 text-xs">
            <CalendarRange className="mr-1.5 h-3.5 w-3.5" /> Show
          </Button>
        </div>
        <span className="text-xs font-medium text-slate-500">{entries.length} day(s) in range</span>
      </Card>

      {loading ? (
        <Spinner />
      ) : entries.length === 0 ? (
        <EmptyState message="No availability data for the selected period" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {entries.map((e, index) => {
            const d = new Date(e.date + 'T00:00:00')
            const dayShort = d.toLocaleDateString(undefined, { weekday: 'short' })
            const dateLabel = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
            return (
              <div
                key={`${e.doctor_id}-${e.date}-${index}`}
                className={`flex min-h-[92px] flex-col justify-between rounded-xl border p-3.5 transition-shadow hover:shadow-sm ${cardThemeFor(e.status)}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {dayShort}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{dateLabel}</span>
                </div>
                <div className="mt-2.5 flex flex-col gap-1">
                  <span className={`inline-flex w-fit rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeFor(e.status)}`}>
                    {e.status}
                  </span>
                  {e.leave_type && (
                    <Badge color="amber">{e.leave_type.replace('_', ' ')}</Badge>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <p className="text-xs text-slate-500">
        This calendar reflects your own schedule and approved leave only. Appointment bookings are validated on the
        server against these rules.
      </p>
    </div>
  )
}
