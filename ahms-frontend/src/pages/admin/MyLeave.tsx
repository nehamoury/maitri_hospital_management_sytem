import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Card, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import { Plus, Send, CalendarOff, CheckCircle2, XCircle, Clock } from 'lucide-react'
import { toast } from 'sonner'

interface Leave {
  id: string
  leave_type: string
  from_date: string
  to_date: string
  reason: string
  status: string
  rejected_reason?: string
  approved_by_name?: string
  approved_at?: string
  created_at: string
}

const LEAVE_TYPES = [
  { value: 'FULL_DAY', label: 'Full Day' },
  { value: 'FIRST_HALF', label: 'First Half' },
  { value: 'SECOND_HALF', label: 'Second Half' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'ADVANCE', label: 'Advance' },
]

type Tab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'

const today = () => new Date().toISOString().slice(0, 10)

export default function MyLeave() {
  const { user } = useAuth()
  const [selfDoctorId, setSelfDoctorId] = useState('')
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [tab, setTab] = useState<Tab>('ALL')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    leave_type: 'FULL_DAY',
    from_date: today(),
    to_date: today(),
    reason: '',
  })

  // Resolve the signed-in doctor's own id. The backend always overrides this
  // with the authenticated DataScope, so sending it is only for compatibility
  // with older deployed API builds that still require doctor_id in the body.
  useEffect(() => {
    let cancelled = false
    api.get<{ data: { doctor: { id: string } } }>('/doctor-schedules/me')
      .then((r) => { if (!cancelled) setSelfDoctorId(r.data.data.doctor.id) })
      .catch(() => {
        if (cancelled || !user?.email) return
        api.get<{ data: { id: string; email: string }[] }>('/doctors')
          .then((r) => {
            const match = (r.data.data ?? []).find(
              (d) => d.email?.toLowerCase() === user.email?.toLowerCase(),
            )
            if (match && !cancelled) setSelfDoctorId(match.id)
          })
          .catch(() => {})
      })
    return () => { cancelled = true }
  }, [user?.email])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ data: Leave[] }>('/doctor-leaves/history')
      setLeaves(res.data.data ?? [])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load your leave history'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(
    () => (tab === 'ALL' ? leaves : leaves.filter((l) => l.status === tab)),
    [leaves, tab],
  )

  const counts = useMemo(
    () => ({
      pending: leaves.filter((l) => l.status === 'PENDING').length,
      approved: leaves.filter((l) => l.status === 'APPROVED').length,
      rejected: leaves.filter((l) => l.status === 'REJECTED').length,
    }),
    [leaves],
  )

  const submit = async () => {
    setError('')
    if (!form.from_date) {
      setError('Please select a leave date')
      return
    }
    setSubmitting(true)
    try {
      // doctor_id is the authenticated doctor's own id; the backend still
      // overrides it from the session, so a spoofed value cannot escalate.
      await api.post('/doctor-leaves', {
        ...(selfDoctorId ? { doctor_id: selfDoctorId } : {}),
        leave_type: form.leave_type,
        from_date: form.from_date,
        to_date: form.to_date || form.from_date,
        reason: form.reason,
      })
      toast.success('Leave request submitted for approval')
      setShowForm(false)
      setForm({ leave_type: 'FULL_DAY', from_date: today(), to_date: today(), reason: '' })
      await load()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to apply leave')
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const statusIcon = (status: string) => {
    if (status === 'APPROVED') return <CheckCircle2 className="h-4 w-4 text-emerald-600" />
    if (status === 'REJECTED') return <XCircle className="h-4 w-4 text-red-600" />
    return <Clock className="h-4 w-4 text-amber-600" />
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="My Leave"
        subtitle="Apply for leave and track the approval status of your requests."
        action={
          <Button onClick={() => setShowForm((v) => !v)}>
            <Plus className="mr-1 h-4 w-4" /> Apply for Leave
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 border-l-4 border-l-amber-500 bg-amber-50/30 p-3.5 dark:bg-amber-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Pending</p>
            <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">{counts.pending}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 border-l-4 border-l-emerald-500 bg-emerald-50/30 p-3.5 dark:bg-emerald-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Approved</p>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{counts.approved}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 border-l-4 border-l-rose-500 bg-rose-50/30 p-3.5 dark:bg-rose-950/15">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
            <XCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Rejected</p>
            <p className="text-2xl font-bold text-rose-700 dark:text-rose-300">{counts.rejected}</p>
          </div>
        </Card>
      </div>

      {showForm && (
        <Card className="space-y-3 p-4">
          <h3 className="flex items-center gap-2 font-semibold text-slate-800">
            <CalendarOff className="h-4 w-4 text-teal-700" /> New Leave Request
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Leave Type</label>
              <select
                className="w-full rounded border px-3 py-2"
                value={form.leave_type}
                onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">Reason</label>
              <Input
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Enter leave reason"
              />
            </div>
            <div>
              <label className="text-sm font-medium">From Date</label>
              <Input
                type="date"
                value={form.from_date}
                onChange={(e) => setForm({ ...form, from_date: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium">To Date</label>
              <Input
                type="date"
                value={form.to_date}
                onChange={(e) => setForm({ ...form, to_date: e.target.value })}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            For First Half leave the morning sessions are blocked; for Second Half the afternoon sessions. Approved
            leave blocks new appointment bookings for the affected slots.
          </p>
          <div className="flex gap-2">
            <Button onClick={submit} disabled={submitting}>
              <Send className="mr-1 h-4 w-4" /> {submitting ? 'Submitting…' : 'Submit Request'}
            </Button>
            <Button variant="ghost" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((t) => (
          <Button key={t} variant={tab === t ? 'primary' : 'ghost'} onClick={() => setTab(t)}>
            {t}
          </Button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <EmptyState message={`No ${tab === 'ALL' ? '' : tab.toLowerCase() + ' '}leave requests`} />
      ) : (
        <Table headers={['Type', 'From', 'To', 'Reason', 'Status', 'Decision', 'Applied']}>
          {filtered.map((l) => (
            <tr key={l.id}>
              <td className="px-4 py-3">{l.leave_type.replace('_', ' ')}</td>
              <td className="px-4 py-3">{l.from_date}</td>
              <td className="px-4 py-3">{l.to_date}</td>
              <td className="px-4 py-3">{l.reason || '—'}</td>
              <td className="px-4 py-3">
                <span className="inline-flex items-center gap-1">
                  {statusIcon(l.status)} <Badge>{l.status}</Badge>
                </span>
              </td>
              <td className="px-4 py-3">
                {l.status === 'APPROVED' && l.approved_by_name
                  ? `Approved by ${l.approved_by_name}`
                  : l.status === 'REJECTED'
                    ? l.rejected_reason || 'Rejected'
                    : '—'}
              </td>
              <td className="px-4 py-3 text-slate-500">{new Date(l.created_at).toLocaleDateString()}</td>
            </tr>
          ))}
        </Table>
      )}

      <p className="text-xs text-slate-500">
        You can only view and apply for your own leave. Approval and rejection are performed by authorised hospital
        staff.
      </p>
    </div>
  )
}
