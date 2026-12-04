import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Card, Badge, EmptyState, Spinner, PageHeader, Button } from '../../components/ui'
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  RefreshCw,
  CheckCircle2,
  Clock,
  PlaneTakeoff,
  Moon,
  LayoutGrid,
  List,
  User,
  ExternalLink,
} from 'lucide-react'

interface Entry {
  doctor_id: string
  doctor_name: string
  date: string
  status: 'Available' | 'Half Day' | 'On Leave' | 'Not Scheduled' | string
  leave_type?: string
}

interface Doctor {
  id: string
  full_name: string
  department_name?: string
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function toYMD(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatReadableDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function statusMeta(status: string) {
  switch (status) {
    case 'Available':
      return {
        pill: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/50',
        cellBg: 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/70',
        dot: 'bg-emerald-500',
        badgeColor: 'green' as const,
        icon: CheckCircle2,
      }
    case 'Half Day':
      return {
        pill: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/50',
        cellBg: 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80',
        dot: 'bg-amber-500',
        badgeColor: 'amber' as const,
        icon: Clock,
      }
    case 'On Leave':
      return {
        pill: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/50',
        cellBg: 'bg-red-50/60 dark:bg-red-950/20 border-red-200/70',
        dot: 'bg-red-500',
        badgeColor: 'red' as const,
        icon: PlaneTakeoff,
      }
    default:
      return {
        pill: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        cellBg: 'bg-muted/30 border-border/60',
        dot: 'bg-slate-400',
        badgeColor: 'slate' as const,
        icon: Moon,
      }
  }
}

export default function AvailabilityCalendar() {
  const { user } = useAuth()
  const isDoctor = user?.role_name === 'DOCTOR' || user?.role_name === 'PANCHAKARMA_DOCTOR'

  const todayDate = useMemo(() => new Date(), [])
  const todayStr = useMemo(() => toYMD(todayDate), [todayDate])

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>({
    year: todayDate.getFullYear(),
    month: todayDate.getMonth(), // 0-indexed
  })
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [doctorId, setDoctorId] = useState('')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar')
  const [listPage, setListPage] = useState(1)
  const LIST_PAGE_SIZE = 15

  useEffect(() => {
    setListPage(1)
  }, [doctorId, viewMonth, viewMode])

  useEffect(() => {
    if (isDoctor) return
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((r) => setDoctors(r.data.data || []))
      .catch(() => {})
  }, [isDoctor])

  const monthRange = useMemo(() => {
    const first = new Date(viewMonth.year, viewMonth.month, 1)
    const last = new Date(viewMonth.year, viewMonth.month + 1, 0)
    return {
      from: toYMD(first),
      to: toYMD(last),
      monthLabel: first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    }
  }, [viewMonth])

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    const q = `/doctor-availability?from=${monthRange.from}&to=${monthRange.to}${
      doctorId ? `&doctor_id=${doctorId}` : ''
    }`
    api
      .get<{ data: Entry[] }>(q)
      .then((r) => setEntries(r.data.data || []))
      .catch((e) => setError(errorMessage(e, 'Failed to load availability')))
      .finally(() => setLoading(false))
  }, [monthRange.from, monthRange.to, doctorId])

  useEffect(() => {
    load()
  }, [load])

  // Group entries by date string YYYY-MM-DD
  const entriesByDate = useMemo(() => {
    const map = new Map<string, Entry[]>()
    for (const e of entries) {
      const list = map.get(e.date) || []
      list.push(e)
      map.set(e.date, list)
    }
    return map
  }, [entries])

  // Build 35 or 42 calendar cells starting Monday
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1)
    const lastOfMonth = new Date(viewMonth.year, viewMonth.month + 1, 0)
    // JS getDay(): 0=Sun..6=Sat -> convert to Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7
    const totalDaysInMonth = lastOfMonth.getDate()
    const totalCells = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7

    const cells: { date: string; dayNum: number; inMonth: boolean }[] = []
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(viewMonth.year, viewMonth.month, 1 - startOffset + i)
      cells.push({
        date: toYMD(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === viewMonth.month,
      })
    }
    return cells
  }, [viewMonth])

  const selectedDayEntries = useMemo(() => {
    return entriesByDate.get(selectedDate) || []
  }, [entriesByDate, selectedDate])

  // Monthly summary counts
  const monthSummary = useMemo(() => {
    let available = 0
    let halfDay = 0
    let onLeave = 0
    let notScheduled = 0
    for (const e of entries) {
      if (e.status === 'Available') available++
      else if (e.status === 'Half Day') halfDay++
      else if (e.status === 'On Leave') onLeave++
      else notScheduled++
    }
    return { available, halfDay, onLeave, notScheduled }
  }, [entries])

  const prevMonth = () => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month - 1, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  const nextMonth = () => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + 1, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })
  }

  const goToday = () => {
    setViewMonth({ year: todayDate.getFullYear(), month: todayDate.getMonth() })
    setSelectedDate(todayStr)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Availability Calendar"
        subtitle={
          isDoctor
            ? 'Monthly overview of your OPD shifts, day-offs, and approved leaves.'
            : 'Monthly doctor availability, scheduled shifts, day-offs, and leave status.'
        }
        action={
          <div className="flex items-center gap-2">
            {!isDoctor && (
              <Link to="/admin/doctor-schedule">
                <Button variant="outline" className="text-xs h-9 px-3">
                  <CalendarIcon className="h-3.5 w-3.5 mr-1 text-teal-600" />
                  Doctor Schedule
                </Button>
              </Link>
            )}
            <Link to={isDoctor ? '/admin/my-leave' : '/admin/leave-management'}>
              <Button variant="outline" className="text-xs h-9 px-3">
                <ExternalLink className="h-3.5 w-3.5 mr-1 text-teal-600" />
                Leave Requests
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Top Controls Bar */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Month Navigator */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center rounded-xl border border-border bg-muted/30 p-1">
              <button
                type="button"
                onClick={prevMonth}
                className="p-1.5 rounded-lg hover:bg-card text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-3 text-sm font-bold text-slate-800 dark:text-slate-100 min-w-[140px] text-center">
                {monthRange.monthLabel}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                className="p-1.5 rounded-lg hover:bg-card text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <Button variant="secondary" className="text-xs h-9 px-3" onClick={goToday}>
              Today
            </Button>

            {!isDoctor && (
              <select
                className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
              >
                <option value="">All Active Doctors ({doctors.length})</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Right: View Switcher & Refresh */}
          <div className="flex items-center gap-2 flex-wrap justify-between lg:justify-end">
            <div className="inline-flex rounded-xl border border-border bg-muted/30 p-1">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
            </div>

            <Button variant="secondary" className="text-xs h-9 px-3" onClick={load} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Legend & Monthly Summary */}
        <div className="mt-3 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Available <strong>({monthSummary.available})</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Half Day <strong>({monthSummary.halfDay})</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
              On Leave <strong>({monthSummary.onLeave})</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              Day Off / Not Scheduled <strong>({monthSummary.notScheduled})</strong>
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Click any date to inspect doctor-wise availability
          </span>
        </div>
      </Card>

      {loading && entries.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2">
          <Spinner />
          <p className="text-xs text-muted-foreground">Loading calendar availability...</p>
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Calendar Grid (8 cols on xl) */}
          <Card className="xl:col-span-8 p-3 sm:p-4 overflow-hidden">
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[560px]">
            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1.5 mb-1.5">
              {WEEKDAY_HEADERS.map((day) => (
                <div
                  key={day}
                  className={`py-2 text-center text-[11px] font-bold uppercase tracking-wider rounded-lg ${
                    day === 'Sun'
                      ? 'text-red-500/80 bg-red-50/40 dark:bg-red-950/10'
                      : 'text-muted-foreground bg-muted/30'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Day Cells */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell) => {
                const dayEntries = entriesByDate.get(cell.date) || []
                const isToday = cell.date === todayStr
                const isSelected = cell.date === selectedDate

                const availCount = dayEntries.filter((e) => e.status === 'Available').length
                const halfCount = dayEntries.filter((e) => e.status === 'Half Day').length
                const leaveCount = dayEntries.filter((e) => e.status === 'On Leave').length
                const offCount = dayEntries.filter((e) => e.status === 'Not Scheduled').length

                // If single doctor selected (or doctor role), tint the cell directly
                const singleEntry =
                  (doctorId || isDoctor) && dayEntries.length === 1 ? dayEntries[0] : null
                const singleMeta = singleEntry ? statusMeta(singleEntry.status) : null

                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDate(cell.date)}
                    className={`min-h-[82px] sm:min-h-[96px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      !cell.inMonth
                        ? 'opacity-35 bg-muted/10 border-border/30'
                        : singleMeta
                        ? singleMeta.cellBg
                        : 'bg-card border-border hover:border-teal-400/60'
                    } ${
                      isSelected
                        ? 'ring-2 ring-teal-600 border-teal-600 shadow-sm'
                        : isToday
                        ? 'ring-1 ring-teal-500/70'
                        : ''
                    }`}
                  >
                    {/* Date Number + Today badge */}
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-xs font-bold ${
                          isToday
                            ? 'bg-teal-600 text-white'
                            : cell.inMonth
                            ? 'text-slate-800 dark:text-slate-100'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {isToday && (
                        <span className="hidden sm:inline text-[9px] font-bold uppercase text-teal-700 dark:text-teal-400">
                          Today
                        </span>
                      )}
                    </div>

                    {/* Cell Body */}
                    {cell.inMonth && dayEntries.length > 0 && (
                      <div className="mt-1 space-y-1 w-full">
                        {singleEntry ? (
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border truncate max-w-full ${singleMeta?.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${singleMeta?.dot}`} />
                              <span className="truncate">{singleEntry.status}</span>
                            </span>
                            {singleEntry.leave_type && (
                              <p className="text-[9px] text-muted-foreground truncate mt-0.5 pl-0.5">
                                {singleEntry.leave_type.replace('_', ' ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            {availCount > 0 && (
                              <div className="flex items-center justify-between px-1.5 py-0.5 rounded bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
                                <span className="truncate">Avail</span>
                                <span>{availCount}</span>
                              </div>
                            )}
                            {halfCount > 0 && (
                              <div className="flex items-center justify-between px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                <span className="truncate">Half</span>
                                <span>{halfCount}</span>
                              </div>
                            )}
                            {leaveCount > 0 && (
                              <div className="flex items-center justify-between px-1.5 py-0.5 rounded bg-red-100/80 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-[10px] font-semibold">
                                <span className="truncate">Leave</span>
                                <span>{leaveCount}</span>
                              </div>
                            )}
                            {offCount > 0 && (
                              <div className="flex items-center justify-between px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                                <span className="truncate">Off</span>
                                <span>{offCount}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
              </div>
            </div>
          </Card>

          {/* Selected Date Breakdown Panel (4 cols on xl) */}
          <Card className="xl:col-span-4 p-4 sm:p-5 space-y-4">
            <div className="border-b border-border pb-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Selected Date
              </p>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                {formatReadableDate(selectedDate)}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {selectedDayEntries.length} doctor record
                {selectedDayEntries.length === 1 ? '' : 's'}
              </p>
            </div>

            {selectedDayEntries.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No availability data for this date. Try selecting a date in{' '}
                <strong>{monthRange.monthLabel}</strong>.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {selectedDayEntries.map((item) => {
                  const meta = statusMeta(item.status)
                  const Icon = meta.icon
                  return (
                    <div
                      key={`${item.doctor_id}-${item.date}`}
                      className="p-3 rounded-xl border border-border bg-muted/15 hover:bg-card transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {item.doctor_name?.charAt(0) || <User className="h-3.5 w-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {item.doctor_name}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {item.leave_type
                              ? `Leave: ${item.leave_type.replace('_', ' ')}`
                              : item.status === 'Not Scheduled'
                              ? 'Weekly Day Off'
                              : item.status === 'Available'
                              ? 'Regular OPD Shift'
                              : 'Partial Availability'}
                          </p>
                        </div>
                      </div>
                      <Badge color={meta.badgeColor}>
                        <Icon className="h-3 w-3 mr-1" />
                        {item.status}
                      </Badge>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      ) : entries.length === 0 ? (
        <EmptyState message="No availability records for this month." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left">
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Doctor</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Date</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Status</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries
                  .slice((Math.min(listPage, Math.max(1, Math.ceil(entries.length / LIST_PAGE_SIZE))) - 1) * LIST_PAGE_SIZE, Math.min(listPage, Math.max(1, Math.ceil(entries.length / LIST_PAGE_SIZE))) * LIST_PAGE_SIZE)
                  .map((e, i) => {
                  const meta = statusMeta(e.status)
                  return (
                    <tr key={`${e.doctor_id}-${e.date}-${i}`} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                        {e.doctor_name}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatReadableDate(e.date)}</td>
                      <td className="px-4 py-3">
                        <Badge color={meta.badgeColor}>{e.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {e.leave_type ? e.leave_type.replace('_', ' ') : e.status === 'Not Scheduled' ? 'Day Off' : '-'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {(() => {
            const totalPages = Math.max(1, Math.ceil(entries.length / LIST_PAGE_SIZE))
            const currentPage = Math.min(listPage, totalPages)
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Showing{' '}
                  <strong className="text-foreground">
                    {(currentPage - 1) * LIST_PAGE_SIZE + 1}–{Math.min(currentPage * LIST_PAGE_SIZE, entries.length)}
                  </strong>{' '}
                  of <strong className="text-foreground">{entries.length}</strong> entries
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setListPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <span className="px-2 font-semibold text-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setListPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })()}
        </Card>
      )}
    </div>
  )
}
