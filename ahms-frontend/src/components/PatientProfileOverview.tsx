import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BedDouble,
  Briefcase,
  Calendar,
  CalendarPlus,
  Edit2,
  Eye,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  Pill,
  Printer,
  Receipt,
  Stethoscope,
  UserCheck,
} from 'lucide-react'
import { api } from '../lib/api'
import { Can } from '../lib/can'
import { usePatientAccess } from '../lib/patientAccess'
import { printPatientSlip } from '../lib/patientPrint'
import type { Patient } from '../pages/admin/Patients'

interface DoctorRef {
  id: string
  full_name: string
  department_name?: string
}

interface PrescriptionSummary {
  id: string
  doctor_name?: string
  status?: string
  notes?: string
  created_at?: string
  items?: Array<{
    id?: string
    medicine?: string
    dose?: string
    frequency?: string
    duration?: string
  }>
}

interface BillSummary {
  id: string
  bill_no?: string
  net_amount?: number
  paid_amount?: number
  due_amount?: number
  payment_status?: string
  created_at?: string
}

interface PatientProfileOverviewProps {
  patient: Patient
  encounters: any[]
  appointments: any[]
  admissions: any[]
  doctors: DoctorRef[]
  statusBadge: { label: string; className: string }
  onBack: () => void
  onEdit: (p: Patient) => void
}

const normalizeId = (val: unknown) => String(val || '').toLowerCase().trim()

function getInitials(name: string) {
  if (!name) return 'PT'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function formatDate(dateStr?: string) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function computeBmi(p: Patient) {
  if (p.bmi && p.bmi > 0) return p.bmi.toFixed(1)
  if (p.height_cm && p.height_cm > 0 && p.weight_kg && p.weight_kg > 0) {
    const hm = p.height_cm / 100
    return (p.weight_kg / (hm * hm)).toFixed(1)
  }
  return '—'
}

function statusPillClass(status?: string) {
  const s = String(status || '').toUpperCase()
  if (['COMPLETED', 'DISPENSED', 'PAID', 'ADMITTED', 'CHECKED_IN'].includes(s)) {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/50'
  }
  if (['SCHEDULED', 'WAITING', 'REGISTERED', 'PENDING', 'PARTIAL'].includes(s)) {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/70 dark:border-amber-800/50'
  }
  if (['IN_CONSULTATION', 'VERIFIED'].includes(s)) {
    return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/70 dark:border-blue-800/50'
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
}

export function PatientProfileOverview({
  patient,
  encounters,
  appointments,
  admissions,
  doctors,
  statusBadge,
  onBack,
  onEdit,
}: PatientProfileOverviewProps) {
  const access = usePatientAccess()
  const { canSeePrescriptions, canSeeBilling, isPharmacist } = access

  const [fullPatient, setFullPatient] = useState<Patient>(patient)
  const [prescriptions, setPrescriptions] = useState<PrescriptionSummary[]>([])
  const [bills, setBills] = useState<BillSummary[]>([])
  const [loadingExtra, setLoadingExtra] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)

  useEffect(() => {
    setFullPatient(patient)
    setPhotoFailed(false)
    let cancelled = false

    const loadExtra = async () => {
      setLoadingExtra(true)
      try {
        const [patRes, rxRes, billRes] = await Promise.all([
          api.get<{ data: Patient }>(`/patients/${patient.id}`).catch(() => null),
          canSeePrescriptions
            ? api.get<{ data: PrescriptionSummary[] }>(`/prescriptions?patient_id=${patient.id}`).catch(() => null)
            : Promise.resolve(null),
          canSeeBilling
            ? api
                .get<{ data: BillSummary[] }>(`/bills?patient_id=${patient.id}${isPharmacist ? '&type=PHARMACY' : ''}`)
                .catch(() => null)
            : Promise.resolve(null),
        ])
        if (cancelled) return
        if (patRes?.data?.data) setFullPatient(patRes.data.data)
        setPrescriptions(rxRes?.data?.data || [])
        setBills(billRes?.data?.data || [])
      } finally {
        if (!cancelled) setLoadingExtra(false)
      }
    }

    void loadExtra()
    return () => {
      cancelled = true
    }
  }, [patient, canSeePrescriptions, canSeeBilling, isPharmacist])

  const p = fullPatient
  const patId = normalizeId(p.id)
  const patUhid = normalizeId(p.uhid)

  const patientEncounters = useMemo(
    () =>
      encounters
        .filter((e) => {
          const ePatId = normalizeId(e.patient_id)
          const ePatUhid = normalizeId(e.patient_uhid)
          return (ePatId === patId || (patUhid && ePatUhid === patUhid)) && String(e.status || '').toUpperCase() !== 'CANCELLED'
        })
        .sort((a, b) => new Date(b?.created_at || b?.visit_date || 0).getTime() - new Date(a?.created_at || a?.visit_date || 0).getTime()),
    [encounters, patId, patUhid],
  )

  const patientAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          const aPatId = normalizeId(a.patient_id)
          const aPatUhid = normalizeId(a.patient_uhid)
          return aPatId === patId || (patUhid && aPatUhid === patUhid)
        })
        .sort((a, b) => new Date(b?.appointment_date || b?.created_at || 0).getTime() - new Date(a?.appointment_date || a?.created_at || 0).getTime()),
    [appointments, patId, patUhid],
  )

  const patientAdmissions = useMemo(
    () =>
      admissions
        .filter((a) => normalizeId(a.patient_id) === patId)
        .sort((a, b) => new Date(b?.admission_date || b?.created_at || 0).getTime() - new Date(a?.admission_date || a?.created_at || 0).getTime()),
    [admissions, patId],
  )

  const activeAdmission = patientAdmissions.find((a) => String(a.status || '').toUpperCase() === 'ADMITTED')
  const nextScheduledAppt = patientAppointments.find((a) => String(a.status || '').toUpperCase() === 'SCHEDULED')

  const doctorNameFor = (docId?: string, fallbackName?: string) => {
    const match = doctors.find((d) => normalizeId(d.id) === normalizeId(docId))
    return match?.full_name || fallbackName || 'Assigned Physician'
  }

  const primaryCareDoctor =
    patientEncounters[0]
      ? doctorNameFor(patientEncounters[0].doctor_id, patientEncounters[0].doctor_name)
      : nextScheduledAppt
        ? doctorNameFor(nextScheduledAppt.doctor_id, nextScheduledAppt.doctor_name)
        : p.referred_by || 'Not assigned yet'

  const billTotals = useMemo(() => {
    return bills.reduce(
      (acc, b) => {
        acc.net += Number(b.net_amount || 0)
        acc.due += Number(b.due_amount || 0)
        return acc
      },
      { net: 0, due: 0 },
    )
  }, [bills])

  const photoSrc =
    p.photo_url && !photoFailed
      ? p.photo_url.startsWith('/uploads/patients/')
        ? `/api/v1/patients/${p.id}/photo`
        : p.photo_url
      : null

  const fullAddress = [p.address, p.district, p.city, p.state, p.pincode].filter(Boolean).join(', ')

  const vitals = [
    { label: 'Height', value: p.height_cm ? `${p.height_cm} cm` : '—' },
    { label: 'Weight', value: p.weight_kg ? `${p.weight_kg} kg` : '—' },
    { label: 'BMI', value: computeBmi(p) },
    { label: 'Blood Pressure', value: p.blood_pressure || '—' },
    { label: 'Pulse Rate', value: p.pulse || '—' },
    { label: 'Blood Sugar', value: p.sugar || '—' },
  ]

  return (
    <div className="space-y-5">
      {/* ─── Hero Profile Header ─────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={p.full_name}
                onError={() => setPhotoFailed(true)}
                className="h-16 w-16 sm:h-18 sm:w-18 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm shrink-0"
              />
            ) : (
              <div className="flex h-16 w-16 sm:h-18 sm:w-18 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25388c] to-teal-500 text-white text-xl font-bold shadow-md">
                {getInitials(p.full_name)}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white truncate">{p.full_name}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50">
                  {p.is_active ? 'ACTIVE' : 'INACTIVE'}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge.className}`}>
                  {statusBadge.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                <span className="font-semibold text-slate-700 dark:text-slate-200">UHID {p.uhid}</span>
                <span>•</span>
                <span>{p.gender}</span>
                <span>•</span>
                <span>Age {p.age || 'N/A'}</span>
                <span>•</span>
                <span>Blood: {p.blood_group || 'N/A'}</span>
                {p.created_at && (
                  <>
                    <span>•</span>
                    <span className="font-sans">Registered {formatDate(p.created_at)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 xl:shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to List
            </button>
            <Can permission="patient.update">
              <button
                type="button"
                onClick={() => onEdit(p)}
                className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit Profile
              </button>
            </Can>
            <Can permission="appointment.create">
              <Link
                to={`/admin/appointments/new?patient_id=${p.id}`}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> Book Appointment
              </Link>
            </Can>
            <button
              type="button"
              onClick={() => printPatientSlip(p)}
              className="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print Slip
            </button>
            <Link
              to={`/admin/patients/${p.id}`}
              className="px-3.5 py-1.5 rounded-xl bg-[#25388c] text-white hover:bg-[#1d2d70] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
            >
              <Eye className="h-3.5 w-3.5" /> Full Chart
            </Link>
          </div>
        </div>

        {/* ─── Summary KPI Row ───────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>OPD Visits</span>
              <Stethoscope className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{patientEncounters.length}</div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {patientEncounters[0] ? `Last: ${formatDate(patientEncounters[0].visit_date || patientEncounters[0].created_at)}` : 'No consultations yet'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Appointments</span>
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{patientAppointments.length}</div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {nextScheduledAppt ? `Next: ${formatDate(nextScheduledAppt.appointment_date)}` : 'No upcoming slot'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>IPD Status</span>
              <BedDouble className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
              {activeAdmission ? 'Admitted' : patientAdmissions.length}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {activeAdmission ? activeAdmission.ward_name || 'Active IPD Ward' : `${patientAdmissions.length} past admission(s)`}
            </p>
          </div>

          {canSeePrescriptions ? (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Prescriptions</span>
                <Pill className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
                {loadingExtra && prescriptions.length === 0 ? '...' : prescriptions.length}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {prescriptions[0] ? `Latest: ${prescriptions[0].status || 'Active'}` : 'No Rx recorded'}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Primary Vaidya</span>
                <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white truncate">{primaryCareDoctor}</div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {p.registration_type === 'REFERRAL' ? 'Referral Care' : 'Walk-in Registration'}
              </p>
            </div>
          )}
        </div>

        {/* ─── Baseline Vitals Strip ─────────────────────────────────────────── */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
              <HeartPulse className="h-3.5 w-3.5 text-rose-500" /> Baseline Vitals &amp; Measurements
            </span>
            <Link to={`/admin/patients/${p.id}`} className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline">
              Update in Full Chart →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {vitals.map((v) => (
              <div
                key={v.label}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 px-3 py-2.5"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{v.label}</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">{v.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ─── 2-Column Rich Details & Clinical Feed ───────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Demographics, Contacts, Clinical Alerts */}
        <div className="lg:col-span-5 space-y-5">
          {/* Contact & Demographics */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Contact &amp; Demographics</h3>
            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="font-medium text-slate-900 dark:text-white">{p.mobile}</span>
                {p.alternate_mobile && <span className="text-slate-400">(Alt: {p.alternate_mobile})</span>}
              </div>
              {p.email && (
                <div className="flex items-center gap-2.5">
                  <Mail className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">{p.email}</span>
                </div>
              )}
              <div className="flex items-start gap-2.5">
                <MapPin className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                <span>{fullAddress || 'Address not listed'}</span>
              </div>
              {(p.dob || p.occupation || p.marital_status) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  {p.dob && <span>DOB: {formatDate(p.dob)}</span>}
                  {p.marital_status && <span>Status: {p.marital_status}</span>}
                  {p.occupation && (
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3 w-3" /> {p.occupation}
                    </span>
                  )}
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Type: <strong className="text-slate-700 dark:text-slate-200">{p.registration_type || 'WALK_IN'}</strong></span>
                {p.referred_by && <span>Referred by: <strong className="text-slate-700 dark:text-slate-200">{p.referred_by}</strong></span>}
              </div>
            </div>
          </section>

          {/* Emergency Contact */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Emergency Contact</h3>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {p.emergency_contact_name || 'None listed'}
                </span>
                {p.emergency_contact_relation && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    {p.emergency_contact_relation}
                  </span>
                )}
              </div>
              <div className="text-slate-600 dark:text-slate-300">{p.emergency_contact || 'No emergency phone'}</div>
              {p.emergency_contact_address && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.emergency_contact_address}</div>
              )}
            </div>
          </section>

          {/* Clinical Alerts & Medications */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> Clinical Alerts &amp; History
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/60 dark:border-rose-900/40 px-3.5 py-2.5">
                <span className="font-semibold text-rose-700 dark:text-rose-400">Allergies: </span>
                <span className="text-slate-800 dark:text-slate-200">{p.allergies || 'None declared'}</span>
              </div>
              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 px-3.5 py-2.5">
                <span className="font-semibold text-amber-700 dark:text-amber-400">Chronic Illness: </span>
                <span className="text-slate-800 dark:text-slate-200">{p.chronic_diseases || 'None'}</span>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-1">
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Current Medication: </span>
                  <span className="text-slate-600 dark:text-slate-400">{p.current_medication || 'None recorded'}</span>
                </div>
                {p.remarks && (
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Remarks: </span>
                    <span className="text-slate-600 dark:text-slate-400">{p.remarks}</span>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Recent Visits, Appointments, Prescriptions, Admissions, Bills */}
        <div className="lg:col-span-7 space-y-5">
          {/* Recent OPD Visits */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-teal-600" /> Recent Consultations ({patientEncounters.length})
              </h3>
              <Link to={`/admin/patients/${p.id}`} className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                Full Timeline →
              </Link>
            </div>
            {patientEncounters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                No OPD consultations recorded yet for this patient.
              </div>
            ) : (
              <div className="space-y-2.5">
                {patientEncounters.slice(0, 4).map((enc) => (
                  <div
                    key={enc.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {enc.token_number ? `Token #${enc.token_number}` : enc.encounter_type || 'OPD Visit'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(enc.status)}`}>
                          {enc.status || 'RECORDED'}
                        </span>
                        <span className="text-slate-400">{formatDate(enc.visit_date || enc.created_at)}</span>
                      </div>
                      <p className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {enc.chief_complaint || enc.notes || 'Ayurvedic OPD Consultation'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {doctorNameFor(enc.doctor_id, enc.doctor_name)}
                        {enc.department_name ? ` • ${enc.department_name}` : ''}
                      </p>
                    </div>
                    <Can permission="consultation.view">
                      <Link
                        to={`/admin/encounters/${enc.id}/consultation`}
                        className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                      >
                        Open Consult
                      </Link>
                    </Can>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Appointments */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-indigo-600" /> Appointments ({patientAppointments.length})
              </h3>
              <Can permission="appointment.create">
                <Link
                  to={`/admin/appointments/new?patient_id=${p.id}`}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  + New Appointment
                </Link>
              </Can>
            </div>
            {patientAppointments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                No appointments booked yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {patientAppointments.slice(0, 3).map((appt) => (
                  <div
                    key={appt.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatDate(appt.appointment_date || appt.created_at)}
                        </span>
                        {appt.time_slot && <span className="text-slate-500">{appt.time_slot}</span>}
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(appt.status)}`}>
                          {appt.status || 'SCHEDULED'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 truncate">
                        {doctorNameFor(appt.doctor_id, appt.doctor_name)}
                        {appt.reason ? ` — ${appt.reason}` : ''}
                      </p>
                    </div>
                    {appt.token_number ? (
                      <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">Token #{appt.token_number}</span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Prescriptions (Permission-gated) */}
          {canSeePrescriptions && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Pill className="h-3.5 w-3.5 text-amber-600" /> Recent Prescriptions ({prescriptions.length})
                </h3>
                <Link to={`/admin/patients/${p.id}`} className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                  View All Rx →
                </Link>
              </div>
              {loadingExtra && prescriptions.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 text-center text-xs text-slate-400">
                  Loading prescriptions...
                </div>
              ) : prescriptions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                  No prescriptions recorded yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {prescriptions.slice(0, 3).map((rx) => {
                    const medNames = (rx.items || []).map((i) => i.medicine).filter(Boolean)
                    return (
                      <div
                        key={rx.id}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {rx.doctor_name || 'Prescribing Vaidya'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-400">{formatDate(rx.created_at)}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(rx.status)}`}>
                              {rx.status || 'ISSUED'}
                            </span>
                          </div>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          {medNames.length > 0
                            ? `${medNames.slice(0, 3).join(', ')}${medNames.length > 3 ? ` +${medNames.length - 3} more` : ''}`
                            : rx.notes || 'Ayurvedic formulation prescription'}
                        </p>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* Active/Recent Admissions + Billing Strip */}
          {(patientAdmissions.length > 0 || (canSeeBilling && bills.length > 0)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {patientAdmissions.length > 0 && (
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <BedDouble className="h-3.5 w-3.5 text-purple-600" /> IPD Admissions ({patientAdmissions.length})
                  </h3>
                  {patientAdmissions.slice(0, 2).map((adm) => (
                    <Link
                      key={adm.id}
                      to={`/admin/admissions/${adm.id}`}
                      className="block rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 text-xs hover:border-teal-500/50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          #{adm.admission_number || String(adm.id).slice(0, 6)}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusPillClass(adm.status)}`}>
                          {adm.status || 'ADMITTED'}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-500 dark:text-slate-400 truncate">
                        {adm.ward_name || 'IPD Ward'} {adm.bed_number ? `• Bed ${adm.bed_number}` : ''}
                      </p>
                    </Link>
                  ))}
                </section>
              )}

              {canSeeBilling && bills.length > 0 && (
                <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5 text-emerald-600" /> Billing Summary ({bills.length})
                    </h3>
                    <Link to={`/admin/patients/${p.id}`} className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline">
                      Bills →
                    </Link>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Total Billed</span>
                      <span className="font-semibold text-slate-900 dark:text-white">Rs. {billTotals.net.toFixed(0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Pending Due</span>
                      <span className={`font-semibold ${billTotals.due > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {billTotals.due > 0 ? `Rs. ${billTotals.due.toFixed(0)}` : 'Settled'}
                      </span>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
