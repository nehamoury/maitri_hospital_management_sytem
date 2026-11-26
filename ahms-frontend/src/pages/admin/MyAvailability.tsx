import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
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
    if (status === 'On Leave') return 'bg-red-50 text-red-700 border-red-200'
    if (status === 'Half Day') return 'bg-amber-50 text-amber-700 border-amber-200'
    if (status === 'Not Scheduled') return 'bg-slate-100 text-slate-600 border-slate-200'
    return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }

  return (
    <div className="space-y-6">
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
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="mb-1 block text-sm font-medium">From</label>
          <Input
            type="date"
            value={from}
            onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">To</label>
          <Input type="date" value={to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
        </div>
        <Button onClick={load} disabled={loading}>
          <CalendarRange className="mr-1 h-4 w-4" /> Show
        </Button>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="flex items-center gap-3 p-4">
          <CalendarCheck2 className="h-7 w-7 text-emerald-500" />
          <div>
            <p className="text-sm text-slate-500">Available</p>
            <p className="text-xl font-semibold text-slate-800">{counts.available}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Clock3 className="h-7 w-7 text-amber-500" />
          <div>
            <p className="text-sm text-slate-500">Half day</p>
            <p className="text-xl font-semibold text-slate-800">{counts.half}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <CalendarX2 className="h-7 w-7 text-red-500" />
          <div>
            <p className="text-sm text-slate-500">On leave</p>
            <p className="text-xl font-semibold text-slate-800">{counts.leave}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <CalendarRange className="h-7 w-7 text-slate-400" />
          <div>
            <p className="text-sm text-slate-500">Day off</p>
            <p className="text-xl font-semibold text-slate-800">{counts.off}</p>
          </div>
        </Card>
      </div>

      {loading ? (
        <Spinner />
      ) : entries.length === 0 ? (
        <EmptyState message="No availability data for the selected period" />
      ) : (
        <Table headers={['Date', 'Day', 'Status', 'Leave Type']}>
          {entries.map((e, index) => (
            <tr key={`${e.doctor_id}-${e.date}-${index}`}>
              <td className="px-4 py-3">{e.date}</td>
              <td className="px-4 py-3">{new Date(e.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long' })}</td>
              <td className="px-4 py-3">
                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeFor(e.status)}`}>
                  {e.status}
                </span>
              </td>
              <td className="px-4 py-3">
                {e.leave_type ? <Badge>{e.leave_type.replace('_', ' ')}</Badge> : '—'}
              </td>
            </tr>
          ))}
        </Table>
      )}

      <p className="text-xs text-slate-500">
        This calendar reflects your own schedule and approved leave only. Appointment bookings are validated on the
        server against these rules.
      </p>
    </div>
  )
}
