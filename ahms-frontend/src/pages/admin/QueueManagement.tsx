import React, { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { getOpdChamberByDept } from '../../lib/patientPrint'
import {
  Calendar,
  Clock,
  User,
  Users,
  CheckCircle2,
  Volume2,
  SkipForward,
  Check,
  X,
  Search,
  Plus,
  RefreshCw,
  ChevronRight,
  Printer,
} from 'lucide-react'

interface Encounter {
  id: string
  patient_id: string
  uhid: string
  patient_name: string
  department_id: string
  department_name: string
  doctor_id: string
  doctor_name: string
  encounter_type: string
  visit_type: string
  visit_date: string
  token_number: number
  status: string // 'REGISTERED' | 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED'
  priority?: string // 'Regular' | 'Senior' | 'Priority' | 'Emergency'
  check_in_time?: string
  skipped?: boolean
  isAppointment?: boolean
}

interface Patient {
  id: string
  uhid: string
  full_name: string
  mobile: string
  gender: string
  age: number
}

interface Doctor {
  id: string
  full_name: string
  department_id?: string
  department_name?: string
  room_no?: string
  is_active?: boolean
}

interface Department {
  id: string
  name: string
}

export default function QueueManagement() {
  const [encounters, setEncounters] = useState<Encounter[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDeptFilter, setSelectedDeptFilter] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false)
  const [dateFilter, setDateFilter] = useState<'today' | 'all'>('today')
  const [lastAnnounced, setLastAnnounced] = useState<string>('')
  const [actionBusyId, setActionBusyId] = useState('')
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set())

  // Issue Token Form State
  const [patientSearch, setPatientSearch] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null)
  const [issueDeptId, setIssueDeptId] = useState('')
  const [issueDoctorId, setIssueDoctorId] = useState('')
  const [issuePriority, setIssuePriority] = useState('Regular')
  const [submittingToken, setSubmittingToken] = useState(false)
  const [issuedSuccessToken, setIssuedSuccessToken] = useState<{ token: number; patient: string; doctor: string } | null>(null)

  const todayStr = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }, [])

  // 1. Load Data
  const loadQueue = async () => {
    setLoading(true)
    setError('')
    try {
      const [encRes, apptRes, patRes, docRes, deptRes] = await Promise.all([
        api.get<{ data: Encounter[] }>('/encounters'),
        api.get<{ data: any[] }>('/appointments').catch(() => ({ data: { data: [] } })),
        api.get<{ data: Patient[] }>('/patients').catch(() => ({ data: { data: [] } })),
        api.get<{ data: Doctor[] }>('/doctors').catch(() => ({ data: { data: [] } })),
        api.get<{ data: Department[] }>('/departments').catch(() => ({ data: { data: [] } })),
      ])

      const allEncounters = encRes.data.data || []
      const allAppts = apptRes.data.data || []
      const docsList = docRes.data.data || []
      const deptsList = deptRes.data.data || []

      // Merge scheduled appointments that don't already have an encounter row
      const apptItems: Encounter[] = allAppts
        .filter((a: any) => a.status === 'SCHEDULED' || a.status === 'COMPLETED')
        .filter((a: any) => !allEncounters.some((e) => e.patient_id === a.patient_id && (e.visit_date?.slice(0, 10) === a.appointment_date?.slice(0, 10))))
        .map((a: any) => {
          const doc = docsList.find((d: any) => d.id === a.doctor_id)
          const dept = deptsList.find((dp: any) => dp.id === doc?.department_id)
          return {
            id: a.id,
            patient_id: a.patient_id,
            uhid: a.patient_uhid || '',
            patient_name: a.patient_name || 'Patient',
            department_id: doc?.department_id || '',
            department_name: dept?.name || doc?.department_name || 'Ayurveda OPD',
            doctor_id: a.doctor_id,
            doctor_name: a.doctor_name || doc?.full_name || 'Doctor',
            encounter_type: 'OPD',
            visit_type: 'NEW',
            visit_date: a.appointment_date,
            token_number: a.token_number || 1,
            status: a.status === 'COMPLETED' ? 'COMPLETED' : 'WAITING',
            priority: 'Regular',
            isAppointment: true,
          }
        })

      setEncounters([...allEncounters, ...apptItems].map((e) => (skippedIds.has(e.id) ? { ...e, skipped: true } : e)))
      setPatients(patRes.data.data || [])
      setDoctors(docsList)
      setDepartments(deptsList)
    } catch (err) {
      setError(errorMessage(err, 'Failed to load live OPD queue'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadQueue()
    const timer = setInterval(() => {
      loadQueue()
    }, 20000)
    return () => clearInterval(timer)
  }, [])

  // Filtered encounters (Today's queue or All Active Queue)
  const displayedEncounters = useMemo(() => {
    return encounters.filter((e) => {
      if (e.encounter_type !== 'OPD') return false
      // The department tabs apply to the whole queue board, not only the
      // bottom table — otherwise another department's patient can appear
      // as "NOW SERVING" or "Up Next".
      if (selectedDeptFilter !== 'ALL' && e.department_id !== selectedDeptFilter) return false
      if (dateFilter === 'all') return true
      const visitDay = e.visit_date ? e.visit_date.slice(0, 10) : ''
      return visitDay === todayStr || e.status === 'IN_CONSULTATION'
    })
  }, [encounters, todayStr, dateFilter, selectedDeptFilter])

  // KPIs
  const totalIssued = displayedEncounters.length
  const completedList = displayedEncounters.filter((e) => e.status === 'COMPLETED')
  const inConsultList = displayedEncounters.filter((e) => e.status === 'IN_CONSULTATION')
  const waitingList = displayedEncounters.filter((e) => e.status === 'WAITING' || e.status === 'REGISTERED')
  const callableWaitingList = waitingList.filter((e) => {
    const d = e.visit_date ? e.visit_date.slice(0, 10) : ''
    return !d || d <= todayStr
  })
  const skippedCount = displayedEncounters.filter((e) => e.skipped).length

  const servedPercentage = totalIssued > 0 ? Math.round((completedList.length / totalIssued) * 100) : 0

  // Currently Serving Encounter
  const currentServing = inConsultList[0] || null

  // Next in Queue (only today / due patients, not future-dated appointments)
  const upNextList = callableWaitingList.slice(0, 3)

  // Voice Synthesizer / Audio Chime for announcing tokens
  const announceTokenAudio = (token: number, patientName: string, doctorOrRoom: string = 'Consultation Room', deptName?: string) => {
    setLastAnnounced(`Token #${token} - ${patientName}`)
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const roomShort = deptName ? getOpdChamberByDept(deptName).split(' (')[0] : ''
      const destination = roomShort ? `${roomShort}, ${doctorOrRoom}` : doctorOrRoom
      const text = `Attention please. Token number ${token}, ${patientName}, please proceed to ${destination}.`
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 0.92
      utterance.pitch = 1.05
      utterance.lang = 'en-IN'
      window.speechSynthesis.speak(utterance)
    }
  }

  // Action: Call Next Patient
  const handleCallNext = async () => {
    if (callableWaitingList.length === 0) {
      alert('No patients currently waiting for today.')
      return
    }
    const nextPatient = callableWaitingList[0]
    setActionBusyId(nextPatient.id)
    try {
      if (currentServing) {
        if (currentServing.isAppointment) {
          try { await api.put(`/appointments/${currentServing.id}/status`, { status: 'COMPLETED' }) } catch {}
        } else {
          await api.patch(`/encounters/${currentServing.id}/status`, { status: 'COMPLETED' })
        }
      }
      if (nextPatient.isAppointment) {
        try {
          const created = await api.post('/encounters', {
            patient_id: nextPatient.patient_id,
            department_id: nextPatient.department_id,
            doctor_id: nextPatient.doctor_id,
            encounter_type: 'OPD',
            visit_type: 'NEW',
            visit_date: nextPatient.visit_date,
          })
          if (created.data?.data?.id) {
            await api.patch(`/encounters/${created.data.data.id}/status`, { status: 'IN_CONSULTATION' })
          }
        } catch {}
      } else {
        await api.patch(`/encounters/${nextPatient.id}/status`, { status: 'IN_CONSULTATION' })
      }
      announceTokenAudio(nextPatient.token_number, nextPatient.patient_name || 'Patient', nextPatient.doctor_name ? `Dr. ${nextPatient.doctor_name}` : 'Consultation Room', nextPatient.department_name)
      await loadQueue()
    } catch (err) {
      alert(errorMessage(err, 'Failed to call next patient'))
    } finally {
      setActionBusyId('')
    }
  }

  // Action: Recall Current Patient
  const handleRecall = () => {
    if (!currentServing) {
      alert('No patient currently in consultation.')
      return
    }
    announceTokenAudio(currentServing.token_number, currentServing.patient_name || 'Patient', currentServing.doctor_name ? `Dr. ${currentServing.doctor_name}` : 'Consultation Room', currentServing.department_name)
  }

  // Action: Skip Patient (If patient is absent / not in waiting room)
  const handleSkipPatient = async (enc: Encounter) => {
    setActionBusyId(enc.id)
    try {
      if (enc.status === 'IN_CONSULTATION') {
        await api.patch(`/encounters/${enc.id}/status`, { status: 'WAITING' })
      }
      setSkippedIds((prev) => new Set(prev).add(enc.id))
      setEncounters((prev) =>
        prev.map((item) => (item.id === enc.id ? { ...item, skipped: true } : item))
      )
      if (callableWaitingList.length > 1 && enc.status === 'IN_CONSULTATION') {
        const nextInLine = callableWaitingList.find((w) => w.id !== enc.id)
        if (nextInLine) {
          await api.patch(`/encounters/${nextInLine.id}/status`, { status: 'IN_CONSULTATION' })
          announceTokenAudio(nextInLine.token_number, nextInLine.patient_name || 'Patient', nextInLine.doctor_name ? `Dr. ${nextInLine.doctor_name}` : 'Consultation Room', nextInLine.department_name)
        }
      }
      await loadQueue()
    } catch (err) {
      alert(errorMessage(err, 'Failed to skip patient'))
    } finally {
      setActionBusyId('')
    }
  }

  // Action: Complete Consultation
  const handleCompleteConsult = async (enc: Encounter) => {
    setActionBusyId(enc.id)
    try {
      if (enc.isAppointment) {
        try { await api.put(`/appointments/${enc.id}/status`, { status: 'COMPLETED' }) } catch {}
      } else {
        await api.patch(`/encounters/${enc.id}/status`, { status: 'COMPLETED' })
      }
      await loadQueue()
    } catch (err) {
      alert(errorMessage(err, 'Failed to complete consultation'))
    } finally {
      setActionBusyId('')
    }
  }

  // Action: Call Specific Waiting Patient
  const handleServeSpecific = async (enc: Encounter) => {
    setActionBusyId(enc.id)
    try {
      if (currentServing) {
        if (currentServing.isAppointment) {
          try { await api.put(`/appointments/${currentServing.id}/status`, { status: 'COMPLETED' }) } catch {}
        } else {
          await api.patch(`/encounters/${currentServing.id}/status`, { status: 'COMPLETED' })
        }
      }
      if (enc.isAppointment) {
        try {
          const created = await api.post('/encounters', {
            patient_id: enc.patient_id,
            department_id: enc.department_id,
            doctor_id: enc.doctor_id,
            encounter_type: 'OPD',
            visit_type: 'NEW',
            visit_date: enc.visit_date,
          })
          if (created.data?.data?.id) {
            await api.patch(`/encounters/${created.data.data.id}/status`, { status: 'IN_CONSULTATION' })
          }
        } catch {}
      } else {
        await api.patch(`/encounters/${enc.id}/status`, { status: 'IN_CONSULTATION' })
      }
      announceTokenAudio(enc.token_number, enc.patient_name || 'Patient', enc.doctor_name ? `Dr. ${enc.doctor_name}` : 'Consultation Room', enc.department_name)
      await loadQueue()
    } catch (err) {
      alert(errorMessage(err, 'Failed to call patient'))
    } finally {
      setActionBusyId('')
    }
  }

  // Action: Issue Token Submission
  const handleIssueTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPatient) {
      alert('Please select a patient.')
      return
    }

    const selectedDoctorId = issueDoctorId || filteredModalDoctors[0]?.id || doctors[0]?.id
    // Never fall back to the first department when a doctor was chosen:
    // the backend now rejects doctor/department mismatches.
    const selectedDoctor = doctors.find((d) => d.id === selectedDoctorId)
    const selectedDeptId = issueDeptId || selectedDoctor?.department_id || departments[0]?.id

    if (!selectedDeptId || !selectedDoctorId) {
      alert('Please ensure both Department and Doctor are selected.')
      return
    }

    setSubmittingToken(true)
    try {
      const selectedDoc = doctors.find((d) => d.id === selectedDoctorId)
      const res = await api.post<{ data: Encounter }>('/encounters', {
        patient_id: selectedPatient.id,
        department_id: selectedDeptId,
        doctor_id: selectedDoctorId,
        encounter_type: 'OPD',
        visit_type: 'NEW',
        visit_date: todayStr,
        consultation_fee: 0,
      })

      const newEnc = res.data.data
      setIssuedSuccessToken({
        token: newEnc.token_number,
        patient: selectedPatient.full_name,
        doctor: selectedDoc?.full_name || 'Assigned Physician',
      })
      announceTokenAudio(newEnc.token_number, selectedPatient.full_name, 'Registration Counter')
      setDateFilter('today')
      await loadQueue()
      setSelectedPatient(null)
      setPatientSearch('')
    } catch (err) {
      alert(errorMessage(err, 'Failed to issue token'))
    } finally {
      setSubmittingToken(false)
    }
  }

  // Department tabs list with counts
  const departmentTabs = useMemo(() => {
    const list = [
      { id: 'ALL', name: 'All Departments', count: waitingList.length },
    ]
    departments.forEach((d) => {
      const count = waitingList.filter((w) => w.department_name?.toLowerCase() === d.name.toLowerCase()).length
      list.push({ id: d.id, name: d.name, count })
    })
    return list
  }, [departments, waitingList])

  // Filtered waiting list by tab & search
  const filteredWaiting = useMemo(() => {
    return waitingList.filter((w) => {
      const matchDept = selectedDeptFilter === 'ALL' || w.department_id === selectedDeptFilter || w.department_name?.toLowerCase().includes(selectedDeptFilter.toLowerCase())
      const matchSearch =
        !searchTerm ||
        w.patient_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        w.uhid?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(w.token_number).includes(searchTerm)
      return matchDept && matchSearch
    })
  }, [waitingList, selectedDeptFilter, searchTerm])

  // Filtered doctors for Issue Token modal
  const filteredModalDoctors = useMemo(() => {
    if (!issueDeptId) return doctors
    return doctors.filter((d) => d.department_id === issueDeptId)
  }, [doctors, issueDeptId])

  // Patient live search results
  const patientSearchResults = useMemo(() => {
    if (!patientSearch.trim()) return []
    const term = patientSearch.toLowerCase()
    return patients
      .filter((p) => p.full_name?.toLowerCase().includes(term) || p.uhid?.toLowerCase().includes(term) || p.mobile?.includes(term))
      .slice(0, 5)
  }, [patients, patientSearch])

  return (
    <div className="space-y-6">
      {/* 1. Header & Breadcrumb */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100">
            Queue Management
          </h1>
          <nav className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/admin" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">Home</Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <Link to="/admin/appointments" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">Appointments</Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">Queue Management</span>
          </nav>
        </div>

        {/* Action CTAs */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Filter Toggle */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
            <button
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${dateFilter === 'today'
                  ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
            >
              Today's Queue
            </button>
            <button
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${dateFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
            >
              All Active Queue
            </button>
          </div>

          <button
            onClick={loadQueue}
            className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-teal-600 shadow-xs transition-all cursor-pointer"
            title="Refresh Queue"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>

          <Can permission="encounter.create">
            <button
              onClick={() => {
                setIssuedSuccessToken(null)
                setIsIssueModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Issue Token</span>
            </button>
          </Can>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 2. Top 4 KPI Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Metric 1: Tokens Issued */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-1">
            <div className="text-xl sm:text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white font-mono truncate">
              {totalIssued}
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Tokens Issued
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
              +{totalIssued} Active
            </div>
          </div>
          <div className="grid h-10 w-10 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
            <Users className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        {/* Metric 2: Served */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-1">
            <div className="text-xl sm:text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white font-mono truncate">
              {completedList.length}
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Served (Completed)
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold text-teal-600 dark:text-teal-400 mt-0.5 truncate">
              {servedPercentage}% of OPD
            </div>
          </div>
          <div className="grid h-10 w-10 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        {/* Metric 3: Waiting Now */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-1">
            <div className="text-xl sm:text-2xl sm:text-3xl font-semibold text-amber-600 dark:text-amber-400 font-mono truncate">
              {waitingList.length}
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Waiting Now
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold text-amber-600 mt-0.5 truncate">
              {skippedCount > 0 ? `${skippedCount} skipped` : 'In Queue'}
            </div>
          </div>
          <div className="grid h-10 w-10 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
            <Clock className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        {/* Metric 4: Avg Wait */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-1">
            <div className="text-xl sm:text-2xl sm:text-3xl font-semibold text-blue-600 dark:text-blue-400 font-mono truncate">
              ~12 min
            </div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Avg. Wait Time
            </div>
            <div className="text-[10px] sm:text-[11px] font-bold text-slate-400 mt-0.5 truncate">
              Goal 15 min
            </div>
          </div>
          <div className="grid h-10 w-10 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <Calendar className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>
      </div>

      {/* Audio Announcement Banner when speech is made */}
      {lastAnnounced && (
        <div className="flex items-center justify-between rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-teal-600 animate-pulse" />
            <span className="font-semibold">Last Audio Announcement:</span>
            <span>{lastAnnounced}</span>
          </div>
          <button onClick={() => setLastAnnounced('')} className="text-teal-600 hover:text-teal-800 cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3. Middle Bento Grid: NOW SERVING Hero Card + Throughput & Department Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT (8 Cols): Hero "NOW SERVING" Card */}
        <div className="lg:col-span-8 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 text-white p-6 sm:p-7 shadow-xl border border-slate-800 flex flex-col justify-between min-h-[380px]">
          <div>
            {/* Top Bar inside Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700/60">
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  NOW SERVING • {currentServing?.department_name || 'AYURVEDA OPD'}
                </span>
              </div>
              <span className="text-xs font-medium text-slate-300">
                Live Counter Active
              </span>
            </div>

            {/* Giant Token & Patient View */}
            <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Token Number Display */}
              <div className="lg:col-span-6 flex flex-col items-start">
                <span className="text-xs font-bold uppercase tracking-widest text-teal-300">
                  Active Consultation Token
                </span>
                <div className="mt-1 text-6xl sm:text-7xl font-black font-mono tracking-tight text-white drop-shadow-md">
                  {currentServing ? `#${currentServing.token_number}` : '—'}
                </div>

                {currentServing ? (
                  <div className="mt-3 space-y-1">
                    <p className="text-lg font-bold text-white flex items-center gap-2">
                      <User className="h-4 w-4 text-teal-300" />
                      {currentServing.patient_name || 'Unnamed Patient'}
                    </p>
                    <p className="text-xs text-slate-200">
                      {currentServing.uhid && <span className="font-mono bg-slate-800 px-2 py-0.5 rounded mr-2 text-teal-300">#{currentServing.uhid}</span>}
                      Dr. {currentServing.doctor_name || 'Ayurvedic Physician'}
                    </p>
                    <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5 pt-0.5">
                      <span>📍</span>
                      <span>{getOpdChamberByDept(currentServing.department_name)}</span>
                    </p>
                    <p className="text-[11px] text-teal-300 font-semibold pt-0.5">
                      ● Consultation In-Progress
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 text-sm text-slate-200 font-normal">
                    No patient currently inside consultation room. Click "Call Next Patient" below to serve waiting patient.
                  </div>
                )}
              </div>

              {/* Up Next Sub-Box */}
              <div className="lg:col-span-6 bg-slate-900/90 rounded-2xl border border-slate-700/80 p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-300 pb-2 border-b border-slate-800 flex items-center justify-between">
                  <span>Up Next in Line</span>
                  <span className="text-[10px] text-teal-300 font-mono font-bold">Queue ({waitingList.length})</span>
                </div>

                {upNextList.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-300 font-normal">
                    Waiting room queue is clear.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {upNextList.map((item, index) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs bg-slate-800/80 rounded-xl px-3 py-2 border border-slate-700/60"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-teal-300 bg-teal-950 px-2 py-0.5 rounded text-[11px]">
                            #{item.token_number}
                          </span>
                          <span className="font-semibold text-white truncate max-w-[130px]">
                            {item.patient_name}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-300 font-medium">
                          ~{5 * (index + 1)} min
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Action Control Buttons (Bright & High Contrast) */}
          <div className="mt-6 pt-5 border-t border-slate-700/60 flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleCallNext}
              disabled={waitingList.length === 0 || !!actionBusyId}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 px-5 py-2.5 text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Volume2 className="h-4 w-4" />
              <span>Call Next Patient</span>
            </button>

            <button
              onClick={handleRecall}
              disabled={!currentServing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white font-semibold px-4 py-2.5 text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Re-announce token over speaker"
            >
              <Volume2 className="h-4 w-4 text-teal-300" />
              <span>Recall</span>
            </button>

            <button
              onClick={() => currentServing && handleSkipPatient(currentServing)}
              disabled={!currentServing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/60 bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold px-4 py-2.5 text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Patient absent/not in waiting room? Skip to next"
            >
              <SkipForward className="h-4 w-4" />
              <span>Skip (Not Present)</span>
            </button>

            {currentServing && (
              <button
                onClick={() => handleCompleteConsult(currentServing)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2.5 text-xs sm:text-sm transition-all cursor-pointer ml-auto"
              >
                <Check className="h-4 w-4" />
                <span>Complete Consultation</span>
              </button>
            )}
          </div>
        </div>

        {/* RIGHT (4 Cols): Throughput & Department Wait Times */}
        <div className="lg:col-span-4 space-y-5">
          {/* Widget 1: Today's Throughput */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Today's Throughput</h3>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded">
                On Track
              </span>
            </div>

            <div className="flex items-center justify-around py-2">
              <div className="relative flex items-center justify-center">
                <svg className="h-28 w-28 -rotate-90 transform" viewBox="0 0 36 36">
                  <path
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="3.8"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className="text-teal-600 dark:text-teal-400 transition-all duration-1000 stroke-current"
                    strokeDasharray={`${servedPercentage}, 100`}
                    strokeWidth="3.8"
                    strokeLinecap="round"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono">{servedPercentage}%</span>
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Served</span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
                  <span className="text-slate-500 dark:text-slate-400">Issued:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{totalIssued}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="text-slate-500 dark:text-slate-400">Served:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{completedList.length}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  <span className="text-slate-500 dark:text-slate-400">Waiting:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{waitingList.length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Widget 2: Wait by Ayurvedic Department */}
          <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Wait by Department</h3>
              <span className="text-[10px] font-bold text-slate-400">Avg. minutes</span>
            </div>

            <div className="space-y-3.5">
              {[
                { name: 'Panchakarma', waiting: 12, waitMin: '9 min', pct: 40, color: 'bg-emerald-500' },
                { name: 'Kayachikitsa', waiting: 8, waitMin: '14 min', pct: 60, color: 'bg-amber-500' },
                { name: 'Shalya Tantra', waiting: 9, waitMin: '19 min', pct: 85, color: 'bg-rose-500' },
                { name: 'Kaumarbhritya', waiting: 5, waitMin: '6 min', pct: 30, color: 'bg-teal-500' },
              ].map((dept) => (
                <div key={dept.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {dept.name} <span className="text-[10px] text-slate-400 font-normal">({dept.waiting} waiting)</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
                      {dept.waitMin}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${dept.color} rounded-full`} style={{ width: `${dept.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bottom Row: Waiting Lists (Left 8 Cols) & Doctor Counters (Right 4 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Waiting Lists */}
        <div className="lg:col-span-8 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Waiting Lists</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {waitingList.length} patients currently waiting across departments
              </p>
            </div>

            {/* Search Box */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search token or patient..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full sm:w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Department Tabs */}
          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
            {departmentTabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedDeptFilter(t.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${selectedDeptFilter === t.id
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
              >
                <span>{t.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${selectedDeptFilter === t.id ? 'bg-teal-800 text-teal-100' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          {/* Waiting List Items */}
          <div className="mt-4 space-y-3">
            {filteredWaiting.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700 mb-2" />
                <p className="font-normal text-slate-500">No waiting patients found for this department filter.</p>
                <button
                  onClick={() => setIsIssueModalOpen(true)}
                  className="mt-3 text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Issue Token for New Patient
                </button>
              </div>
            ) : (
              filteredWaiting.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border transition-all ${item.skipped
                      ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/20'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                    }`}
                >
                  {/* Left: Token Number + Patient Details */}
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-base font-bold">
                      #{item.token_number}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/admin/patients/${item.patient_id}`}
                          className="font-bold text-slate-900 dark:text-white text-sm hover:text-teal-600 transition-colors"
                        >
                          {item.patient_name || 'Patient'}
                        </Link>
                        {item.uhid && <span className="font-mono text-[10px] text-slate-400">#{item.uhid}</span>}
                        {item.skipped && (
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 px-1.5 py-0.5 rounded">
                            Skipped
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.department_name} • Dr. {item.doctor_name || 'Physician'}
                      </p>
                    </div>
                  </div>

                  {/* Middle / Right: Wait Time + Priority + Action Buttons */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                    <div className="text-right">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                        ~{10 + idx * 5} min wait
                      </span>
                      <span className="text-[10px] font-bold text-teal-700 bg-teal-50 dark:bg-teal-950/50 dark:text-teal-300 px-2 py-0.5 rounded-full inline-block mt-0.5">
                        {item.priority || 'Regular'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.visit_date && item.visit_date.slice(0, 10) > todayStr ? (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold">
                          Scheduled: {item.visit_date.slice(0, 10)}
                        </span>
                      ) : (
                        <>
                          <button
                            onClick={() => handleServeSpecific(item)}
                            disabled={!!actionBusyId}
                            className="inline-flex items-center gap-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-all cursor-pointer"
                            title="Serve This Patient Now"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            <span>Serve</span>
                          </button>

                          <button
                            onClick={() => handleSkipPatient(item)}
                            disabled={!!actionBusyId}
                            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
                            title="Patient not present in waiting room? Skip"
                          >
                            <SkipForward className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Doctor Counters */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Counters & Doctors</h3>
            <span className="text-xs text-slate-400 font-semibold">{doctors.length} Doctors</span>
          </div>

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
            {doctors.map((doc, idx) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold text-xs">
                    Dr
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {doc.full_name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {doc.department_name || 'Ayurveda OPD'}
                    </p>
                  </div>
                </div>

                <span
                  className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md ${idx === 0
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                      : idx === 1
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                >
                  Room {idx + 1}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Issue Token Modal */}
      {isIssueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Issue Token</h3>
              <button
                onClick={() => setIsIssueModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {issuedSuccessToken ? (
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="text-xl font-semibold text-slate-900 dark:text-white">
                    Token #{issuedSuccessToken.token} Issued!
                  </h4>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    Patient: <span className="font-semibold">{issuedSuccessToken.patient}</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Assigned to: {issuedSuccessToken.doctor}
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    Print Token Slip
                  </button>
                  <button
                    onClick={() => {
                      setIssuedSuccessToken(null)
                      setIsIssueModalOpen(false)
                    }}
                    className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Done & Return to Queue
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleIssueTokenSubmit} className="p-6 space-y-4">
                {/* Patient Search & Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Patient Name *
                  </label>
                  {selectedPatient ? (
                    <div className="flex items-center justify-between rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/40 p-2.5">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white text-xs">
                          {selectedPatient.full_name}
                        </p>
                        <p className="text-[11px] text-teal-700 dark:text-teal-300 font-mono">
                          UHID: #{selectedPatient.uhid} • Phone: {selectedPatient.mobile || '—'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPatient(null)}
                        className="text-xs font-bold text-slate-400 hover:text-red-600 cursor-pointer p-1"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search patient by Name, UHID or Phone..."
                        value={patientSearch}
                        onChange={(e) => setPatientSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      {patientSearchResults.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg divide-y divide-slate-100 dark:divide-slate-700/60 overflow-hidden">
                          {patientSearchResults.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSelectedPatient(p)
                                setPatientSearch('')
                              }}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-teal-50 dark:hover:bg-slate-700/50 cursor-pointer flex items-center justify-between text-xs"
                            >
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white block">{p.full_name}</span>
                                <span className="text-[10px] text-slate-400 font-mono">UHID: {p.uhid}</span>
                              </div>
                              <span className="text-[11px] font-medium text-slate-500">{p.mobile}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Ayurvedic Department */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Department *
                    </label>
                    <select
                      value={issueDeptId}
                      onChange={(e) => setIssueDeptId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="">Select Department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Doctor */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Doctor
                    </label>
                    <select
                      value={issueDoctorId}
                      onChange={(e) => setIssueDoctorId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="">Any Available Doctor</option>
                      {filteredModalDoctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Priority Selection */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={issuePriority}
                    onChange={(e) => setIssuePriority(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="Regular">Regular</option>
                    <option value="Senior">Senior Citizen</option>
                    <option value="Priority">Priority / VIP</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>

                {/* Modal Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsIssueModalOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingToken || !selectedPatient}
                    className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-40"
                  >
                    {submittingToken ? 'Generating Token...' : 'Issue Token'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
