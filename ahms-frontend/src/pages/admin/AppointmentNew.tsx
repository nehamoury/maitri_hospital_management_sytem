import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Button, Input, Select, Field, Badge, Spinner } from '../../components/ui'
import { PatientCombobox } from '../../components/PatientCombobox'
import { printAppointmentSlip, getOpdRoomByDept, type AppointmentSlipData } from '../../lib/patientPrint'
import {
  Calendar,
  ArrowLeft,
  Stethoscope,
  User,
  Phone,
  ArrowRightLeft,
  Clock,
  Activity,
  Ticket,
  CheckCircle2,
  Sparkles,
  Printer,
  UserPlus,
  Users,
  AlertTriangle,
  PlaneTakeoff,
  Moon,
  MapPin,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'

interface Patient {
  id: string
  uhid: string
  full_name: string
  mobile?: string
  gender?: string
  age?: number
  blood_group?: string
}

interface Doctor {
  id: string
  full_name: string
  department_id?: string
  department_name?: string
  specialization?: string
  consultation_fee?: number
  room_no?: string
}

interface Department {
  id: string
  name: string
  room_no?: string
}

interface AvailabilityInfo {
  doctor_id: string
  doctor_name: string
  date: string
  status: 'Available' | 'Half Day' | 'On Leave' | 'Not Scheduled' | string
  leave_type?: string
}

interface DoctorScheduleItem {
  id: string
  doctor_id: string
  weekday: number
  start_time: string
  end_time: string
  is_active: boolean
}

const TIME_SLOTS = [
  { value: '09:00 AM', label: '09:00 AM - 09:30 AM (Morning)', t24: '09:00' },
  { value: '09:30 AM', label: '09:30 AM - 10:00 AM (Morning)', t24: '09:30' },
  { value: '10:00 AM', label: '10:00 AM - 10:30 AM (Peak OPD)', t24: '10:00' },
  { value: '10:30 AM', label: '10:30 AM - 11:00 AM (Peak OPD)', t24: '10:30' },
  { value: '11:00 AM', label: '11:00 AM - 11:30 AM (General OPD)', t24: '11:00' },
  { value: '11:30 AM', label: '11:30 AM - 12:00 PM (General OPD)', t24: '11:30' },
  { value: '12:00 PM', label: '12:00 PM - 12:30 PM (Mid-day)', t24: '12:00' },
  { value: '02:00 PM', label: '02:00 PM - 02:30 PM (Afternoon)', t24: '14:00' },
  { value: '02:30 PM', label: '02:30 PM - 03:00 PM (Afternoon)', t24: '14:30' },
  { value: '03:00 PM', label: '03:00 PM - 03:30 PM (Evening OPD)', t24: '15:00' },
  { value: '03:30 PM', label: '03:30 PM - 04:00 PM (Evening OPD)', t24: '15:30' },
  { value: '04:00 PM', label: '04:00 PM - 04:30 PM (Evening OPD)', t24: '16:00' },
  { value: '04:30 PM', label: '04:30 PM - 05:00 PM (Closing OPD)', t24: '16:30' },
  { value: '05:00 PM', label: '05:00 PM - 05:30 PM (Evening Shift)', t24: '17:00' },
  { value: '05:30 PM', label: '05:30 PM - 06:00 PM (Evening Shift)', t24: '17:30' },
  { value: '06:00 PM', label: '06:00 PM - 06:30 PM (Evening Shift)', t24: '18:00' },
  { value: '06:30 PM', label: '06:30 PM - 07:00 PM (Evening Shift)', t24: '18:30' },
  { value: '07:00 PM', label: '07:00 PM - 07:30 PM (Evening Shift)', t24: '19:00' },
  { value: '07:30 PM', label: '07:30 PM - 08:00 PM (Evening Shift)', t24: '19:30' },
]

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

const COMMON_SYMPTOMS = [
  'Joint Pain (Sandhivata)',
  'Acidity & Indigestion (Amlapitta)',
  'Skin Care (Twak Roga)',
  'Insomnia & Stress (Nidranasa)',
  'Respiratory Care (Kasa-Swasa)',
  'Routine OPD Consultation'
]

export default function AppointmentNew() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedDoctorId = (searchParams.get('doctor_id') || '').trim()
  const preselectedPatientId = (searchParams.get('patient_id') || '').trim()

  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [issuedSuccess, setIssuedSuccess] = useState<(AppointmentSlipData & { room_text: string }) | null>(null)

  // Live doctor availability & schedule state
  const [availability, setAvailability] = useState<AvailabilityInfo | null>(null)
  const [allDoctorsAvailability, setAllDoctorsAvailability] = useState<Record<string, AvailabilityInfo>>({})
  const [doctorSchedules, setDoctorSchedules] = useState<DoctorScheduleItem[]>([])
  const [loadingAvailability, setLoadingAvailability] = useState(false)

  const todayStr = new Date().toISOString().split('T')[0]

  const [form, setForm] = useState({
    patient_id: preselectedPatientId,
    department_id: '',
    doctor_id: preselectedDoctorId,
    appointment_date: todayStr,
    time_slot: '10:00 AM',
    mode: 'In-person',
    reason: '',
  })

  useEffect(() => {
    // If a patient was pre-selected from patient details page, fetch their record specifically to guarantee selection
    if (preselectedPatientId) {
      setForm((f) => ({ ...f, patient_id: preselectedPatientId }))
      api.get<{ data: Patient }>(`/patients/${preselectedPatientId}`)
        .then((res) => {
          if (res.data?.data) {
            const p = res.data.data
            setPatients((prev) => {
              if (prev.some((x) => x.id === p.id)) return prev
              return [p, ...prev]
            })
          }
        })
        .catch(() => {})
    }

    Promise.allSettled([
      api.get<{ data: Patient[] }>('/patients'),
      api.get<{ data: Doctor[] }>('/doctors'),
      api.get<{ data: Department[] }>('/departments'),
    ]).then(([pRes, dRes, depRes]) => {
      if (pRes.status === 'fulfilled') {
        const fetched = pRes.value.data.data || []
        setPatients((prev) => {
          const existingIds = new Set(fetched.map((x) => x.id))
          const extras = prev.filter((x) => !existingIds.has(x.id))
          return [...extras, ...fetched]
        })
      }
      if (dRes.status === 'fulfilled') {
        const docs = dRes.value.data.data || []
        setDoctors(docs)
        if (preselectedDoctorId) {
          const matched = docs.find((d) => d.id === preselectedDoctorId)
          if (matched && matched.department_id) {
            setForm((f) => ({ ...f, department_id: matched.department_id! }))
          }
        }
      }
      if (depRes.status === 'fulfilled') setDepartments(depRes.value.data.data || [])
    })
  }, [preselectedPatientId, preselectedDoctorId])

  const selectedPatient = useMemo(() => {
    return patients.find((p) => p.id === form.patient_id)
  }, [patients, form.patient_id])

  const selectedDoctor = useMemo(() => {
    return doctors.find((d) => d.id === form.doctor_id)
  }, [doctors, form.doctor_id])

  const selectedDepartment = useMemo(() => {
    return departments.find((d) => d.id === form.department_id)
  }, [departments, form.department_id])

  const filteredDoctors = useMemo(() => {
    if (!form.department_id) return doctors
    return doctors.filter((d) => d.department_id === form.department_id)
  }, [doctors, form.department_id])

  // Fetch all doctors' availability for the selected date (for dropdown badges)
  useEffect(() => {
    if (!form.appointment_date) return
    let cancelled = false
    api
      .get<{ data: AvailabilityInfo[] }>(
        `/doctor-availability?from=${form.appointment_date}&to=${form.appointment_date}`
      )
      .then((res) => {
        if (cancelled) return
        const map: Record<string, AvailabilityInfo> = {}
        for (const item of res.data?.data || []) {
          if (item.doctor_id) map[item.doctor_id] = item
        }
        setAllDoctorsAvailability(map)
      })
      .catch(() => {
        if (!cancelled) setAllDoctorsAvailability({})
      })
    return () => {
      cancelled = true
    }
  }, [form.appointment_date])

  // Fetch live availability and weekly shifts whenever doctor or date changes
  useEffect(() => {
    if (!form.doctor_id || !form.appointment_date) {
      setAvailability(null)
      setDoctorSchedules([])
      return
    }
    let cancelled = false
    setLoadingAvailability(true)
    Promise.allSettled([
      api.get<{ data: AvailabilityInfo[] }>(
        `/doctor-availability?doctor_id=${form.doctor_id}&from=${form.appointment_date}&to=${form.appointment_date}`
      ),
      api.get<{ data: DoctorScheduleItem[] }>(
        `/doctor-schedules?doctor_id=${form.doctor_id}`
      ),
    ])
      .then(([availRes, schedRes]) => {
        if (cancelled) return
        if (availRes.status === 'fulfilled') {
          const list = availRes.value.data.data || []
          setAvailability(list[0] || null)
        } else {
          setAvailability(null)
        }
        if (schedRes.status === 'fulfilled') {
          setDoctorSchedules(schedRes.value.data.data || [])
        } else {
          setDoctorSchedules([])
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAvailability(false)
      })
    return () => {
      cancelled = true
    }
  }, [form.doctor_id, form.appointment_date])

  const dayShifts = useMemo(() => {
    if (!form.appointment_date) return []
    const dt = new Date(form.appointment_date + 'T00:00:00')
    if (isNaN(dt.getTime())) return []
    const weekday = dt.getDay()
    return doctorSchedules
      .filter((s) => s.is_active && s.weekday === weekday)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
  }, [doctorSchedules, form.appointment_date])

  const hasConfiguredSchedule = useMemo(
    () => doctorSchedules.some((s) => s.is_active),
    [doctorSchedules]
  )

  const isDoctorUnavailable =
    availability?.status === 'On Leave' || availability?.status === 'Not Scheduled'

  const slotOptions = useMemo(() => {
    return TIME_SLOTS.map((slot) => {
      let disabled = false
      let reason = ''
      if (isDoctorUnavailable) {
        disabled = true
        reason = availability?.status === 'On Leave' ? 'On Leave' : 'Day Off'
      } else if (availability?.leave_type === 'FIRST_HALF' && slot.t24 < '12:00') {
        disabled = true
        reason = 'First Half Leave'
      } else if (availability?.leave_type === 'SECOND_HALF' && slot.t24 >= '12:00') {
        disabled = true
        reason = 'Second Half Leave'
      } else if (hasConfiguredSchedule) {
        const inShift = dayShifts.some(
          (sh) => slot.t24 >= sh.start_time && slot.t24 < sh.end_time
        )
        if (!inShift) {
          disabled = true
          reason = 'Outside OPD Shift'
        }
      }
      return { ...slot, disabled, reason }
    })
  }, [isDoctorUnavailable, availability, hasConfiguredSchedule, dayShifts])

  // Auto-select first valid slot if current selection becomes disabled
  useEffect(() => {
    if (!form.doctor_id || isDoctorUnavailable) return
    const current = slotOptions.find((s) => s.value === form.time_slot)
    if (current && current.disabled) {
      const firstValid = slotOptions.find((s) => !s.disabled)
      if (firstValid) {
        setForm((f) => ({ ...f, time_slot: firstValid.value }))
      }
    }
  }, [form.doctor_id, form.time_slot, slotOptions, isDoctorUnavailable])

  // Get Initials for Avatar
  const getInitials = (name: string) => {
    if (!name) return 'PT'
    const parts = name.trim().split(/\s+/)
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!form.patient_id) {
      setError('Please select a patient (कृपया मरीज़ का चयन करें)')
      setLoading(false)
      return
    }
    if (!form.doctor_id) {
      setError('Please select a consulting doctor (कृपया डॉक्टर का चयन करें)')
      setLoading(false)
      return
    }
    if (!form.appointment_date) {
      setError('Please choose an appointment date (कृपया परामर्श दिनांक चुनें)')
      setLoading(false)
      return
    }
    if (isDoctorUnavailable) {
      setError(
        availability?.status === 'On Leave'
          ? `${selectedDoctor?.full_name || 'Selected doctor'} is on approved leave on ${form.appointment_date}. Please choose another date or doctor.`
          : `${selectedDoctor?.full_name || 'Selected doctor'} has a Day Off on ${form.appointment_date}. Please choose another date or doctor.`
      )
      setLoading(false)
      return
    }

    try {
      const payload = {
        patient_id: form.patient_id,
        doctor_id: form.doctor_id,
        // Derived from the doctor when the user did not pick a department,
        // so the backend department/doctor consistency check always passes.
        department_id: form.department_id || selectedDoctor?.department_id || undefined,
        appointment_date: form.appointment_date,
        time_slot: form.time_slot,
        reason: form.reason ? `[${form.mode}] ${form.reason}` : form.mode,
      }

      const res = await api.post<{ data: any }>('/appointments', payload)
      window.dispatchEvent(new Event('ahms:data-changed'))
      const created = res.data?.data

      const deptName = selectedDoctor?.department_name || selectedDepartment?.name || 'Ayurveda General OPD'
      const roomText = getOpdRoomByDept(deptName, selectedDoctor?.room_no || selectedDepartment?.room_no)

      const slipData: AppointmentSlipData & { room_text: string } = {
        id: created?.id,
        patient_name: created?.patient_name || selectedPatient?.full_name || '',
        patient_uhid: created?.patient_uhid || selectedPatient?.uhid || '',
        patient_mobile: selectedPatient?.mobile,
        patient_gender: selectedPatient?.gender,
        patient_age: selectedPatient?.age,
        doctor_name: created?.doctor_name || selectedDoctor?.full_name || '',
        department_name: deptName,
        specialization: selectedDoctor?.specialization,
        consultation_fee: selectedDoctor?.consultation_fee || 0,
        token_number: created?.token_number || 1,
        appointment_date: created?.appointment_date || form.appointment_date,
        time_slot: created?.time_slot || form.time_slot,
        status: created?.status || 'SCHEDULED',
        reason: created?.reason || form.reason,
        room_no: roomText,
        room_text: roomText,
      }

      // Automatically trigger OPD Token print dialog
      try {
        printAppointmentSlip(slipData)
      } catch (printErr) {
        console.error('Auto print failed:', printErr)
      }

      toast.success(`Token #${slipData.token_number} generated successfully!`)
      setIssuedSuccess(slipData)
    } catch (err) {
      setError(errorMessage(err, 'Failed to book appointment'))
      toast.error('Failed to book appointment')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span>/</span>
            {selectedPatient ? (
              <>
                <Link to={`/admin/patients/${selectedPatient.id}`} className="hover:text-primary transition-colors">
                  {selectedPatient.full_name}
                </Link>
                <span>/</span>
              </>
            ) : (
              <>
                <Link to="/admin/appointments" className="hover:text-primary transition-colors">Appointments</Link>
                <span>/</span>
              </>
            )}
            <span className="text-foreground font-semibold">Book Appointment</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <Calendar className="h-6 w-6 text-primary" />
            Book Clinical Appointment
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Schedule an OPD patient consultation, assign Ayurvedic practitioner, and issue Queue Token.
          </p>
        </div>

        <Button 
          variant="secondary" 
          onClick={() => preselectedPatientId ? navigate(`/admin/patients/${preselectedPatientId}`) : navigate('/admin/appointments')} 
          className="self-start sm:self-auto cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          {preselectedPatientId ? 'Back to Patient' : 'Back to Appointments'}
        </Button>
      </div>

      {/* ── STEP 2 OF 2 BANNER (If redirected directly from Add Patient) ── */}
      {searchParams.get('auto_opd') === 'true' && !issuedSuccess && (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/95 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-emerald-950 dark:text-emerald-100 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold text-base shadow-xs">
              ✓
            </span>
            <div>
              <h4 className="text-sm font-bold flex items-center gap-1.5">
                नया मरीज़ सफलतापूर्वक पंजीकृत हुआ! (Patient Registered)
              </h4>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                मरीज़ का विवरण सुरक्षित हो गया है। अब डॉक्टर और विभाग चुनकर <b>OPD टोकन पर्ची</b> जारी करें।
              </p>
            </div>
          </div>
          <span className="self-start sm:self-auto px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-200/90 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200 tracking-wider">
            STEP 2 OF 2: ISSUE OPD TOKEN
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      {/* ── SUCCESS SCREEN (When Token has been issued) ── */}
      {issuedSuccess ? (
        <Card className="overflow-hidden border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 rounded-2xl shadow-sm">
          {/* Top Status Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 sm:px-6 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-emerald-100 dark:border-emerald-900/60">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-tight">
                  ओपीडी टोकन पर्ची जारी की गई
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  OPD Consultation &amp; Queue Token generated • Print window opened
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2.5 bg-teal-700 text-white px-4 py-2 rounded-xl shadow-xs self-start sm:self-auto">
              <Ticket className="h-4 w-4 text-teal-200 shrink-0" />
              <div className="flex items-baseline gap-2">
                <span className="text-[10px] uppercase font-semibold tracking-wider text-teal-100">Token</span>
                <span className="text-xl font-bold font-mono leading-none">
                  #{String(issuedSuccess.token_number).padStart(2, '0')}
                </span>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {/* Patient & Doctor 2-Column Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Patient Information
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                    {issuedSuccess.patient_name}
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800 font-semibold">
                    UHID #{issuedSuccess.patient_uhid.replace(/^#/, '')}
                  </span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {[
                    issuedSuccess.patient_gender,
                    issuedSuccess.patient_age ? `${issuedSuccess.patient_age} Yrs` : null,
                    issuedSuccess.patient_mobile ? `+91 ${issuedSuccess.patient_mobile}` : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Stethoscope className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Doctor &amp; Department
                </div>
                <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  Dr. {issuedSuccess.doctor_name.replace(/^Dr\.\s*/i, '')}
                </div>
                <div>
                  <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200">
                    {issuedSuccess.department_name?.toUpperCase() || 'AYURVEDA OPD'}
                  </span>
                </div>
              </div>
            </div>

            {/* Consultation Room & Waiting Instruction */}
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="h-9 w-9 shrink-0 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Assigned Consultation Room
                  </div>
                  <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {issuedSuccess.room_text}
                  </div>
                </div>
              </div>
              <p className="text-xs text-amber-900/90 dark:text-amber-200/90 sm:text-right sm:max-w-xs leading-relaxed">
                मरीज़ को रूम के बाहर वेटिंग एरिया में बैठने को कहें। टोकन <b>#{issuedSuccess.token_number}</b> आने पर अंदर जाएं।
              </p>
            </div>

            {/* Clean Single-Row Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => printAppointmentSlip(issuedSuccess)}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  title="पर्ची दोबारा प्रिंट करें"
                >
                  <Printer className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Re-print Slip</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate('/admin/queue-management')}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  title="टोकन कतार बोर्ड देखें"
                >
                  <Users className="h-3.5 w-3.5 text-slate-500" />
                  <span>Queue Board</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setIssuedSuccess(null)
                    setForm({
                      patient_id: '',
                      department_id: '',
                      doctor_id: '',
                      appointment_date: todayStr,
                      time_slot: '10:00 AM',
                      mode: 'In-person',
                      reason: '',
                    })
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Book Another</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => navigate('/admin/patients/new')}
                  className="bg-teal-700 hover:bg-teal-800 text-white font-semibold flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  title="अगला नया मरीज़ जोड़ें"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Next Patient</span>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
      /* Main Unified Consultation Booking Form */
      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="p-5 sm:p-7 shadow-sm border border-border bg-card rounded-2xl space-y-6">
          
          {/* Section 1: Patient Context / Selection */}
          <div className="space-y-3 pb-6 border-b border-border/80">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                1. Patient Details (मरीज़ का विवरण)
              </h2>
              {selectedPatient && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified Patient
                </span>
              )}
            </div>

            {selectedPatient ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl border border-teal-500/30 bg-teal-50/40 dark:bg-teal-950/20 transition-all">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-11 w-11 shrink-0 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white font-bold text-sm flex items-center justify-center shadow-xs">
                    {getInitials(selectedPatient.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-base text-slate-900 dark:text-white">
                        {selectedPatient.full_name}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shadow-2xs">
                        UHID: {selectedPatient.uhid}
                      </span>
                      {selectedPatient.gender && (
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium">
                          {selectedPatient.age ? `${selectedPatient.age}y • ` : ''}{selectedPatient.gender}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {selectedPatient.mobile && (
                        <span className="flex items-center gap-1 font-medium">
                          <Phone className="h-3 w-3 text-emerald-600" /> {selectedPatient.mobile}
                        </span>
                      )}
                      {selectedPatient.blood_group && (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          Blood: {selectedPatient.blood_group}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, patient_id: '' }))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors self-start sm:self-auto cursor-pointer"
                  title="Choose another patient"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>Change Patient</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <PatientCombobox
                  patients={patients}
                  value={form.patient_id}
                  onChange={(patientId) => setForm({ ...form, patient_id: patientId })}
                  required
                  label=""
                  hint="Search by Patient Name, UHID, or Mobile number"
                  placeholder="Type name, mobile, or UHID to select patient..."
                />
                <p className="text-xs text-muted-foreground">
                  Patient not registered yet?{' '}
                  <Link to="/admin/patients/new" className="text-primary font-bold hover:underline">
                    + Register New Patient First
                  </Link>
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Clinical Department & Doctor Assignment */}
          <div className="space-y-4 pb-6 border-b border-border/80">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-primary" />
              2. Doctor & Clinical Wing (डॉक्टर व विभाग)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Field label="Clinical Department" hint="Filter doctors by department">
                <div className="relative">
                  <Select
                    value={form.department_id}
                    onChange={(e) => {
                      setForm({ ...form, department_id: e.target.value, doctor_id: '' })
                    }}
                    className="font-medium"
                  >
                    <option value="">ALL HOSPITAL DEPARTMENTS</option>
                    {departments.map((dep) => (
                      <option key={dep.id} value={dep.id}>
                        {dep.name.toUpperCase()}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>

              <Field label="Consulting Doctor *" hint="Select physician for OPD consultation">
                <Select
                  required
                  value={form.doctor_id}
                  onChange={(e) => {
                    const docId = e.target.value
                    const matched = doctors.find((d) => d.id === docId)
                    setForm({
                      ...form,
                      doctor_id: docId,
                      department_id: matched?.department_id || form.department_id
                    })
                  }}
                  className="font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="">-- Select Consulting Doctor --</option>
                  {filteredDoctors.map((doc) => {
                    const docAvail = allDoctorsAvailability[doc.id]
                    const statusTag = docAvail
                      ? docAvail.status === 'Not Scheduled'
                        ? 'Day Off'
                        : docAvail.status
                      : ''
                    return (
                      <option key={doc.id} value={doc.id}>
                        {doc.full_name} {doc.specialization ? `(${doc.specialization})` : ''}{statusTag ? ` — ${statusTag}` : ''}
                      </option>
                    )
                  })}
                </Select>
              </Field>
            </div>

            {selectedDoctor && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">📍</span>
                    <div>
                      <span className="font-bold text-amber-900 dark:text-amber-200">
                        ओपीडी रूम (Consultation Room Number):
                      </span>
                      <span className="ml-1.5 font-extrabold text-amber-950 dark:text-amber-100 text-sm">
                        {getOpdRoomByDept(selectedDoctor.department_name || selectedDepartment?.name, selectedDoctor.room_no || selectedDepartment?.room_no)}
                      </span>
                    </div>
                  </div>
                  <span className="self-start sm:self-auto text-[11px] font-bold px-2.5 py-0.5 rounded bg-amber-200/90 text-amber-950 dark:bg-amber-900 dark:text-amber-200">
                    GROUND FLOOR
                  </span>
                </div>

                {/* Live Doctor Availability Banner */}
                {loadingAvailability ? (
                  <div className="p-3 rounded-xl border border-border bg-muted/30 flex items-center gap-2 text-xs text-muted-foreground">
                    <Spinner /> Checking {selectedDoctor.full_name}'s availability for {form.appointment_date}...
                  </div>
                ) : availability ? (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      availability.status === 'Available'
                        ? 'border-emerald-300/80 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-950 dark:text-emerald-100'
                        : availability.status === 'Half Day'
                        ? 'border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/25 text-amber-950 dark:text-amber-100'
                        : availability.status === 'On Leave'
                        ? 'border-red-300 bg-red-50/80 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                        : 'border-slate-300 bg-slate-100/80 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {availability.status === 'Available' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : availability.status === 'Half Day' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : availability.status === 'On Leave' ? (
                        <PlaneTakeoff className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      ) : (
                        <Moon className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold">
                            Live Availability ({form.appointment_date}):
                          </span>
                          <Badge
                            color={
                              availability.status === 'Available'
                                ? 'green'
                                : availability.status === 'Half Day'
                                ? 'amber'
                                : availability.status === 'On Leave'
                                ? 'red'
                                : 'slate'
                            }
                          >
                            {availability.status === 'Not Scheduled' ? 'Day Off' : availability.status}
                          </Badge>
                          {availability.leave_type && (
                            <span className="text-[11px] font-semibold opacity-80">
                              ({availability.leave_type.replace('_', ' ')})
                            </span>
                          )}
                        </div>
                        <p className="mt-1 opacity-90">
                          {availability.status === 'On Leave'
                            ? 'Doctor is on approved leave on this date. Please select another date or doctor.'
                            : availability.status === 'Not Scheduled'
                            ? 'Doctor has a weekly Day Off on this date. Please select another date or doctor.'
                            : dayShifts.length > 0
                            ? `OPD Shifts: ${dayShifts
                                .map((s) => `${formatTime12h(s.start_time)} – ${formatTime12h(s.end_time)}`)
                                .join(' | ')}`
                            : 'Standard OPD Hours (No custom shift restrictions configured)'}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Section 3: Schedule, Time Slot & Mode */}
          <div className="space-y-4 pb-6 border-b border-border/80">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              3. Schedule & Mode (दिनांक व समय स्लॉट)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <Field label="Appointment Date *" hint="Consultation date">
                <Input
                  type="date"
                  required
                  min={todayStr}
                  value={form.appointment_date}
                  onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
                  className="font-medium font-mono"
                />
              </Field>

              <Field label="Preferred Time Slot" hint="Filtered by doctor's OPD shift & leave">
                <Select
                  value={form.time_slot}
                  onChange={(e) => setForm({ ...form, time_slot: e.target.value })}
                  disabled={isDoctorUnavailable}
                  className="font-medium"
                >
                  {slotOptions.map((slot) => (
                    <option key={slot.value} value={slot.value} disabled={slot.disabled}>
                      {slot.label}
                      {slot.disabled && slot.reason ? ` — [${slot.reason}]` : ''}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Consultation Mode" hint="In-person or Tele-consult">
                <Select
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value })}
                  className="font-medium"
                >
                  <option value="In-person">In-Person OPD Visit</option>
                  <option value="Online">Online Video Consultation</option>
                </Select>
              </Field>
            </div>
          </div>

          {/* Section 4: Symptoms & Chief Complaints */}
          <div className="space-y-3 pb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                4. Symptoms & Chief Complaints (लक्षण व परामर्श कारण)
              </h2>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-amber-500" /> Click to auto-fill
              </span>
            </div>

            <Input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Enter symptoms, primary illness, or purpose of visit..."
              className="text-sm"
            />

            {/* Quick Symptom Chips */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COMMON_SYMPTOMS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      reason: f.reason ? `${f.reason}, ${sym}` : sym
                    }))
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 hover:bg-teal-50 hover:text-teal-700 dark:bg-slate-800 dark:hover:bg-teal-950/60 dark:hover:text-teal-300 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
                >
                  + {sym}
                </button>
              ))}
            </div>
          </div>

          {/* Live OPD Token Preview Box */}
          <div className="rounded-xl border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/20 p-4 flex items-start gap-3">
            <Ticket className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-bold text-teal-800 dark:text-teal-200">OPD Queue Token Notice: </span>
              Upon confirmation, an official hospital queue token will be auto-generated for{' '}
              <strong className="text-slate-900 dark:text-white">
                {selectedPatient?.full_name || 'the patient'}
              </strong>{' '}
              under{' '}
              <strong className="text-slate-900 dark:text-white">
                {selectedDoctor?.full_name || 'the assigned doctor'}
              </strong>{' '}
              {selectedDepartment ? `(${selectedDepartment.name})` : ''} on{' '}
              <span className="font-mono font-semibold">{form.appointment_date}</span> at{' '}
              <span className="font-mono font-semibold">{form.time_slot}</span>.
            </div>
          </div>

          {/* Submit Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-border">
            <Button 
              type="button" 
              variant="secondary" 
              onClick={() => preselectedPatientId ? navigate(`/admin/patients/${preselectedPatientId}`) : navigate('/admin/appointments')} 
              className="w-full sm:w-auto justify-center cursor-pointer"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={loading || isDoctorUnavailable} 
              className="w-full sm:w-auto justify-center px-6 py-2.5 font-bold shadow-md cursor-pointer flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white"
            >
              <Ticket className="h-4 w-4" />
              {loading ? 'टोकन पर्ची जारी हो रही है...' : 'अपॉइंटमेंट बुक करें व OPD टोकन पर्ची प्रिंट करें'}
            </Button>
          </div>

        </Card>
      </form>
      )}
    </div>
  )
}
