import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
import {
  RefreshCw,
  Search,
  Calendar,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  ExternalLink,
} from 'lucide-react'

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

interface Doctor {
  id: string
  full_name: string
}

const LEAVE_LABELS: Record<string, string> = {
  FULL_DAY: 'Full Day Leave',
  FIRST_HALF: 'First Half Leave',
  SECOND_HALF: 'Second Half Leave',
  EMERGENCY: 'Emergency Leave',
  ADVANCE: 'Advance Leave',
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

export default function LeaveHistory() {
  const [doctorId, setDoctorId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((r) => setDoctors(r.data.data || []))
      .catch(() => {})
  }, [])

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const q = doctorId ? `/doctor-leaves?doctor_id=${doctorId}` : '/doctor-leaves'
    api
      .get<{ data: Leave[] }>(q)
      .then((r) => setLeaves(r.data.data || []))
      .catch((e) => setError(errorMessage(e, 'Failed to load history')))
      .finally(() => setLoading(false))
  }, [doctorId])

  useEffect(() => {
    load()
  }, [load])

  const stats = useMemo(() => {
    let approved = 0
    let pending = 0
    let rejected = 0
    for (const l of leaves) {
      if (l.status === 'APPROVED') approved++
      else if (l.status === 'PENDING') pending++
      else if (l.status === 'REJECTED') rejected++
    }
    return { total: leaves.length, approved, pending, rejected }
  }, [leaves])

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return leaves.filter((l) => {
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false
      if (!q) return true
      return (
        l.doctor_name?.toLowerCase().includes(q) ||
        l.reason?.toLowerCase().includes(q) ||
        l.leave_type?.toLowerCase().includes(q)
      )
    })
  }, [leaves, statusFilter, searchQuery])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Leave History"
        subtitle="Complete audit log of doctor leave requests, approvals, and rejections."
        action={
          <div className="flex items-center gap-2">
            <Link to="/admin/leave-management">
              <Button variant="outline" className="text-xs h-9 px-3">
                <Calendar className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Leave Management
              </Button>
            </Link>
            <Link to="/admin/availability-calendar">
              <Button variant="outline" className="text-xs h-9 px-3">
                <ExternalLink className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Availability Calendar
              </Button>
            </Link>
          </div>
        }
      />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-card">
          <div className="h-9 w-9 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total</p>
            <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{stats.total}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-card">
          <div className="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Approved</p>
            <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{stats.approved}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-card">
          <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Pending</p>
            <p className="text-lg font-bold text-amber-700 dark:text-amber-400">{stats.pending}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-2xl border border-border bg-card">
          <div className="h-9 w-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <XCircle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Rejected</p>
            <p className="text-lg font-bold text-red-600 dark:text-red-400">{stats.rejected}</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {/* Filter Bar */}
      <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
          >
            <option value="">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-border bg-muted/30 p-1">
            {(['ALL', 'APPROVED', 'PENDING', 'REJECTED'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === s
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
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
          <Button variant="secondary" className="h-9 px-3 text-xs" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </Card>

      {/* History Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2">
            <Spinner />
            <p className="text-xs text-muted-foreground">Loading leave history...</p>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState message="No leave history records found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm min-w-[680px]">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left">
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Doctor</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Leave Type</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Dates</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Reason</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Status</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Reviewed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((l) => {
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
                          {LEAVE_LABELS[l.leave_type] || l.leave_type.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-100">{dr.text}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {dr.days} {dr.days === 1 ? 'day' : 'days'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-[260px]">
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
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
