import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import { Plus, Trash2, Save, CalendarDays, Clock, User, Building2 } from 'lucide-react'
import { toast } from 'sonner'

interface Session {
  id?: string
  weekday: number
  start_time: string
  end_time: string
  is_active: boolean
}

interface MyDoctor {
  id: string
  full_name: string
  email: string
  department_name: string
  specialization: string
  designation: string
  is_active: boolean
}

interface Appointment {
  id: string
  patient_name: string
  appointment_date: string
  time_slot: string
  token_number: number
  status: string
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const emptySession = (weekday = 1): Session => ({
  weekday,
  start_time: '09:00',
  end_time: '17:00',
  is_active: true,
})

export default function MySchedule() {
  const [doctor, setDoctor] = useState<MyDoctor | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [upcoming, setUpcoming] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ data: { doctor: MyDoctor; schedules: Session[] } }>('/doctor-schedules/me')
      setDoctor(res.data.data.doctor)
      setSessions(res.data.data.schedules ?? [])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load your schedule'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    // The appointments endpoint applies the doctor's DataScope on the server,
    // so a doctor only ever receives their own appointments here.
    api.get<{ data: Appointment[] }>('/appointments')
      .then((r) => {
        const today = new Date().toISOString().slice(0, 10)
        const rows = (r.data.data ?? []).filter(
          (a) => a.appointment_date >= today && a.status !== 'CANCELLED' && a.status !== 'COMPLETED',
        )
        setUpcoming(rows.sort((a, b) => (a.appointment_date + a.time_slot).localeCompare(b.appointment_date + b.time_slot)))
      })
      .catch(() => setUpcoming([]))
  }, [])

  const grouped = useMemo(() => {
    const map = new Map<number, Session[]>()
    for (const s of sessions) {
      const list = map.get(s.weekday) ?? []
      list.push(s)
      map.set(s.weekday, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time))
    }
    return map
  }, [sessions])

  const updateSession = (index: number, patch: Partial<Session>) => {
    setSessions((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)))
  }

  const addSession = (weekday: number) => {
    setSessions((prev) => [...prev, emptySession(weekday)])
  }

  const removeSession = (index: number) => {
    setSessions((prev) => prev.filter((_, i) => i !== index))
  }

  const save = async () => {
    if (!doctor) return
    setSaving(true)
    setError('')
    try {
      // doctor_id is sent for payload completeness only; the backend always
      // overrides it with the authenticated doctor's own record.
      await api.post('/doctor-schedules/sync', {
        doctor_id: doctor.id,
        schedules: sessions.map((s) => ({
          weekday: s.weekday,
          start_time: s.start_time,
          end_time: s.end_time,
          is_active: s.is_active,
        })),
      })
      toast.success('Your schedule has been saved')
      await load()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to save your schedule')
      setError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Schedule"
        subtitle="Your weekly working sessions. Changes apply to new appointment bookings."
        action={
          <Button onClick={save} disabled={saving || !doctor}>
            <Save className="mr-1 h-4 w-4" /> {saving ? 'Saving…' : 'Save Schedule'}
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {doctor && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <User className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Doctor</p>
                <p className="font-semibold text-slate-800">{doctor.full_name}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-slate-400" />
              <div>
                <p className="text-sm text-slate-500">Department</p>
                <p className="font-medium text-slate-700">{doctor.department_name || '—'}</p>
              </div>
            </div>
            <div>
              <p className="text-sm text-slate-500">Specialization</p>
              <p className="font-medium text-slate-700">{doctor.specialization || '—'}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Status</p>
              <Badge>{doctor.is_active ? 'Active' : 'Inactive'}</Badge>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {WEEKDAYS.map((day, weekday) => {
          const list = grouped.get(weekday) ?? []
          const indices = sessions
            .map((s, i) => ({ s, i }))
            .filter(({ s }) => s.weekday === weekday)
            .map(({ i }) => i)
          return (
            <Card key={day} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-teal-700" />
                  <h3 className="font-semibold text-slate-800">{day}</h3>
                  {list.length === 0 ? <Badge>Day off</Badge> : <Badge>{list.length} session(s)</Badge>}
                </div>
                <Button variant="ghost" onClick={() => addSession(weekday)}>
                  <Plus className="mr-1 h-4 w-4" /> Add
                </Button>
              </div>

              {list.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">
                  No working sessions. Appointments cannot be booked for this day.
                </p>
              ) : (
                <div className="space-y-2">
                  {indices.map((index) => {
                    const s = sessions[index]
                    return (
                      <div key={index} className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 p-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-500">Start</label>
                          <Input
                            type="time"
                            value={s.start_time}
                            onChange={(e) => updateSession(index, { start_time: e.target.value })}
                          />
                        </div>
                        <Clock className="mb-2 h-4 w-4 text-slate-400" />
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-500">End</label>
                          <Input
                            type="time"
                            value={s.end_time}
                            onChange={(e) => updateSession(index, { end_time: e.target.value })}
                          />
                        </div>
                        <label className="mb-1 flex items-center gap-2 text-sm text-slate-600">
                          <input
                            type="checkbox"
                            checked={s.is_active}
                            onChange={(e) => updateSession(index, { is_active: e.target.checked })}
                          />
                          Active
                        </label>
                        <Button variant="ghost" onClick={() => removeSession(index)}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          )
        })}
      </div>

      {sessions.length === 0 && (
        <EmptyState message="No working sessions configured yet. Add a session for each working day." />
      )}

      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-teal-700" />
          <h3 className="font-semibold text-slate-800">Upcoming Appointments</h3>
          <Badge>{upcoming.length}</Badge>
        </div>
        {upcoming.length === 0 ? (
          <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">
            No upcoming appointments.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {upcoming.slice(0, 10).map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium text-slate-700">{a.patient_name}</p>
                  <p className="text-xs text-slate-500">
                    Token #{a.token_number} · {a.status}
                  </p>
                </div>
                <div className="text-sm text-slate-600">
                  {a.appointment_date} · {a.time_slot}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="text-xs text-slate-500">
        These are your own working hours. You cannot view or edit another doctor&apos;s schedule, employment
        status, or department from this page.
      </p>
    </div>
  )
}
