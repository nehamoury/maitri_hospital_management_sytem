import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { useAuth } from '../../lib/auth'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import {
  Plus,
  Check,
  X as XIcon,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  AlertCircle,
  ExternalLink,
} from 'lucide-react'
import { toast } from 'sonner'

interface Doctor {
  id: string
  full_name: string
  department_name?: string
}

interface Leave {
  id: string
  doctor_id: string
  doctor_name: string
  leave_type: string
  from_date: string
  to_date: string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string
  approved_by_name?: string
  rejected_reason?: string
  created_at: string
}

const LEAVE_TYPES = [
  { value: 'FULL_DAY', label: 'Full Day Leave' },
  { value: 'FIRST_HALF', label: 'First Half Leave' },
  { value: 'SECOND_HALF', label: 'Second Half Leave' },
  { value: 'EMERGENCY', label: 'Emergency Leave' },
  { value: 'ADVANCE', label: 'Advance Leave' },
]

function formatLeaveType(lt: string): string {
  return LEAVE_TYPES.find((t) => t.value === lt)?.label || lt.replace(/_/g, ' ')
}

function formatDateRange(from: string, to: string): { text: string; days: number } {
  const f = new Date(from + 'T00:00:00')
  const t = new Date((to || from) + 'T00:00:00')
  const diff = Math.max(1, Math.round((t.getTime() - f.getTime()) / 86400000) + 1)
  const fmt = (d: Date) =>
    isNaN(d.getTime())
      ? from
      : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  return {
    text: from === to || !to ? fmt(f) : `${fmt(f)} – ${fmt(t)}`,
    days: diff,
  }
}

function statusBadgeColor(status: string): 'amber' | 'green' | 'red' | 'slate' {
  if (status === 'APPROVED') return 'green'
  if (status === 'REJECTED') return 'red'
  if (status === 'PENDING') return 'amber'
  return 'slate'
}

export default function LeaveManagement() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const initialDoctorId = searchParams.get('doctor_id') || ''
  const isDoctor = user?.role_name === 'DOCTOR' || user?.role_name === 'PANCHAKARMA_DOCTOR'

  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [allLeaves, setAllLeaves] = useState<Leave[]>([])
  const [tab, setTab] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)
  const [error, setError] = useState('')

  // Apply Leave Modal
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({
    doctor_id: initialDoctorId,
    leave_type: 'FULL_DAY',
    from_date: '',
    to_date: '',
    reason: '',
  })

  // Reject Reason Modal
  const [rejectModal, setRejectModal] = useState<{ open: boolean; leave: Leave | null; reason: string }>({
    open: false,
    leave: null,
    reason: '',
  })

  const loadDoctors = useCallback(() => {
    if (isDoctor) return
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((r) => {
        const list = r.data.data || []
        setDoctors(list)
        if (!form.doctor_id && list.length > 0) {
          setForm((f) => ({ ...f, doctor_id: initialDoctorId || list[0].id }))
        }
      })
      .catch(() => {})
  }, [isDoctor, form.doctor_id, initialDoctorId])

  const loadLeaves = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ data: Leave[] }>('/doctor-leaves')
      .then((r) => setAllLeaves(r.data.data || []))
      .catch((e) => setError(errorMessage(e, 'Failed to load leaves')))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadDoctors()
  }, [loadDoctors])

  useEffect(() => {
    loadLeaves()
  }, [loadLeaves])

  const counts = useMemo(() => {
    let pending = 0
    let approved = 0
    let rejected = 0
    for (const l of allLeaves) {
      if (l.status === 'PENDING') pending++
      else if (l.status === 'APPROVED') approved++
      else if (l.status === 'REJECTED') rejected++
    }
    return { all: allLeaves.length, pending, approved, rejected }
  }, [allLeaves])

  const filteredLeaves = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return allLeaves.filter((l) => {
      if (tab !== 'ALL' && l.status !== tab) return false
      if (!q) return true
      return (
        l.doctor_name?.toLowerCase().includes(q) ||
        l.reason?.toLowerCase().includes(q) ||
        l.leave_type?.toLowerCase().includes(q)
      )
    })
  }, [allLeaves, tab, searchQuery])

  const submitLeave = async () => {
    if (!form.from_date) {
      toast.error('Please select a start date')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await api.post('/doctor-leaves', {
        doctor_id: form.doctor_id,
        leave_type: form.leave_type,
        from_date: form.from_date,
        to_date: form.to_date || form.from_date,
        reason: form.reason,
      })
      toast.success('Leave request submitted successfully')
      setShowModal(false)
      setForm((f) => ({ ...f, from_date: '', to_date: '', reason: '' }))
      setTab('PENDING')
      loadLeaves()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to apply leave')
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const approve = async (id: string) => {
    setActionId(id)
    try {
      await api.put(`/doctor-leaves/${id}/approve`, {})
      toast.success('Leave request approved')
      loadLeaves()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to approve leave')
      setError(msg)
      toast.error(msg)
    } finally {
      setActionId(null)
    }
  }

  const confirmReject = async () => {
    if (!rejectModal.leave) return
    setActionId(rejectModal.leave.id)
    try {
      await api.put(`/doctor-leaves/${rejectModal.leave.id}/reject`, {
        reason: rejectModal.reason,
      })
      toast.info('Leave request rejected')
      setRejectModal({ open: false, leave: null, reason: '' })
      loadLeaves()
    } catch (e) {
      const msg = errorMessage(e, 'Failed to reject leave')
      setError(msg)
      toast.error(msg)
    } finally {
      setActionId(null)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Leave Management"
        subtitle="Apply, review, approve, and manage doctor leave requests."
        action={
          <div className="flex items-center gap-2">
            <Link to="/admin/availability-calendar">
              <Button variant="outline" className="text-xs h-9 px-3">
                <ExternalLink className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Availability Calendar
              </Button>
            </Link>
            <Button onClick={() => setShowModal(true)} className="text-xs h-9 px-4">
              <Plus className="h-4 w-4" /> Apply Leave
            </Button>
          </div>
        }
      />

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setTab('PENDING')}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            tab === 'PENDING'
              ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20 shadow-xs'
              : 'border-border bg-card hover:bg-muted/20'
          }`}
        >
          <div className="h-10 w-10 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Pending Approval
            </p>
            <p className="text-xl font-bold text-amber-700 dark:text-amber-400">{counts.pending}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('APPROVED')}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            tab === 'APPROVED'
              ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/20 shadow-xs'
              : 'border-border bg-card hover:bg-muted/20'
          }`}
        >
          <div className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Approved Leaves
            </p>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{counts.approved}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('REJECTED')}
          className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            tab === 'REJECTED'
              ? 'border-red-300 bg-red-50/60 dark:bg-red-950/20 shadow-xs'
              : 'border-border bg-card hover:bg-muted/20'
          }`}
        >
          <div className="h-10 w-10 rounded-xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <XCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Rejected Requests
            </p>
            <p className="text-xl font-bold text-red-600 dark:text-red-400">{counts.rejected}</p>
          </div>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter & Tabs Bar */}
      <Card className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-border bg-muted/30 p-1 self-start max-w-full">
          {(
            [
              { key: 'ALL', label: 'All', count: counts.all },
              { key: 'PENDING', label: 'Pending', count: counts.pending },
              { key: 'APPROVED', label: 'Approved', count: counts.approved },
              { key: 'REJECTED', label: 'Rejected', count: counts.rejected },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                tab === t.key
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  tab === t.key ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search doctor or reason..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 py-1.5 text-xs h-9"
            />
          </div>
          <Button variant="secondary" className="h-9 px-3 text-xs" onClick={loadLeaves} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2">
            <Spinner />
            <p className="text-xs text-muted-foreground">Loading leave requests...</p>
          </div>
        ) : filteredLeaves.length === 0 ? (
          <EmptyState message={`No ${tab.toLowerCase()} leave requests found`} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left">
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Doctor</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Leave Type</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Dates</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Reason</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Status</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Reviewed By</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredLeaves.map((l) => {
                  const dr = formatDateRange(l.from_date, l.to_date)
                  return (
                    <tr key={l.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {l.doctor_name?.charAt(0) || 'D'}
                          </div>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {l.doctor_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {formatLeaveType(l.leave_type)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-100">{dr.text}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {dr.days} {dr.days === 1 ? 'day' : 'days'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-[240px]">
                        <p className="text-slate-700 dark:text-slate-300 truncate" title={l.reason}>
                          {l.reason || '-'}
                        </p>
                        {l.rejected_reason && (
                          <p className="text-[11px] text-red-600 mt-0.5 truncate" title={l.rejected_reason}>
                            Note: {l.rejected_reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge color={statusBadgeColor(l.status)}>{l.status}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {l.approved_by_name || '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {tab === 'PENDING' && (
                          <Can permission="doctor.update">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                onClick={() => approve(l.id)}
                                disabled={actionId === l.id}
                                className="h-8 px-3 text-xs"
                                title="Approve Leave"
                              >
                                <Check className="h-3.5 w-3.5" /> Approve
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={() => setRejectModal({ open: true, leave: l, reason: '' })}
                                disabled={actionId === l.id}
                                className="h-8 px-3 text-xs text-red-600 hover:bg-red-50 hover:border-red-200"
                                title="Reject Leave"
                              >
                                <XIcon className="h-3.5 w-3.5" /> Reject
                              </Button>
                            </div>
                          </Can>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* MODAL: Apply Leave */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                  <Calendar className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                    Apply Doctor Leave
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {isDoctor
                      ? 'Leave requests are recorded against your own profile.'
                      : 'Submit a leave request on behalf of a doctor.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {!isDoctor && (
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                    Doctor
                  </label>
                  <select
                    className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
                    value={form.doctor_id}
                    onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Leave Type
                </label>
                <select
                  className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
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
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  From Date
                </label>
                <Input
                  type="date"
                  value={form.from_date}
                  onChange={(e) => setForm({ ...form, from_date: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  To Date
                </label>
                <Input
                  type="date"
                  value={form.to_date}
                  min={form.from_date}
                  onChange={(e) => setForm({ ...form, to_date: e.target.value })}
                />
              </div>

              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Reason
                </label>
                <Input
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Enter leave reason (e.g. Personal, Medical, Conference)..."
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button variant="secondary" className="text-xs" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button className="text-xs" onClick={submitLeave} disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Leave Request'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Reject Reason */}
      {rejectModal.open && rejectModal.leave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  Reject Leave Request
                </h3>
                <p className="text-xs text-muted-foreground">
                  {rejectModal.leave.doctor_name} • {rejectModal.leave.from_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModal({ open: false, leave: null, reason: '' })}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                Rejection Reason (Optional)
              </label>
              <Input
                autoFocus
                value={rejectModal.reason}
                onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder="e.g. High OPD load on this date..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                className="text-xs"
                onClick={() => setRejectModal({ open: false, leave: null, reason: '' })}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                className="text-xs"
                onClick={confirmReject}
                disabled={actionId === rejectModal.leave.id}
              >
                Confirm Rejection
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
