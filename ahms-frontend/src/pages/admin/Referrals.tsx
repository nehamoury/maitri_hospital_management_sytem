import { useEffect, useState, useMemo } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { api, errorMessage, openDocPrint } from '../../lib/api'
import { Can, useCan } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Select, Input, Field } from '../../components/ui'
import { Printer, ArrowLeft, ArrowRight, Clock, CheckCircle2, AlertCircle, ArrowLeftRight } from 'lucide-react'

interface ReferralItem {
  id: string
  referral_no: string
  patient_id: string
  uhid: string
  patient_name: string
  from_department: string
  to_department: string
  reason: string
  priority: string
  diagnosis: string
  status: string
  referred_at: string
}

interface Patient {
  id: string
  full_name: string
  uhid: string
}

interface Encounter {
  id: string
  patient_id: string
  patient_name: string
  department_name: string
  doctor_name: string
  visit_date: string
}

interface Department {
  id: string
  name: string
}

interface Doctor {
  id: string
  full_name: string
  department_id?: string
}

const priorityColor = (p: string) =>
  p === 'EMERGENCY' ? 'red' : p === 'URGENT' ? 'amber' : 'blue'

const statusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'REJECTED' || s === 'CANCELLED' ? 'red' : s === 'ACCEPTED' || s === 'CONSULTATION_STARTED' ? 'blue' : 'amber'

export default function Referrals() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { can } = useCan()
  const canViewConsult = can('consultation.view')
  const [incoming, setIncoming] = useState<ReferralItem[] | null>(null)
  const [patients, setPatients] = useState<Patient[]>([])
  const [encounters, setEncounters] = useState<Encounter[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [selectedDeptId, setSelectedDeptId] = useState('')
  const [error, setError] = useState('')
  
  const initialTab = searchParams.get('tab') === 'create' ? 'create' : 'incoming'
  const [tab, setTab] = useState<'incoming' | 'create'>(initialTab)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    patient_id: searchParams.get('patient_id') || '',
    source_encounter_id: searchParams.get('encounter_id') || '',
    to_department_id: '',
    preferred_doctor_id: '',
    reason: '',
    clinical_notes: '',
    priority: 'ROUTINE',
    recommended_treatment: '',
    diagnosis: '',
  })

  const loadIncoming = async (deptId?: string, deptList: Department[] = departments) => {
    try {
      if (deptId) {
        const res = await api.get<{ data: ReferralItem[] }>(`/referrals/incoming?department_id=${deptId}`)
        setIncoming(res.data.data || [])
        return
      }
      if (deptList.length > 0) {
        const results = await Promise.allSettled(
          deptList.map((d) => api.get<{ data: ReferralItem[] }>(`/referrals/incoming?department_id=${d.id}`))
        )
        const merged = new Map<string, ReferralItem>()
        for (const r of results) {
          if (r.status === 'fulfilled') {
            for (const item of r.value.data?.data || []) {
              merged.set(item.id, item)
            }
          }
        }
        const sorted = Array.from(merged.values()).sort(
          (a, b) => new Date(b.referred_at || 0).getTime() - new Date(a.referred_at || 0).getTime()
        )
        setIncoming(sorted)
        return
      }
      const res = await api.get<{ data: ReferralItem[] }>('/referrals/incoming')
      setIncoming(res.data.data || [])
    } catch (err) {
      setError(errorMessage(err, 'Failed to load incoming referrals'))
    }
  }

  useEffect(() => {
    void loadIncoming(selectedDeptId, departments)
  }, [selectedDeptId, departments])

  useEffect(() => {
    api.get<{ data: Patient[] }>('/patients').then((res) => setPatients(res.data.data)).catch(() => {})
    api.get<{ data: Encounter[] }>('/encounters').then((res) => setEncounters(res.data.data)).catch(() => {})
    api.get<{ data: Department[] }>('/departments').then((res) => setDepartments(res.data.data)).catch(() => {})
    api.get<{ data: Doctor[] }>('/doctors').then((res) => setDoctors(res.data.data || [])).catch(() => {})
  }, [])

  const destinationDoctors = useMemo(() => {
    if (!form.to_department_id) return []
    return doctors.filter((d) => d.department_id === form.to_department_id)
  }, [doctors, form.to_department_id])

  const patientEncounters = useMemo(() => {
    return encounters.filter((e) => e.patient_id === form.patient_id)
  }, [encounters, form.patient_id])

  // Handle patient selection and auto-select encounter if available
  const handlePatientSelect = (pid: string) => {
    const matchedEncounters = encounters.filter((e) => e.patient_id === pid)
    setForm((prev) => ({
      ...prev,
      patient_id: pid,
      source_encounter_id: matchedEncounters.length > 0 ? matchedEncounters[0].id : '',
    }))
  }

  // Summary Metrics calculations
  const totalCount = incoming ? incoming.length : 0
  const pendingCount = incoming ? incoming.filter((r) => r.status === 'CREATED' || r.status === 'RECEIVED').length : 0
  const inProgressCount = incoming ? incoming.filter((r) => r.status === 'ACCEPTED' || r.status === 'CONSULTATION_STARTED').length : 0
  const completedCount = incoming ? incoming.filter((r) => r.status === 'COMPLETED').length : 0

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await api.post<{ data: { id: string } }>('/referrals', form)
      setForm({ ...form, patient_id: '', source_encounter_id: '', to_department_id: '', preferred_doctor_id: '', reason: '', clinical_notes: '', recommended_treatment: '', diagnosis: '' })
      setTab('incoming')
      loadIncoming(selectedDeptId)
      navigate(`/admin/referrals/${res.data.data.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create referral'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="Referrals"
        subtitle="Inter-department medical referrals & specialist transfers"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const encId = searchParams.get('encounter_id')
                if (encId && canViewConsult) {
                  navigate(`/admin/encounters/${encId}/consultation`)
                } else {
                  navigate(-1)
                }
              }}
              className="!gap-1.5 text-xs sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {searchParams.get('encounter_id') && canViewConsult ? 'Back to Consultation' : 'Back'}
            </Button>
            <Button variant={tab === 'incoming' ? 'primary' : 'secondary'} onClick={() => setTab('incoming')} className="!gap-1.5 text-xs sm:text-sm">
              Incoming Referrals
            </Button>
            <Can permission="referral.create">
              <Button variant={tab === 'create' ? 'primary' : 'secondary'} onClick={() => setTab('create')} className="!gap-1.5 text-xs sm:text-sm">
                + Create Referral
              </Button>
            </Can>
          </div>
        }
      />

      {/* ─── 4 Top KPI Summary Cards (Compact & Form-Width Aligned) ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total</span>
            <div className="h-6 w-6 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center">
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-lg font-bold text-slate-800 dark:text-slate-100 font-mono">{totalCount}</span>
            <span className="text-[10px] text-slate-400">Transfers</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Pending</span>
            <div className="h-6 w-6 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
              <Clock className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-lg font-bold text-amber-600 font-mono">{pendingCount}</span>
            <span className="text-[10px] text-slate-400">Awaiting</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">In Progress</span>
            <div className="h-6 w-6 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
              <AlertCircle className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-lg font-bold text-blue-600 font-mono">{inProgressCount}</span>
            <span className="text-[10px] text-slate-400">In consult</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Completed</span>
            <div className="h-6 w-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-lg font-bold text-emerald-600 font-mono">{completedCount}</span>
            <span className="text-[10px] text-slate-400">Done</span>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {tab === 'incoming' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex w-full sm:w-auto sm:min-w-[280px] items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Department:</span>
              <Select value={selectedDeptId} onChange={(e) => setSelectedDeptId(e.target.value)}>
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <Link to="/admin/reports/referrals" className="text-xs font-semibold text-teal-700 hover:underline flex items-center gap-1">
              View Comprehensive Referrals Analytics Report <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <Card>
            {!incoming ? (
              <Spinner label="Loading referrals..." />
            ) : incoming.length === 0 ? (
              <EmptyState message="No incoming referrals found for this department." />
            ) : (
              <Table headers={['Ref No', 'Patient', 'From', 'To', 'Reason', 'Priority', 'Status', 'Actions']}>
                {incoming.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">{r.referral_no}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">{r.patient_name}</span>
                      <span className="font-mono text-[11px] text-slate-400">{r.uhid}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">{r.from_department}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs font-medium">{r.to_department}</td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-slate-600 text-xs" title={r.reason}>{r.reason}</td>
                    <td className="px-4 py-3">
                      <Badge color={priorityColor(r.priority)}>{r.priority}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={statusColor(r.status)}>{r.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDocPrint(`/referrals/${r.id}/print`).catch(() => {})}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-medium transition-all shadow-2xs cursor-pointer"
                          title="Print Referral Slip / Letter"
                        >
                          <Printer className="w-3.5 h-3.5 text-slate-500" />
                          <span className="hidden sm:inline">Slip</span>
                        </button>
                        <Link
                          to={`/admin/referrals/${r.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 text-xs font-semibold transition-all border border-teal-200/50"
                        >
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>
      )}

      {tab === 'create' && (
        <Card className="w-full">
          <CardHeader title="Create Department Referral" subtitle="Transfer patient care or request specialist opinion in another department." />
          <form onSubmit={create} className="grid grid-cols-1 gap-4 p-4 sm:p-6 md:grid-cols-2 lg:grid-cols-3">
            <Field label="Patient *">
              <Select value={form.patient_id} onChange={(e) => handlePatientSelect(e.target.value)} required>
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.uhid})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="To Department *">
              <Select value={form.to_department_id} onChange={(e) => setForm({ ...form, to_department_id: e.target.value, preferred_doctor_id: '' })} required>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Preferred Doctor *" hint="Only this doctor (not the whole department) gains access to the referred patient">
              <Select
                value={form.preferred_doctor_id}
                onChange={(e) => setForm({ ...form, preferred_doctor_id: e.target.value })}
                required
                disabled={!form.to_department_id}
              >
                <option value="">{form.to_department_id ? 'Select doctor' : 'Select a department first'}</option>
                {destinationDoctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.full_name}</option>
                ))}
              </Select>
            </Field>

            <Field label="Source Encounter *">
              <Select
                value={form.source_encounter_id}
                onChange={(e) => setForm({ ...form, source_encounter_id: e.target.value })}
                required
              >
                <option value="">Select encounter</option>
                {patientEncounters.map((en) => (
                  <option key={en.id} value={en.id}>
                    {new Date(en.visit_date).toLocaleDateString()} — {en.department_name} ({en.doctor_name})
                  </option>
                ))}
                {form.patient_id && patientEncounters.length === 0 && (
                  <option value="" disabled>
                    ⚠️ No prior OPD visits found for this patient
                  </option>
                )}
              </Select>
              {form.patient_id && patientEncounters.length === 0 && (
                <p className="mt-1 text-xs text-amber-600">
                  Patient needs an active OPD visit before referral.
                </p>
              )}
            </Field>

            <Field label="Priority">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="EMERGENCY">Emergency</option>
              </Select>
            </Field>

            <div className="md:col-span-2 lg:col-span-3">
              <Field label="Reason for Referral *">
                <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. For specialised Panchakarma Virechana evaluation" required />
              </Field>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <Field label="Clinical Notes / Findings">
                <Input value={form.clinical_notes} onChange={(e) => setForm({ ...form, clinical_notes: e.target.value })} placeholder="Key observations, pulse diagnosis, dosha involvement" />
              </Field>
            </div>

            <Field label="Diagnosis">
              <Input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="e.g. Amavata / Rheumatoid condition" />
            </Field>

            <div className="lg:col-span-2">
              <Field label="Recommended Treatment">
                <Input value={form.recommended_treatment} onChange={(e) => setForm({ ...form, recommended_treatment: e.target.value })} placeholder="e.g. Basti therapy / Shirodhara" />
              </Field>
            </div>

            <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="secondary" onClick={() => setTab('incoming')}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Creating & Generating Slip...' : 'Create & Open Referral Slip'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
