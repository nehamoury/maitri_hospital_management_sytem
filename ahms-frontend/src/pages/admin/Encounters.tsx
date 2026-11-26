import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, openDocPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Select, Input, Field } from '../../components/ui'
import { Stethoscope, Printer, FileText, User } from 'lucide-react'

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
  status: string
  consultation_fee: number
  payment_status: string
  // Set for rows synthesized from a scheduled appointment (not yet an encounter).
  source?: 'encounter' | 'appointment'
  appointment_id?: string
}

interface AppointmentRow {
  id: string
  patient_id: string
  patient_name: string
  patient_uhid: string
  doctor_id: string
  doctor_name: string
  appointment_date: string
  token_number: number
  status: string
}

interface Patient {
  id: string
  full_name: string
  uhid: string
}

interface Doctor {
  id: string
  full_name: string
  department_id?: string
  department_name?: string
  specialization?: string
  consultation_fee?: number
  is_active?: boolean
}

interface Department {
  id: string
  name: string
}

export default function Encounters() {
  const [encounters, setEncounters] = useState<Encounter[] | null>(null)
  const [appointments, setAppointments] = useState<AppointmentRow[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterDate, setFilterDate] = useState('')
  const [activeTab, setActiveTab] = useState<'OPD' | 'ALL'>('OPD')
  const [currentPage, setCurrentPage] = useState(1)

  const [form, setForm] = useState({
    patient_id: '',
    department_id: '',
    doctor_id: '',
    encounter_type: 'OPD',
    visit_type: 'NEW',
    visit_date: new Date().toISOString().slice(0, 10),
    consultation_fee: '',
    referral_id: '',
  })

  const load = () => {
    Promise.all([
      api.get<{ data: Encounter[] }>('/encounters'),
      // Backend auto-scopes this to the logged-in doctor. Admin/receptionist
      // keep their hospital-wide view.
      api.get<{ data: AppointmentRow[] }>('/appointments').catch(() => ({ data: { data: [] } })),
    ])
      .then(([encRes, apptRes]) => {
        setEncounters(encRes.data.data || [])
        setAppointments(apptRes.data.data || [])
        setError('')
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load encounters')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Patient[] }>('/patients').then((res) => setPatients(res.data.data)).catch(() => {})
    api.get<{ data: Doctor[] }>('/doctors').then((res) => setDoctors(res.data.data)).catch(() => {})
    api.get<{ data: Department[] }>('/departments').then((res) => setDepartments(res.data.data)).catch(() => {})
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, filterDate, activeTab])

  // Doctors filtered by selected department
  const filteredDoctors = useMemo(() => {
    if (!form.department_id) return doctors
    return doctors.filter((doc) => doc.department_id === form.department_id)
  }, [doctors, form.department_id])

  const handleDepartmentChange = (deptId: string) => {
    setForm((prev) => {
      // If currently selected doctor doesn't belong to this department, reset doctor
      const currentDocBelongs = doctors.some((d) => d.id === prev.doctor_id && d.department_id === deptId)
      return {
        ...prev,
        department_id: deptId,
        doctor_id: currentDocBelongs ? prev.doctor_id : '',
      }
    })
  }

  const handleDoctorChange = (doctorId: string) => {
    const doc = doctors.find((d) => d.id === doctorId)
    setForm((prev) => ({
      ...prev,
      doctor_id: doctorId,
      department_id: doc?.department_id || prev.department_id,
      consultation_fee: doc?.consultation_fee !== undefined ? String(doc.consultation_fee) : prev.consultation_fee,
    }))
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const payload = {
        ...form,
        encounter_type: 'OPD', // Always OPD on this page
        consultation_fee: form.consultation_fee ? Number(form.consultation_fee) : 0,
        referral_id: form.referral_id || undefined,
      }
      await api.post('/encounters', payload)
      setShowForm(false)
      setForm({
        patient_id: '',
        department_id: '',
        doctor_id: '',
        encounter_type: 'OPD',
        visit_type: 'NEW',
        visit_date: new Date().toISOString().slice(0, 10),
        consultation_fee: '',
        referral_id: '',
      })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to create OPD encounter'))
    } finally {
      setLoading(false)
    }
  }

  // Scheduled appointments are the doctor's "patients to check". Show them
  // in OPD Visits as pending visits so the doctor can start a consultation
  // with one click instead of filling a long registration form.
  const allVisits = useMemo(() => {
    const real = (encounters || []).map((e) => ({ ...e, source: 'encounter' as const }))
    const existing = new Set(
      real
        .filter((e) => e.encounter_type === 'OPD')
        .map((e) => `${e.patient_id}|${e.visit_date?.slice(0, 10)}`),
    )
    const pending: Encounter[] = appointments
      .filter((a) => a.status !== 'CANCELLED')
      .filter((a) => !existing.has(`${a.patient_id}|${a.appointment_date?.slice(0, 10)}`))
      .map((a) => {
        const doc = doctors.find((d) => d.id === a.doctor_id)
        return {
          id: `appt-${a.id}`,
          appointment_id: a.id,
          patient_id: a.patient_id,
          uhid: a.patient_uhid || '',
          patient_name: a.patient_name,
          department_id: doc?.department_id || '',
          department_name: doc?.department_name || '',
          doctor_id: a.doctor_id,
          doctor_name: a.doctor_name,
          encounter_type: 'OPD',
          visit_type: 'NEW',
          visit_date: a.appointment_date,
          token_number: a.token_number,
          status: 'SCHEDULED',
          consultation_fee: doc?.consultation_fee || 0,
          payment_status: '',
          source: 'appointment' as const,
        }
      })
    return [...real, ...pending].sort((x, y) => {
      const dx = new Date(x.visit_date).getTime()
      const dy = new Date(y.visit_date).getTime()
      return dy - dx || x.token_number - y.token_number
    })
  }, [encounters, appointments, doctors])

  // One-click OPD visit creation from a scheduled appointment. No long form:
  // patient/doctor/department/date come from the appointment itself.
  const startVisit = async (row: Encounter) => {
    const doc = doctors.find((d) => d.id === row.doctor_id)
    if (!doc?.department_id) {
      setError('Doctor department could not be resolved. Refresh and try again.')
      return
    }
    setLoading(true)
    setError('')
    try {
      await api.post('/encounters', {
        patient_id: row.patient_id,
        doctor_id: row.doctor_id,
        department_id: doc.department_id,
        visit_date: row.visit_date?.slice(0, 10),
        encounter_type: 'OPD',
        visit_type: 'NEW',
      })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to start OPD visit'))
    } finally {
      setLoading(false)
    }
  }

  const statusColor = (s: string) =>
    s === 'COMPLETED'
      ? 'green'
      : s === 'IN_CONSULTATION'
        ? 'blue'
        : s === 'WAITING' || s === 'SCHEDULED' || s === 'REGISTERED'
          ? 'amber'
          : 'slate'

  const opdCount = allVisits.filter((e) => e.encounter_type === 'OPD').length
  const totalCount = allVisits.length

  const filteredEncounters = useMemo(() => {
    if (!encounters) return []
    return allVisits.filter((e) => {
      // Tab filter
      if (activeTab === 'OPD' && e.encounter_type !== 'OPD') {
        return false
      }
      const matchesName = searchTerm
        ? e.patient_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.uhid?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.doctor_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          e.department_name?.toLowerCase().includes(searchTerm.toLowerCase())
        : true
      const matchesDate = filterDate
        ? e.visit_date?.slice(0, 10) === filterDate
        : true
      return matchesName && matchesDate
    })
  }, [encounters, allVisits, activeTab, searchTerm, filterDate])

  const ITEMS_PER_PAGE = 10
  const totalPages = Math.ceil(filteredEncounters.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const paginatedEncounters = filteredEncounters.slice(startIndex, startIndex + ITEMS_PER_PAGE)

  return (
    <div>
      <PageHeader
        title="OPD Queue & Visits"
        subtitle="Outpatient consultations, doctor queue, and daily tokens"
        action={
          <Can permission="encounter.create">
            <Button onClick={() => setShowForm((v) => !v)}>
              {showForm ? 'Close Form' : '+ New OPD Visit'}
            </Button>
          </Can>
        }
      />
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {showForm && (
        <Card className="mb-6 border-emerald-200 shadow-sm">
          <CardHeader
            title="Register New OPD Visit"
            subtitle="Allocate next available OPD token for the selected doctor"
          />
          <form onSubmit={create} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Patient *">
              <Select value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })} required>
                <option value="">Select registered patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.uhid})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Department *">
              <Select value={form.department_id} onChange={(e) => handleDepartmentChange(e.target.value)} required>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Doctor *">
              <Select value={form.doctor_id} onChange={(e) => handleDoctorChange(e.target.value)} required>
                <option value="">Select consulting doctor</option>
                {filteredDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} {d.specialization ? `— ${d.specialization}` : ''}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Visit Type">
              <Select value={form.visit_type} onChange={(e) => setForm({ ...form, visit_type: e.target.value })}>
                <option value="NEW">New Consultation</option>
                <option value="FOLLOW_UP">Follow-up Visit</option>
              </Select>
            </Field>

            <Field label="Visit Date">
              <Input type="date" value={form.visit_date} onChange={(e) => setForm({ ...form, visit_date: e.target.value })} />
            </Field>

            <div className="sm:col-span-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                  <Stethoscope className="w-3.5 h-3.5" /> Encounter Type: OPD
                </span>
                <span className="hidden sm:inline">(IPD admissions are managed on the dedicated IPD Admissions page)</span>
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)} className="flex-1 sm:flex-initial justify-center">
                  Cancel
                </Button>
                <Button type="submit" disabled={loading} className="flex-1 sm:flex-initial justify-center">
                  {loading ? 'Generating...' : 'Confirm & Generate'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      )}

      {/* Tabs: OPD Visits (Default) vs All Visits */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab('OPD')}
            className={`flex items-center gap-2 pb-2 px-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'OPD'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 dark:border-emerald-500'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            <span>OPD Visits</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-mono ${
              activeTab === 'OPD' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}>
              {opdCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ALL')}
            className={`flex items-center gap-2 pb-2 px-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === 'ALL'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 dark:border-emerald-500'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <span>All Encounters (Overview)</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-mono ${
              activeTab === 'ALL' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}>
              {totalCount}
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="w-full sm:w-64">
            <Input
              placeholder="Search by patient, UHID, doctor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-40">
            <Input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
          </div>
          {(searchTerm || filterDate) && (
            <Button
              variant="secondary"
              onClick={() => {
                setSearchTerm('')
                setFilterDate('')
              }}
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      <Card>
        {!encounters ? (
          <Spinner label="Loading OPD visits..." />
        ) : filteredEncounters.length === 0 ? (
          <EmptyState
            message={
              activeTab === 'OPD'
                ? 'No OPD visits found for this criteria'
                : 'No encounters found'
            }
          />
        ) : (
          <div>
            <div className="overflow-y-auto max-h-[550px] border border-slate-100 dark:border-slate-800 rounded-t-lg">
              <Table headers={['Date', 'Token', 'Patient', 'Department', 'Doctor', 'Visit Type', 'Status', 'Actions']}>
                {paginatedEncounters.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap text-xs">
                      {new Date(e.visit_date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="inline-flex items-center justify-center min-w-[32px] h-7 px-2.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold text-xs shadow-2xs">
                        #{e.token_number}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center shrink-0 border border-emerald-200/50">
                          {e.patient_name?.trim() ? e.patient_name.trim().charAt(0).toUpperCase() : <User className="w-3.5 h-3.5 opacity-60" />}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <Link
                            to={`/admin/patients/${e.patient_id}`}
                            className="font-medium text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors truncate text-sm"
                          >
                            {e.patient_name?.trim() ? (
                              e.patient_name
                            ) : (
                              <span className="italic text-amber-600 dark:text-amber-400 font-normal">
                                {e.uhid ? `Patient (${e.uhid})` : 'Unnamed Patient'}
                              </span>
                            )}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {e.uhid ? (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200/60">
                                UHID: {e.uhid}
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] text-slate-400">
                                ID: {e.patient_id ? e.patient_id.slice(0, 8) : '—'}
                              </span>
                            )}
                            {e.source === 'appointment' && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                Appt
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs">{e.department_name}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200 text-xs font-medium">
                      {e.doctor_name?.trim() ? (
                        e.doctor_name
                      ) : (
                        <span className="text-slate-400 italic">Not Assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                          e.visit_type === 'NEW'
                            ? 'bg-blue-50 text-blue-700 border border-blue-100'
                            : 'bg-amber-50 text-amber-700 border border-amber-100'
                        }`}
                      >
                        {e.visit_type === 'NEW' ? 'New' : 'Follow-up'}
                      </span>
                      {activeTab === 'ALL' && (
                        <span
                          className={`ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            e.encounter_type === 'OPD'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-purple-50 text-purple-700'
                          }`}
                        >
                          {e.encounter_type}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={statusColor(e.status)}>{e.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5 text-xs">
                        {e.source === 'appointment' ? (
                          <Can permission="encounter.create">
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => void startVisit(e)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 font-semibold transition-all shadow-2xs cursor-pointer"
                              title="Create OPD visit and token from this appointment"
                            >
                              <Stethoscope className="w-3.5 h-3.5" />
                              {loading ? 'Starting...' : 'Start Visit'}
                            </button>
                          </Can>
                        ) : (
                        <>
                        {/* Consultation is a clinical action: only roles with
                            consultation.view (doctors / admins) get the entry
                            point. The route is permission-gated too, so a
                            receptionist never lands on a 403 page. */}
                        <Can permission="consultation.view">
                          <Link
                            to={`/admin/encounters/${e.id}/consultation`}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-medium transition-all border border-teal-200/50 shadow-2xs group"
                            title="Doctor Consultation"
                          >
                            <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform" />
                            <span className="hidden xl:inline">Consultation</span>
                          </Link>
                        </Can>
                        <Link
                          to={`/admin/encounters/${e.id}/prescriptions`}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 font-medium transition-all border border-indigo-200/50 shadow-2xs group"
                          title="Prescription (Rx) — view details"
                        >
                          <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform" />
                          <span className="hidden xl:inline">Rx</span>
                        </Link>
                        <Can permission="encounter.view">
                          <button
                            type="button"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all border border-slate-200/60 dark:border-slate-700 shadow-2xs cursor-pointer group"
                            onClick={() => openDocPrint(`/encounters/${e.id}/opd-slip`).catch(() => {})}
                            title="Print OPD Intimation Slip"
                            aria-label="Print OPD Intimation Slip"
                          >
                            <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 group-hover:scale-110 transition-transform" />
                          </button>
                        </Can>
                        </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 px-4 py-3 rounded-b-lg sm:px-6">
                <div className="flex flex-1 justify-between sm:hidden">
                  <Button
                    variant="secondary"
                    onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </Button>
                </div>
                <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
                      <span className="font-medium">
                        {Math.min(startIndex + ITEMS_PER_PAGE, filteredEncounters.length)}
                      </span>{' '}
                      of <span className="font-medium">{filteredEncounters.length}</span> results
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-slate-700 dark:text-slate-300">
                      Page <span className="font-semibold text-slate-900 dark:text-slate-100">{currentPage}</span> of{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{totalPages}</span>
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                        disabled={currentPage === 1}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                        disabled={currentPage === totalPages}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
