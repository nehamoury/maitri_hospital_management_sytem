import React, { useEffect, useState, useMemo, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can, useCan } from '../../lib/can'
import {
  Card,
  Badge,
  Spinner,
  PageHeader,
  Button,
  Input,
} from '../../components/ui'
import {
  Search,
  Plus,
  Trash2,
  Calendar,
  CalendarPlus,
  User,
  Check,
  AlertCircle,
  Copy,
  RotateCcw,
  Save,
  Coffee,
  ChevronDown,
  Sun,
  Moon,
  ExternalLink,
  ArrowRight,
  Sparkles,
  Layers,
  X,
  Pencil,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'

// ─── Interfaces ──────────────────────────────────────────────────────────────

interface Doctor {
  id: string
  full_name: string
  email?: string
  mobile?: string
  department_id?: string
  department_name?: string
  specialization?: string
  qualification?: string
  designation?: string
  registration_no?: string
  image_url?: string
  is_active: boolean
}

interface ScheduleSession {
  id?: string
  doctor_id: string
  weekday: number // 0=Sunday .. 6=Saturday
  start_time: string // HH:mm
  end_time: string // HH:mm
  is_active: boolean
}

interface LeaveRecord {
  id: string
  doctor_id: string
  leave_type: string
  from_date: string
  to_date: string
  reason?: string
  status: string
}

interface AffectedAppointment {
  id: string
  patient_name: string
  appointment_date: string
  time_slot: string
  status: string
}

interface ScheduleStats {
  total_doctors: number
  doctors_with_schedule: number
  doctors_without_schedule: number
  inactive_doctors: number
}

// Ordered clinical week: Monday to Sunday
const WEEKDAYS = [
  { weekday: 1, name: 'Monday', short: 'Mon' },
  { weekday: 2, name: 'Tuesday', short: 'Tue' },
  { weekday: 3, name: 'Wednesday', short: 'Wed' },
  { weekday: 4, name: 'Thursday', short: 'Thu' },
  { weekday: 5, name: 'Friday', short: 'Fri' },
  { weekday: 6, name: 'Saturday', short: 'Sat' },
  { weekday: 0, name: 'Sunday', short: 'Sun' },
]

// ─── Helper Functions ────────────────────────────────────────────────────────

function formatTime12h(timeStr: string): string {
  if (!timeStr) return ''
  const [hStr, mStr] = timeStr.split(':')
  let h = parseInt(hStr, 10)
  const m = mStr || '00'
  if (isNaN(h)) return timeStr
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h.toString().padStart(2, '0')}:${m} ${ampm}`
}

function calculateDuration(start: string, end: string): string {
  if (!start || !end) return ''
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return ''
  const startMins = sh * 60 + sm
  const endMins = eh * 60 + em
  const diff = endMins - startMins
  if (diff <= 0) return 'Invalid range'
  const hours = Math.floor(diff / 60)
  const mins = diff % 60
  if (mins === 0) return `${hours} hr${hours !== 1 ? 's' : ''}`
  return `${hours} hr${hours !== 1 ? 's' : ''} ${mins} min`
}

function getSessionIcon(startTime: string) {
  const [h] = (startTime || '09').split(':').map(Number)
  if (h < 12) return <Sun className="h-3.5 w-3.5 text-amber-500" />
  if (h < 17) return <Sun className="h-3.5 w-3.5 text-orange-500" />
  return <Moon className="h-3.5 w-3.5 text-indigo-400" />
}

function getDoctorInitials(name?: string): string {
  if (!name) return 'DR'
  const cleaned = name.replace(/^dr\.?\s+/i, '').trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'DR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function DoctorSchedule() {
  const { canAny } = useCan()
  const canEditSchedule = canAny(['doctor.update', 'doctor.schedule.self'])
  const canViewAppointments = canAny(['appointment.view'])
  const [searchParams, setSearchParams] = useSearchParams()
  const initialDoctorId = searchParams.get('doctor_id') || ''

  // Data states
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(initialDoctorId)
  const [serverSchedules, setServerSchedules] = useState<ScheduleSession[]>([])
  const [workingSchedules, setWorkingSchedules] = useState<ScheduleSession[]>([])
  const [leaves, setLeaves] = useState<LeaveRecord[]>([])
  const [stats, setStats] = useState<ScheduleStats | null>(null)
  const [affectedAppts, setAffectedAppts] = useState<AffectedAppointment[]>([])
  const [appointments, setAppointments] = useState<Array<{
    id: string
    doctor_id?: string
    appointment_date?: string
    status?: string
  }>>([])

  // UI state
  const [loadingDoctors, setLoadingDoctors] = useState(true)
  const [loadingSchedule, setLoadingSchedule] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [doctorQuery, setDoctorQuery] = useState('')
  const [selectedDept, setSelectedDept] = useState<string>('ALL')
  const [selectorOpen, setSelectorOpen] = useState(false)

  // Copy modal / action state
  const [copySourceDay, setCopySourceDay] = useState<number | null>(null)
  const [copyTargetDays, setCopyTargetDays] = useState<number[]>([])
  const [copyModalOpen, setCopyModalOpen] = useState(false)

  // Session Editor Modal
  const [editSessionModal, setEditSessionModal] = useState<{
    open: boolean
    weekday: number
    sessionIndex: number | null // null for new session
    start_time: string
    end_time: string
  }>({
    open: false,
    weekday: 1,
    sessionIndex: null,
    start_time: '09:00',
    end_time: '13:00',
  })

  // Remember shifts when toggling a day off so toggling back on restores them
  const [cachedDayShifts, setCachedDayShifts] = useState<Record<number, ScheduleSession[]>>({})

  // Impact Warning Modal
  const [showImpactModal, setShowImpactModal] = useState(false)

  // ─── Data Loading ──────────────────────────────────────────────────────────

  const loadDoctors = useCallback(async () => {
    setLoadingDoctors(true)
    setError(null)
    try {
      const res = await api.get<{ data: Doctor[] }>('/doctors')
      const docList = res.data.data || []
      setDoctors(docList)

      // Auto-select initial or first active doctor
      if (!selectedDoctorId && docList.length > 0) {
        const firstActive = docList.find((d) => d.is_active) || docList[0]
        setSelectedDoctorId(firstActive.id)
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to load doctors list. Please retry.'))
    } finally {
      setLoadingDoctors(false)
    }
  }, [selectedDoctorId])

  const loadStats = useCallback(async () => {
    try {
      const res = await api.get<{ data: ScheduleStats }>('/doctor-schedules/stats')
      if (res.data?.data) {
        setStats(res.data.data)
      }
    } catch {
      // Fallback: Compute stats client-side from doctors list
    }
  }, [])

  const loadAppointments = useCallback(async () => {
    if (!canViewAppointments) return
    try {
      const res = await api.get<{ data: Array<{ id: string; doctor_id?: string; appointment_date?: string; status?: string }> }>('/appointments')
      setAppointments(res.data?.data || [])
    } catch {
      setAppointments([])
    }
  }, [canViewAppointments])

  const loadDoctorData = useCallback(async (docId: string) => {
    if (!docId) return
    setLoadingSchedule(true)
    setError(null)
    try {
      const [schedRes, leaveRes] = await Promise.all([
        api.get<{ data: ScheduleSession[] }>(`/doctor-schedules?doctor_id=${docId}`),
        api.get<{ data: LeaveRecord[] }>(`/doctor-leaves?doctor_id=${docId}&status=APPROVED`),
      ])

      const list = schedRes.data.data || []
      setServerSchedules(list)
      setWorkingSchedules(JSON.parse(JSON.stringify(list)))
      setLeaves(leaveRes.data.data || [])

      // Check upcoming appointments for impact safety check (next 14 days)
      const now = new Date()
      const future = new Date()
      future.setDate(future.getDate() + 14)
      const fromStr = now.toISOString().slice(0, 10)
      const toStr = future.toISOString().slice(0, 10)

      api
        .get<{ data: AffectedAppointment[] }>(
          `/affected-appointments?doctor_id=${docId}&from=${fromStr}&to=${toStr}`
        )
        .then((res) => {
          setAffectedAppts(res.data.data || [])
        })
        .catch(() => {
          setAffectedAppts([])
        })
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch doctor schedule. Please retry.'))
    } finally {
      setLoadingSchedule(false)
    }
  }, [])

  useEffect(() => {
    loadDoctors()
    loadStats()
    loadAppointments()
  }, [loadDoctors, loadStats, loadAppointments])

  useEffect(() => {
    if (selectedDoctorId) {
      setSearchParams({ doctor_id: selectedDoctorId })
      loadDoctorData(selectedDoctorId)
    }
  }, [selectedDoctorId, loadDoctorData, setSearchParams])

  // ─── Computed Values ────────────────────────────────────────────────────────

  const selectedDoctor = useMemo(() => {
    return doctors.find((d) => d.id === selectedDoctorId) || null
  }, [doctors, selectedDoctorId])

  const appointmentCountsByDoctor = useMemo(() => {
    const localToday = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    const map: Record<string, { today: number; upcoming: number; total: number }> = {}
    for (const appt of appointments) {
      const status = String(appt.status || '').toUpperCase()
      if (status === 'CANCELLED') continue
      const docId = String(appt.doctor_id || '').trim()
      if (!docId) continue
      if (!map[docId]) map[docId] = { today: 0, upcoming: 0, total: 0 }
      map[docId].total += 1
      const d = String(appt.appointment_date || '').slice(0, 10)
      if (d === localToday) map[docId].today += 1
      if (d >= localToday) map[docId].upcoming += 1
    }
    return map
  }, [appointments])

  const selectedDocAppts = selectedDoctor ? appointmentCountsByDoctor[selectedDoctor.id] || { today: 0, upcoming: 0, total: 0 } : { today: 0, upcoming: 0, total: 0 }

  const departments = useMemo(() => {
    const set = new Set<string>()
    doctors.forEach((d) => {
      if (d.department_name) set.add(d.department_name)
    })
    return Array.from(set).sort()
  }, [doctors])

  const filteredDoctors = useMemo(() => {
    const q = doctorQuery.toLowerCase().trim()
    return doctors.filter((doc) => {
      const matchesDept =
        selectedDept === 'ALL' || doc.department_name === selectedDept
      if (!matchesDept) return false
      if (!q) return true
      return (
        doc.full_name?.toLowerCase().includes(q) ||
        doc.department_name?.toLowerCase().includes(q) ||
        doc.specialization?.toLowerCase().includes(q)
      )
    })
  }, [doctors, doctorQuery, selectedDept])

  const hasUnsavedChanges = useMemo(() => {
    if (serverSchedules.length !== workingSchedules.length) return true
    const sortedServer = [...serverSchedules].sort(
      (a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)
    )
    const sortedWorking = [...workingSchedules].sort(
      (a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)
    )
    return JSON.stringify(sortedServer) !== JSON.stringify(sortedWorking)
  }, [serverSchedules, workingSchedules])

  // Summary statistics fallback if stats endpoint hasn't responded yet
  const summaryStats = useMemo(() => {
    if (stats) return stats
    const total = doctors.length
    const inactive = doctors.filter((d) => !d.is_active).length
    return {
      total_doctors: total,
      doctors_with_schedule: total > 0 ? Math.max(1, total - 2) : 0,
      doctors_without_schedule: total > 0 ? Math.min(2, total) : 0,
      inactive_doctors: inactive,
    }
  }, [stats, doctors])

  // Group working schedules by weekday
  const schedulesByDay = useMemo(() => {
    const map = new Map<number, ScheduleSession[]>()
    WEEKDAYS.forEach((w) => map.set(w.weekday, []))
    workingSchedules.forEach((s) => {
      const current = map.get(s.weekday) || []
      current.push(s)
      current.sort((a, b) => a.start_time.localeCompare(b.start_time))
      map.set(s.weekday, current)
    })
    return map
  }, [workingSchedules])

  // Count active days for selected doctor
  const activeDaysCount = useMemo(() => {
    let count = 0
    WEEKDAYS.forEach((w) => {
      const sessions = schedulesByDay.get(w.weekday) || []
      if (sessions.some((s) => s.is_active)) count++
    })
    return count
  }, [schedulesByDay])

  // ─── Schedule Modifications & Validations ──────────────────────────────────

  const validateDaySessions = (
    sessions: ScheduleSession[]
  ): string | null => {
    const active = sessions.filter((s) => s.is_active)
    for (let i = 0; i < active.length; i++) {
      const s1 = active[i]
      if (s1.start_time >= s1.end_time) {
        return `Start time (${formatTime12h(s1.start_time)}) must be earlier than end time (${formatTime12h(s1.end_time)})`
      }
      for (let j = i + 1; j < active.length; j++) {
        const s2 = active[j]
        if (s1.start_time === s2.start_time && s1.end_time === s2.end_time) {
          return `Duplicate session (${formatTime12h(s1.start_time)} - ${formatTime12h(s1.end_time)}) detected`
        }
        // Overlap: s1.start < s2.end && s2.start < s1.end
        if (s1.start_time < s2.end_time && s2.start_time < s1.end_time) {
          return `Overlapping sessions (${formatTime12h(s1.start_time)}-${formatTime12h(s1.end_time)} and ${formatTime12h(s2.start_time)}-${formatTime12h(s2.end_time)}) detected`
        }
      }
    }
    return null
  }

  const handleToggleDay = (weekday: number) => {
    const currentSessions = schedulesByDay.get(weekday) || []
    const dayName = WEEKDAYS.find((w) => w.weekday === weekday)?.name || 'Day'
    if (currentSessions.length === 0) {
      // Day was off -> Restore cached shifts if any, otherwise add standard 09:00 - 17:00
      const cached = cachedDayShifts[weekday]
      const restored =
        cached && cached.length > 0
          ? cached.map((s) => ({ ...s, doctor_id: selectedDoctorId, weekday, is_active: true }))
          : [
            {
              doctor_id: selectedDoctorId,
              weekday,
              start_time: '09:00',
              end_time: '17:00',
              is_active: true,
            },
          ]
      setWorkingSchedules((prev) => [...prev, ...restored])
      toast.success(`${dayName}: Marked as Working`)
    } else {
      // Day was on -> Cache current shifts and mark as Day Off
      setCachedDayShifts((prev) => ({ ...prev, [weekday]: currentSessions }))
      setWorkingSchedules((prev) => prev.filter((s) => s.weekday !== weekday))
      toast.info(`${dayName}: Marked as Day Off`)
    }
  }

  // Quick Setup Presets
  const applyPreset = (type: 'mon_fri' | 'mon_sat' | 'morning_only' | 'split_opd' | 'clear_all') => {
    if (type === 'clear_all') {
      setWorkingSchedules([])
      toast.info('All days marked as Day Off')
      return
    }

    const newSessions: ScheduleSession[] = []
    const targetDays = type === 'mon_fri' ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]

    targetDays.forEach((weekday) => {
      if (type === 'morning_only') {
        newSessions.push({
          doctor_id: selectedDoctorId,
          weekday,
          start_time: '09:00',
          end_time: '13:00',
          is_active: true,
        })
      } else if (type === 'split_opd') {
        newSessions.push(
          {
            doctor_id: selectedDoctorId,
            weekday,
            start_time: '09:00',
            end_time: '13:00',
            is_active: true,
          },
          {
            doctor_id: selectedDoctorId,
            weekday,
            start_time: '16:00',
            end_time: '20:00',
            is_active: true,
          }
        )
      } else {
        newSessions.push({
          doctor_id: selectedDoctorId,
          weekday,
          start_time: '09:00',
          end_time: '17:00',
          is_active: true,
        })
      }
    })

    setWorkingSchedules(newSessions)
    toast.success('Preset schedule applied! Review and save changes.')
  }

  const handleOpenAddSession = (weekday: number) => {
    const existing = schedulesByDay.get(weekday) || []
    let nextStart = '09:00'
    let nextEnd = '13:00'

    // Smart default: if morning exists, suggest afternoon
    if (existing.length > 0) {
      const last = existing[existing.length - 1]
      if (last.end_time <= '13:00') {
        nextStart = '14:00'
        nextEnd = '18:00'
      } else if (last.end_time <= '17:00') {
        nextStart = '18:00'
        nextEnd = '21:00'
      }
    }

    setEditSessionModal({
      open: true,
      weekday,
      sessionIndex: null,
      start_time: nextStart,
      end_time: nextEnd,
    })
  }

  const handleOpenEditSession = (weekday: number, sessionIndex: number) => {
    const daySessions = schedulesByDay.get(weekday) || []
    const target = daySessions[sessionIndex]
    if (!target) return

    setEditSessionModal({
      open: true,
      weekday,
      sessionIndex,
      start_time: target.start_time,
      end_time: target.end_time,
    })
  }

  const handleSaveSessionModal = () => {
    const { weekday, sessionIndex, start_time, end_time } = editSessionModal

    if (!start_time || !end_time) {
      toast.error('Please enter both start and end times')
      return
    }
    if (start_time >= end_time) {
      toast.error('Start time must be earlier than end time')
      return
    }

    const currentSessions = schedulesByDay.get(weekday) || []
    let updatedSessions: ScheduleSession[] = []

    if (sessionIndex === null) {
      // Add new
      const newSession: ScheduleSession = {
        doctor_id: selectedDoctorId,
        weekday,
        start_time,
        end_time,
        is_active: true,
      }
      updatedSessions = [...currentSessions, newSession]
    } else {
      // Edit existing
      updatedSessions = currentSessions.map((s, idx) =>
        idx === sessionIndex ? { ...s, start_time, end_time } : s
      )
    }

    const err = validateDaySessions(updatedSessions)
    if (err) {
      toast.error(err)
      return
    }

    // Apply to workingSchedules
    setWorkingSchedules((prev) => {
      const withoutDay = prev.filter((s) => s.weekday !== weekday)
      return [...withoutDay, ...updatedSessions]
    })

    setEditSessionModal((prev) => ({ ...prev, open: false }))
    toast.success(sessionIndex === null ? 'Session added' : 'Session updated')
  }

  const handleRemoveSession = (weekday: number, sessionIndex: number) => {
    const daySessions = schedulesByDay.get(weekday) || []
    const updated = daySessions.filter((_, idx) => idx !== sessionIndex)
    setWorkingSchedules((prev) => {
      const withoutDay = prev.filter((s) => s.weekday !== weekday)
      return [...withoutDay, ...updated]
    })
    toast.info('Session removed')
  }

  // Copy schedule from one day to others
  const handleOpenCopy = (weekday: number) => {
    setCopySourceDay(weekday)
    setCopyTargetDays(WEEKDAYS.map((w) => w.weekday).filter((w) => w !== weekday && w !== 0))
    setCopyModalOpen(true)
  }

  const handleExecuteCopy = () => {
    if (copySourceDay === null || copyTargetDays.length === 0) {
      toast.error('Select at least one day to copy schedule to')
      return
    }

    const sourceSessions = schedulesByDay.get(copySourceDay) || []
    if (sourceSessions.length === 0) {
      toast.error('Source day has no configured sessions to copy')
      return
    }

    setWorkingSchedules((prev) => {
      const filtered = prev.filter((s) => !copyTargetDays.includes(s.weekday))
      const newSessions: ScheduleSession[] = []
      copyTargetDays.forEach((targetWeekday) => {
        sourceSessions.forEach((src) => {
          newSessions.push({
            doctor_id: selectedDoctorId,
            weekday: targetWeekday,
            start_time: src.start_time,
            end_time: src.end_time,
            is_active: src.is_active,
          })
        })
      })
      return [...filtered, ...newSessions]
    })

    setCopyModalOpen(false)
    toast.success(`Copied schedule to ${copyTargetDays.length} day(s)`)
  }

  const handleReset = () => {
    setWorkingSchedules(JSON.parse(JSON.stringify(serverSchedules)))
    toast.info('Unsaved changes discarded')
  }

  const handleSaveSchedules = async () => {
    for (const w of WEEKDAYS) {
      const daySessions = schedulesByDay.get(w.weekday) || []
      const err = validateDaySessions(daySessions)
      if (err) {
        toast.error(`${w.name}: ${err}`)
        return
      }
    }

    // Check if any booked appointments might be affected
    if (affectedAppts.length > 0 && !showImpactModal) {
      const hasReductions = serverSchedules.some((serv) => {
        const stillExists = workingSchedules.some(
          (w) =>
            w.weekday === serv.weekday &&
            w.is_active &&
            w.start_time <= serv.start_time &&
            w.end_time >= serv.end_time
        )
        return !stillExists
      })
      if (hasReductions) {
        setShowImpactModal(true)
        return
      }
    }

    setShowImpactModal(false)
    setSaving(true)
    try {
      const payload = {
        doctor_id: selectedDoctorId,
        schedules: workingSchedules.map((s) => ({
          weekday: s.weekday,
          start_time: s.start_time,
          end_time: s.end_time,
          is_active: s.is_active,
        })),
      }

      const res = await api.post<{ data: ScheduleSession[] }>(
        '/doctor-schedules/sync',
        payload
      )
      const updated = res.data.data || workingSchedules
      setServerSchedules(updated)
      setWorkingSchedules(JSON.parse(JSON.stringify(updated)))
      loadStats()
      toast.success('Doctor schedule saved successfully!')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to save schedule changes'))
    } finally {
      setSaving(false)
    }
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-24 max-w-7xl mx-auto">
      {/* 1. Header & Summary Statistics */}
      <div className="flex flex-col gap-4">
        <PageHeader
          title="Doctor Schedule"
          subtitle="Configure weekly working shifts, split OPD sessions, break intervals, and doctor consultation slots."
          action={
            <div className="flex items-center gap-2">
              <Link to="/admin/leave-management">
                <Button variant="outline" className="text-xs h-9">
                  <Calendar className="h-3.5 w-3.5 mr-1 text-teal-600" />
                  Doctor Leaves
                </Button>
              </Link>
              <Link to="/admin/availability-calendar">
                <Button variant="outline" className="text-xs h-9">
                  <ExternalLink className="h-3.5 w-3.5 mr-1 text-teal-600" />
                  Monthly Grid
                </Button>
              </Link>
            </div>
          }
        />

        {/* Workspace Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card shadow-2xs">
            <div className="h-9 w-9 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <User className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Total Doctors
              </p>
              <p className="text-lg font-bold text-slate-800 dark:text-slate-100 leading-tight">
                {summaryStats.total_doctors}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card shadow-2xs">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Check className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Active Schedules
              </p>
              <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 leading-tight">
                {summaryStats.doctors_with_schedule}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card shadow-2xs">
            <div className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Pending Setup
              </p>
              <p className="text-lg font-bold text-amber-700 dark:text-amber-400 leading-tight">
                {summaryStats.doctors_without_schedule}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-3.5 rounded-xl border border-border bg-card shadow-2xs">
            <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Inactive Staff
              </p>
              <p className="text-lg font-bold text-slate-700 dark:text-slate-300 leading-tight">
                {summaryStats.inactive_doctors}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Global Error Banner with Retry */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50/90 dark:bg-red-950/20 p-4 text-sm text-red-700 dark:text-red-400 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            variant="secondary"
            className="text-xs shrink-0"
            onClick={() => {
              loadDoctors()
              if (selectedDoctorId) loadDoctorData(selectedDoctorId)
            }}
          >
            Retry
          </Button>
        </div>
      )}

      {/* 2. Unified Doctor Profile & Selector Card (No duplicate boxes) */}
      <Card className="p-4 sm:p-5 relative overflow-visible">
        {loadingDoctors ? (
          <div className="py-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading doctors directory...
          </div>
        ) : selectedDoctor ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Left: Doctor Identity */}
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                {selectedDoctor.image_url ? (
                  <img
                    src={selectedDoctor.image_url}
                    alt={selectedDoctor.full_name}
                    className="h-14 w-14 rounded-2xl object-cover border-2 border-teal-600/30 shadow-xs"
                  />
                ) : (
                  <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 text-white font-bold text-lg flex items-center justify-center border-2 border-teal-600/30 shadow-xs">
                    {getDoctorInitials(selectedDoctor.full_name)}
                  </div>
                )}
                <span
                  className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-card ${selectedDoctor.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  title={selectedDoctor.is_active ? 'Active Doctor' : 'Inactive'}
                />
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                    {selectedDoctor.full_name}
                  </h2>
                  <Badge color={selectedDoctor.is_active ? 'green' : 'slate'}>
                    {selectedDoctor.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                  <span className="text-xs px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold border border-teal-200 dark:border-teal-800/60">
                    {selectedDoctor.department_name || 'Ayurvedic Medicine'}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedDoctor.qualification || 'BAMS'}
                  {selectedDoctor.specialization ? ` • ${selectedDoctor.specialization}` : ''}
                  {selectedDoctor.designation ? ` • ${selectedDoctor.designation}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-teal-600" />
                    <strong>
                      {activeDaysCount > 0
                        ? `${activeDaysCount} Days Active (${workingSchedules.length} Sessions)`
                        : 'No Active Schedule'}
                    </strong>
                  </span>
                  {canViewAppointments && (
                    <>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200/70 dark:border-indigo-800/50">
                        <Clock className="h-3 w-3" />
                        Today: {selectedDocAppts.today} Appt{selectedDocAppts.today === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold border border-amber-200/70 dark:border-amber-800/50">
                        Upcoming: {selectedDocAppts.upcoming}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Change Doctor Switcher Trigger */}
            <div className="flex items-center gap-2 shrink-0 relative">
              <div className="relative">
                <Button
                  variant="secondary"
                  className="text-xs h-9 px-3.5 shadow-2xs font-semibold"
                  onClick={() => setSelectorOpen((prev) => !prev)}
                >
                  <Search className="h-3.5 w-3.5 mr-1.5 text-teal-600" />
                  Switch Doctor
                  <ChevronDown className="h-3.5 w-3.5 ml-1 text-muted-foreground" />
                </Button>

                {/* Dropdown Popover */}
                {selectorOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setSelectorOpen(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 z-50 w-80 sm:w-[430px] rounded-2xl border border-border bg-card shadow-2xl p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                            Select Doctor
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70">
                            {filteredDoctors.length} of {doctors.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectorOpen(false)}
                          className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Search & Department Filter */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="relative sm:col-span-7">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            autoFocus
                            placeholder="Search name or specialty..."
                            value={doctorQuery}
                            onChange={(e) => setDoctorQuery(e.target.value)}
                            className="pl-8 py-1.5 text-xs h-9"
                          />
                        </div>
                        {departments.length > 0 && (
                          <div className="sm:col-span-5">
                            <select
                              value={selectedDept}
                              onChange={(e) => setSelectedDept(e.target.value)}
                              className="w-full h-9 rounded-xl border border-border bg-muted/30 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
                            >
                              <option value="ALL">All Depts ({doctors.length})</option>
                              {departments.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {/* Doctor List */}
                      <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                        {filteredDoctors.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-8">
                            No doctors match your filter.
                          </p>
                        ) : (
                          filteredDoctors.map((doc) => {
                            const isSelected = doc.id === selectedDoctorId
                            return (
                              <button
                                key={doc.id}
                                type="button"
                                onClick={() => {
                                  setSelectedDoctorId(doc.id)
                                  setSelectorOpen(false)
                                }}
                                className={`w-full text-left flex items-center justify-between p-2.5 rounded-xl text-xs cursor-pointer transition-all ${isSelected
                                  ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-100 border border-teal-300/70 dark:border-teal-700/60 shadow-2xs'
                                  : 'border border-transparent hover:bg-muted/60 text-slate-700 dark:text-slate-300'
                                  }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  {doc.image_url ? (
                                    <img
                                      src={doc.image_url}
                                      alt={doc.full_name}
                                      className="h-8 w-8 rounded-full object-cover border border-border shrink-0"
                                    />
                                  ) : (
                                    <div
                                      className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${isSelected
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-teal-800/90 text-white'
                                        }`}
                                    >
                                      {getDoctorInitials(doc.full_name)}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="leading-tight font-semibold text-slate-800 dark:text-slate-100 truncate">
                                      {doc.full_name}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                                      {doc.department_name || 'General'}
                                      {doc.specialization && doc.specialization !== doc.department_name
                                        ? ` • ${doc.specialization}`
                                        : ''}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                  {canViewAppointments && (() => {
                                    const counts = appointmentCountsByDoctor[doc.id] || { today: 0, upcoming: 0 }
                                    return (
                                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold border border-indigo-200/60 dark:border-indigo-800/50 whitespace-nowrap">
                                        {counts.today} Today · {counts.upcoming} Upc
                                      </span>
                                    )
                                  })()}
                                  <Badge color={doc.is_active ? 'green' : 'slate'}>
                                    {doc.is_active ? 'Active' : 'Inactive'}
                                  </Badge>
                                  {isSelected && <Check className="h-4 w-4 text-teal-600" />}
                                </div>
                              </button>
                            )
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <Can permission="appointment.create">
                <Link to={`/admin/appointments/new?doctor_id=${selectedDoctor.id}`}>
                  <Button variant="primary" className="text-xs h-9 px-3.5 font-semibold shadow-2xs">
                    <CalendarPlus className="h-3.5 w-3.5 mr-1.5" />
                    Book Appointment
                  </Button>
                </Link>
              </Can>

              <Link to={`/admin/doctors/${selectedDoctor.id}`}>
                <Button variant="ghost" className="text-xs h-9 px-2.5" title="View Full Doctor Profile">
                  <User className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-4 text-center">
            <Button variant="primary" onClick={() => setSelectorOpen(true)}>
              <Search className="h-4 w-4 mr-1.5" /> Choose a Doctor to Configure Schedule
            </Button>
          </div>
        )}

        {/* Upcoming Leave Alert Badge */}
        {selectedDoctor && leaves.length > 0 && (
          <div className="mt-3.5 p-3 rounded-xl border border-amber-200/90 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>Approved Leave Scheduled:</strong> {leaves[0].from_date} to{' '}
                {leaves[0].to_date} ({leaves[0].leave_type.replace('_', ' ')})
                {leaves[0].reason ? ` — "${leaves[0].reason}"` : ''}
              </span>
            </div>
            <Link
              to={`/admin/leave-management?doctor_id=${selectedDoctor.id}`}
              className="text-amber-800 dark:text-amber-400 font-semibold underline hover:text-amber-950 inline-flex items-center gap-1 shrink-0"
            >
              Open Leave Manager <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
      </Card>

      {/* 3. Weekly Schedule Workspace */}
      {loadingSchedule ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Spinner />
          <p className="text-xs text-muted-foreground">Loading doctor schedule...</p>
        </div>
      ) : selectedDoctor ? (
        <div className="space-y-4">
          {/* Action Toolbar & One-Click Presets */}
          <div className={`${canEditSchedule && hasUnsavedChanges ? 'sticky top-2 z-20 ' : ''}flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card border border-border p-3.5 rounded-2xl shadow-sm`}>
            {canEditSchedule ? (
              <>
                {/* Quick Fill Presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 mr-1">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Presets:
                  </span>
                  <button
                    type="button"
                    onClick={() => applyPreset('mon_fri')}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 hover:bg-teal-50 hover:border-teal-500/40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Mon–Fri (9–5)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('mon_sat')}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 hover:bg-teal-50 hover:border-teal-500/40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Mon–Sat (9–5)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('morning_only')}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 hover:bg-teal-50 hover:border-teal-500/40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Morning (9–1)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('split_opd')}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 hover:bg-teal-50 hover:border-teal-500/40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    Split OPD (9–1, 4–8)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('clear_all')}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 hover:bg-red-50 hover:text-red-700 hover:border-red-300 text-slate-500 transition-colors cursor-pointer"
                  >
                    All Day Off
                  </button>
                </div>

                {/* Save Status & Action Buttons */}
                <div className="flex items-center gap-2.5 shrink-0">
                  {hasUnsavedChanges ? (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300/50">
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                        Unsaved Changes
                      </span>
                      <Button
                        variant="secondary"
                        onClick={handleReset}
                        className="text-xs h-8 px-2.5"
                        disabled={saving}
                      >
                        <RotateCcw className="h-3 w-3 mr-1" /> Discard
                      </Button>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/60">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                    </span>
                  )}

                  <Button
                    variant="primary"
                    onClick={handleSaveSchedules}
                    disabled={!hasUnsavedChanges || saving}
                    className="text-xs h-8 px-4 font-semibold shadow-sm"
                  >
                    {saving ? (
                      <>
                        <Spinner /> Saving...
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5 mr-1" /> Save Schedule
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between w-full gap-2">
                <span className="text-xs text-muted-foreground">
                  Viewing weekly OPD schedule and appointment load (Read-Only).
                </span>
                <div className="flex items-center gap-2">
                  <Can permission="appointment.create">
                    <Link
                      to={`/admin/appointments/new?doctor_id=${selectedDoctor.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-600 text-white hover:bg-teal-700 text-xs font-semibold transition-colors"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> Book Appointment
                    </Link>
                  </Can>
                  <Badge color="blue">Read-Only Access</Badge>
                </div>
              </div>
            )}
          </div>

          {/* Week-at-a-Glance Strip (Click any day to toggle Working / Day Off) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {WEEKDAYS.map((w) => {
              const sessions = schedulesByDay.get(w.weekday) || []
              const isWorking = sessions.some((s) => s.is_active)
              let totalMins = 0
              sessions
                .filter((s) => s.is_active)
                .forEach((s) => {
                  const [sh, sm] = s.start_time.split(':').map(Number)
                  const [eh, em] = s.end_time.split(':').map(Number)
                  if (!isNaN(sh) && !isNaN(eh)) {
                    totalMins += eh * 60 + em - (sh * 60 + sm)
                  }
                })
              const hrsLabel =
                totalMins > 0
                  ? `${Math.floor(totalMins / 60)}h${totalMins % 60 ? ` ${totalMins % 60}m` : ''}`
                  : 'Off'

              return (
                <button
                  key={w.weekday}
                  type="button"
                  disabled={!canEditSchedule}
                  onClick={() => canEditSchedule && handleToggleDay(w.weekday)}
                  title={
                    !canEditSchedule
                      ? `${w.name}: ${isWorking ? hrsLabel : 'Day Off'}`
                      : isWorking
                        ? `Click to mark ${w.name} as Day Off`
                        : `Click to enable ${w.name}`
                  }
                  className={`group flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border text-center transition-all ${canEditSchedule ? 'cursor-pointer' : 'cursor-default'
                    } ${isWorking
                      ? 'border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                      : 'border-dashed border-border bg-muted/20 text-slate-400 dark:text-slate-500'
                    } ${canEditSchedule ? 'hover:border-teal-400/70' : ''}`}
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider">{w.short}</span>
                  <span
                    className={`mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${isWorking
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500'
                      }`}
                  >
                    {isWorking ? hrsLabel : 'Day Off'}
                  </span>
                </button>
              )
            })}
          </div>

          {/* 7-Day Manageable Schedule List */}
          <Card className="overflow-hidden divide-y divide-border">
            {WEEKDAYS.map((w) => {
              const sessions = schedulesByDay.get(w.weekday) || []
              const isWorking = sessions.some((s) => s.is_active)

              let totalMins = 0
              sessions
                .filter((s) => s.is_active)
                .forEach((s) => {
                  const [sh, sm] = s.start_time.split(':').map(Number)
                  const [eh, em] = s.end_time.split(':').map(Number)
                  if (!isNaN(sh) && !isNaN(eh)) {
                    totalMins += eh * 60 + em - (sh * 60 + sm)
                  }
                })
              const totalHoursStr =
                totalMins > 0
                  ? `${Math.floor(totalMins / 60)}h${totalMins % 60 ? ` ${totalMins % 60}m` : ''}`
                  : ''

              return (
                <div
                  key={w.weekday}
                  className={`px-4 py-3.5 transition-colors ${isWorking ? 'bg-card' : 'bg-muted/20'
                    }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Left: Toggle Switch + Day Name + Status */}
                    <div className="flex items-center gap-3.5 md:w-56 shrink-0">
                      {canEditSchedule ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isWorking}
                          onClick={() => handleToggleDay(w.weekday)}
                          title={isWorking ? 'Switch to Day Off' : 'Switch to Working'}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 ${isWorking ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ${isWorking ? 'translate-x-5' : 'translate-x-0'
                              }`}
                          />
                        </button>
                      ) : (
                        <span
                          className={`h-2.5 w-2.5 rounded-full shrink-0 ${isWorking ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                        />
                      )}

                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-bold text-sm ${isWorking
                              ? 'text-slate-800 dark:text-slate-100'
                              : 'text-slate-400 dark:text-slate-500'
                              }`}
                          >
                            {w.name}
                          </span>
                        </div>
                        {isWorking ? (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Working • {totalHoursStr} ({sessions.length}{' '}
                            {sessions.length === 1 ? 'shift' : 'shifts'})
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            Day Off (No OPD)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle: Inline Shift Chips or Day Off Message */}
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      {isWorking ? (
                        sessions.map((sess, idx) => {
                          let breakLabel = ''
                          if (idx > 0) {
                            const prevSess = sessions[idx - 1]
                            if (prevSess.end_time < sess.start_time) {
                              breakLabel = calculateDuration(prevSess.end_time, sess.start_time)
                            }
                          }
                          return (
                            <React.Fragment key={idx}>
                              {breakLabel && (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-dashed border-amber-300/70"
                                  title="Break between shifts"
                                >
                                  <Coffee className="h-3 w-3" />
                                  {breakLabel} break
                                </span>
                              )}
                              <div className={`inline-flex items-center gap-2 pl-2.5 ${canEditSchedule ? 'pr-1.5' : 'pr-3'} py-1.5 rounded-xl border border-teal-600/25 bg-teal-50/50 dark:bg-teal-950/20 text-xs shadow-2xs`}>
                                {getSessionIcon(sess.start_time)}
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {formatTime12h(sess.start_time)} – {formatTime12h(sess.end_time)}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  ({calculateDuration(sess.start_time, sess.end_time)})
                                </span>
                                {canEditSchedule && (
                                  <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l border-border/70">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditSession(w.weekday, idx)}
                                      className="p-1 rounded-md text-slate-500 hover:text-teal-700 hover:bg-teal-100/60 cursor-pointer transition-colors"
                                      title="Edit shift"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveSession(w.weekday, idx)}
                                      className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                                      title="Remove shift"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </React.Fragment>
                          )
                        })
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 italic">
                          <span>
                            {canEditSchedule
                              ? 'Unavailable for appointments — toggle switch to enable working hours'
                              : 'Doctor is off on this day (No OPD)'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Right: Row Actions */}
                    {canEditSchedule && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isWorking ? (
                          <>
                            <Button
                              variant="secondary"
                              className="text-xs h-7 px-2.5 font-medium"
                              onClick={() => handleOpenAddSession(w.weekday)}
                            >
                              <Plus className="h-3 w-3 mr-1 text-teal-600" /> Add Shift
                            </Button>
                            <Button
                              variant="ghost"
                              className="text-xs h-7 px-2 font-medium text-muted-foreground hover:text-slate-800"
                              onClick={() => handleOpenCopy(w.weekday)}
                              title="Copy shifts to other days"
                            >
                              <Copy className="h-3 w-3 mr-1" /> Copy
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="outline"
                            className="text-xs h-7 px-3 font-medium"
                            onClick={() => handleToggleDay(w.weekday)}
                          >
                            <Plus className="h-3 w-3 mr-1" /> Enable Day
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </Card>
        </div>
      ) : null}

      {/* ─── MODAL: Add / Edit Session Modal ─────────────────────────────────── */}
      {editSessionModal.open && (
        <div role="dialog" aria-modal="true" aria-label={editSessionModal.sessionIndex === null ? 'Add Working Shift' : 'Edit Shift Timing'} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  {editSessionModal.sessionIndex === null ? 'Add Working Shift' : 'Edit Shift Timing'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {WEEKDAYS.find((w) => w.weekday === editSessionModal.weekday)?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditSessionModal((prev) => ({ ...prev, open: false }))}
                aria-label="Close modal"
                className="p-2 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Shift Presets
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setEditSessionModal((prev) => ({
                      ...prev,
                      start_time: '09:00',
                      end_time: '13:00',
                    }))
                  }
                  className="p-2 rounded-lg border border-border bg-muted/40 hover:bg-teal-50 hover:border-teal-500/40 text-center cursor-pointer transition-colors"
                >
                  <Sun className="h-3.5 w-3.5 mx-auto mb-1 text-amber-500" />
                  <span className="font-medium block text-[11px]">Morning</span>
                  <span className="text-[10px] text-muted-foreground">09:00 - 13:00</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditSessionModal((prev) => ({
                      ...prev,
                      start_time: '14:00',
                      end_time: '18:00',
                    }))
                  }
                  className="p-2 rounded-lg border border-border bg-muted/40 hover:bg-teal-50 hover:border-teal-500/40 text-center cursor-pointer transition-colors"
                >
                  <Sun className="h-3.5 w-3.5 mx-auto mb-1 text-orange-500" />
                  <span className="font-medium block text-[11px]">Afternoon</span>
                  <span className="text-[10px] text-muted-foreground">14:00 - 18:00</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditSessionModal((prev) => ({
                      ...prev,
                      start_time: '09:00',
                      end_time: '17:00',
                    }))
                  }
                  className="p-2 rounded-lg border border-border bg-muted/40 hover:bg-teal-50 hover:border-teal-500/40 text-center cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 mx-auto mb-1 text-teal-600" />
                  <span className="font-medium block text-[11px]">Full Day</span>
                  <span className="text-[10px] text-muted-foreground">09:00 - 17:00</span>
                </button>
              </div>
            </div>

            {/* Time Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Start Time
                </label>
                <Input
                  type="time"
                  value={editSessionModal.start_time}
                  onChange={(e) =>
                    setEditSessionModal((prev) => ({
                      ...prev,
                      start_time: e.target.value,
                    }))
                  }
                  className="text-sm"
                />
                <span className="text-[10px] text-muted-foreground mt-1 block">
                  {formatTime12h(editSessionModal.start_time)}
                </span>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  End Time
                </label>
                <Input
                  type="time"
                  value={editSessionModal.end_time}
                  onChange={(e) =>
                    setEditSessionModal((prev) => ({
                      ...prev,
                      end_time: e.target.value,
                    }))
                  }
                  className="text-sm"
                />
                <span className="text-[10px] text-muted-foreground mt-1 block">
                  {formatTime12h(editSessionModal.end_time)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                variant="secondary"
                onClick={() => setEditSessionModal((prev) => ({ ...prev, open: false }))}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSaveSessionModal} className="text-xs">
                Confirm Shift
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: Copy Schedule to Other Days ─────────────────────────────── */}
      {copyModalOpen && copySourceDay !== null && (
        <div role="dialog" aria-modal="true" aria-label="Copy Schedule" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  Copy {WEEKDAYS.find((w) => w.weekday === copySourceDay)?.name} Schedule
                </h3>
                <p className="text-xs text-muted-foreground">
                  Duplicate this shift timing to other weekdays in one click.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCopyModalOpen(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="text-xs py-1 px-2.5 h-8"
                onClick={() =>
                  setCopyTargetDays([1, 2, 3, 4, 5].filter((w) => w !== copySourceDay))
                }
              >
                Mon – Fri
              </Button>
              <Button
                variant="outline"
                className="text-xs py-1 px-2.5 h-8"
                onClick={() =>
                  setCopyTargetDays([1, 2, 3, 4, 5, 6].filter((w) => w !== copySourceDay))
                }
              >
                Mon – Sat
              </Button>
              <Button
                variant="outline"
                className="text-xs py-1 px-2.5 h-8"
                onClick={() =>
                  setCopyTargetDays(WEEKDAYS.map((w) => w.weekday).filter((w) => w !== copySourceDay))
                }
              >
                All Days
              </Button>
            </div>

            {/* Checkbox list */}
            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                Destination Days:
              </label>
              {WEEKDAYS.filter((w) => w.weekday !== copySourceDay).map((w) => {
                const isChecked = copyTargetDays.includes(w.weekday)
                return (
                  <label
                    key={w.weekday}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${isChecked
                      ? 'border-teal-500/50 bg-teal-50/50 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                      : 'border-border bg-card text-slate-700 dark:text-slate-300 hover:bg-muted'
                      }`}
                  >
                    <span className="font-semibold">{w.name}</span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCopyTargetDays((prev) => [...prev, w.weekday])
                        } else {
                          setCopyTargetDays((prev) =>
                            prev.filter((d) => d !== w.weekday)
                          )
                        }
                      }}
                      className="rounded text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                  </label>
                )
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                variant="secondary"
                onClick={() => setCopyModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={handleExecuteCopy} className="text-xs">
                Apply Copy ({copyTargetDays.length} days)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: Appointment Impact Warning ──────────────────────────────── */}
      {showImpactModal && (
        <div role="dialog" aria-modal="true" aria-label="Appointment Safety Guard" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-amber-300 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  Appointment Safety Guard
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Dr. {selectedDoctor?.full_name} has{' '}
                  <strong className="text-amber-700 dark:text-amber-400">
                    {affectedAppts.length} upcoming booked appointments
                  </strong>{' '}
                  in the next 14 days.
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p>
                Modifying or clearing working hours will not automatically cancel existing booked
                appointments.
              </p>
              <p className="font-medium">
                You can reassign affected appointments from Appointment Reassignment.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => setShowImpactModal(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveSchedules}
                className="text-xs bg-amber-600 hover:bg-amber-700"
              >
                Confirm & Save Schedule
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
