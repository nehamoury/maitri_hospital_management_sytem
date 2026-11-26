import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import {
  ArrowLeftRight,
  Calendar,
  RefreshCw,
  Ticket,
  User,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'

interface Affected {
  id: string
  patient_id: string
  patient_name: string
  doctor_id: string
  appointment_date: string
  time_slot: string
  token_number: number
  status: string
  reason: string
}

interface Doctor {
  id: string
  full_name: string
  department_name?: string
}

const STANDARD_SLOTS = [
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM',
  '05:30 PM',
  '06:00 PM',
]

function formatReadableDate(ymd: string): string {
  const dt = new Date(ymd + 'T00:00:00')
  if (isNaN(dt.getTime())) return ymd
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function AppointmentReassignment() {
  const today = new Date().toISOString().slice(0, 10)
  const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)

  const [doctorId, setDoctorId] = useState('')
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(plus7)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [items, setItems] = useState<Affected[]>([])
  const [loading, setLoading] = useState(false)
  const [reassigningId, setReassigningId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [edits, setEdits] = useState<
    Record<string, { doctor_id: string; appointment_date: string; time_slot: string }>
  >({})

  useEffect(() => {
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((r) => setDoctors(r.data.data || []))
      .catch(() => {})
  }, [])

  const load = useCallback(() => {
    if (!doctorId) {
      setItems([])
      return
    }
    setLoading(true)
    setError('')
    api
      .get<{ data: Affected[] }>(`/affected-appointments?doctor_id=${doctorId}&from=${from}&to=${to}`)
      .then((r) => {
        const list = r.data.data || []
        setItems(list)
        const nextEdits: Record<
          string,
          { doctor_id: string; appointment_date: string; time_slot: string }
        > = {}
        for (const a of list) {
          nextEdits[a.id] = {
            doctor_id: a.doctor_id,
            appointment_date: a.appointment_date,
            time_slot: a.time_slot || '10:00 AM',
          }
        }
        setEdits(nextEdits)
      })
      .catch((e) => setError(errorMessage(e, 'Failed to load affected appointments')))
      .finally(() => setLoading(false))
  }, [doctorId, from, to])

  useEffect(() => {
    load()
  }, [load])

  const reassign = async (id: string) => {
    const payload = edits[id]
    if (!payload) return
    setReassigningId(id)
    setError('')
    try {
      await api.put(`/appointments/${id}/reassign`, payload)
      toast.success('Appointment reassigned successfully')
      load()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to reassign appointment')
      setError(msg)
      toast.error(msg)
    } finally {
      setReassigningId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Appointment Reassignment"
        subtitle="Transfer scheduled appointments to another available doctor, date, or slot when a doctor is on leave or off-duty."
        action={
          <div className="flex items-center gap-2">
            <Link to="/admin/availability-calendar">
              <Button variant="outline" className="text-xs h-9 px-3">
                <Calendar className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Availability Calendar
              </Button>
            </Link>
            <Link to="/admin/leave-management">
              <Button variant="outline" className="text-xs h-9 px-3">
                <ExternalLink className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Leave Management
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
              Doctor (Whose Appointments to Check)
            </label>
            <select
              className="w-full h-10 rounded-xl border border-border bg-muted/30 px-3 text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
            >
              <option value="">-- Select Doctor --</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                  {d.department_name ? ` (${d.department_name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
              From Date
            </label>
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 py-2 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
              To Date
            </label>
            <Input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 py-2 text-sm"
            />
          </div>

          <div className="lg:col-span-1 flex justify-end">
            <Button
              variant="secondary"
              onClick={load}
              disabled={!doctorId || loading}
              className="h-10 w-full lg:w-auto px-3.5 text-xs"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </Card>

      {/* Content */}
      {loading ? (
        <Card className="py-16 flex flex-col items-center justify-center gap-2">
          <Spinner />
          <p className="text-xs text-muted-foreground">Checking scheduled appointments...</p>
        </Card>
      ) : !doctorId ? (
        <Card className="p-10">
          <EmptyState message="Select a doctor above to view and reassign their scheduled appointments." />
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-10">
          <div className="flex flex-col items-center justify-center text-center gap-2 py-4">
            <div className="h-11 w-11 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              No Affected Appointments
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              There are no scheduled appointments for this doctor between{' '}
              <strong>{formatReadableDate(from)}</strong> and <strong>{formatReadableDate(to)}</strong>.
            </p>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-muted/20 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Found <strong>{items.length}</strong> scheduled appointment{items.length === 1 ? '' : 's'}
            </span>
            <Badge color="amber">Pending Reassignment</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm min-w-[880px]">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left">
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Patient & Token</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Current Schedule</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">New Doctor</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">New Date</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">New Slot</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((a) => {
                  const rowEdit = edits[a.id] || {
                    doctor_id: a.doctor_id,
                    appointment_date: a.appointment_date,
                    time_slot: a.time_slot || '10:00 AM',
                  }
                  const slotChoices = STANDARD_SLOTS.includes(rowEdit.time_slot)
                    ? STANDARD_SLOTS
                    : [rowEdit.time_slot, ...STANDARD_SLOTS]

                  return (
                    <tr key={a.id} className="hover:bg-muted/15 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {a.patient_name?.charAt(0) || <User className="h-3.5 w-3.5" />}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              {a.patient_name}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                              <span className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 dark:text-teal-400">
                                <Ticket className="h-3 w-3" /> #{a.token_number}
                              </span>
                              {a.reason && <span className="truncate max-w-[160px]">• {a.reason}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-100">
                          {formatReadableDate(a.appointment_date)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{a.time_slot || '-'}</div>
                      </td>

                      <td className="px-4 py-3.5">
                        <select
                          className="h-9 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500 max-w-[200px]"
                          value={rowEdit.doctor_id}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [a.id]: { ...rowEdit, doctor_id: e.target.value },
                            }))
                          }
                        >
                          {doctors.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.full_name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3.5">
                        <Input
                          type="date"
                          value={rowEdit.appointment_date}
                          min={today}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [a.id]: { ...rowEdit, appointment_date: e.target.value },
                            }))
                          }
                          className="h-9 py-1 text-xs w-36"
                        />
                      </td>

                      <td className="px-4 py-3.5">
                        <select
                          className="h-9 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
                          value={rowEdit.time_slot}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [a.id]: { ...rowEdit, time_slot: e.target.value },
                            }))
                          }
                        >
                          {slotChoices.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <Button
                          onClick={() => reassign(a.id)}
                          disabled={reassigningId === a.id}
                          className="h-9 px-3.5 text-xs"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          {reassigningId === a.id ? 'Saving...' : 'Reassign'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
