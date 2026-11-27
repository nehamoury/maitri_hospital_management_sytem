import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Select, Input, Field } from '../../components/ui'

interface ProcedureType {
  id: string
  name: string
  category: string
}

interface Therapist {
  id: string
  full_name: string
}

interface Doctor {
  id: string
  full_name: string
}

interface Patient {
  id: string
  full_name: string
  uhid: string
}

interface PlanListItem {
  id: string
  plan_no: string
  patient_id?: string
  patient_name: string
  patient_uh_id: string
  procedure_name: string
  doctor_name: string
  planned_sessions: number
  completed_sessions: number
  start_date: string
  therapist_name?: string
  status: string
  created_at: string
}

interface ConsultationAdvisedPlan {
  encounter_id: string
  patient_id: string
  patient_name: string
  uhid: string
  doctor_id: string
  doctor_name: string
  visit_date: string
  indication: string
  treatment_plan: string
  procedures: string[]
}

const planStatusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'APPROVED' || s === 'IN_PROGRESS' ? 'blue' : 'amber'

const emptyForm = {
  patient_id: '',
  procedure_type_id: '',
  planned_sessions: '7',
  session_duration_minutes: '45',
  frequency: 'DAILY',
  start_date: '',
  start_time: '09:00',
  doctor_id: '',
  assigned_therapist_user_id: '',
  indication: '',
  doctor_instructions: '',
  notes: '',
}

export default function TreatmentPlans() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [plans, setPlans] = useState<PlanListItem[] | null>(null)
  const [advisedPlans, setAdvisedPlans] = useState<ConsultationAdvisedPlan[]>([])
  const [selectedAdvised, setSelectedAdvised] = useState<ConsultationAdvisedPlan | null>(null)
  const [procedureTypes, setProcedureTypes] = useState<ProcedureType[]>([])
  const [therapists, setTherapists] = useState<Therapist[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'list' | 'create'>(() =>
    searchParams.get('tab') === 'create' || Boolean(searchParams.get('patient_id')) ? 'create' : 'list',
  )
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(() => ({
    ...emptyForm,
    patient_id: searchParams.get('patient_id') || '',
    doctor_id: searchParams.get('doctor_id') || '',
    indication: searchParams.get('indication') || '',
    notes: searchParams.get('notes') || '',
    start_date: new Date().toISOString().slice(0, 10),
  }))

  const load = () => {
    api
      .get<{ data: PlanListItem[] }>('/treatment-plans', { params: { status: statusFilter || undefined, search: search || undefined } })
      .then((res) => setPlans(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load treatment plans')))
  }

  useEffect(() => {
    load()
    api.get<{ data: ProcedureType[] }>('/procedure-types').then((res) => setProcedureTypes(res.data.data)).catch(() => { })
    api.get<{ data: Therapist[] }>('/therapists').then((res) => setTherapists(res.data.data)).catch(() => { })
    api.get<{ data: Doctor[] }>('/doctors').then((res) => setDoctors(res.data.data)).catch(() => { })
    api.get<{ data: Patient[] }>('/patients').then((res) => setPatients(res.data.data)).catch(() => { })
    api.get<{ data: { doctor: { id: string } } }>('/doctor-schedules/me')
      .then((res) => {
        const myDocId = res.data?.data?.doctor?.id
        if (myDocId) {
          setForm((prev) => (prev.doctor_id ? prev : { ...prev, doctor_id: myDocId }))
        }
      })
      .catch(() => { })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Discover patients whose Doctor Consultation has a Treatment Plan or Procedures advised,
  // so staff/doctors see them automatically without manual searching.
  useEffect(() => {
    if (!plans) return
    let cancelled = false
    api.get<{ data: any[] }>('/encounters')
      .then(async (res) => {
        if (cancelled) return
        const activePlanPatientIds = new Set(
          plans
            .filter((p) => !['CANCELLED', 'COMPLETED'].includes(p.status))
            .map((p) => p.patient_id)
            .filter(Boolean),
        )
        const activePlanUhids = new Set(
          plans
            .filter((p) => !['CANCELLED', 'COMPLETED'].includes(p.status))
            .map((p) => p.patient_uh_id)
            .filter(Boolean),
        )
        const recentEncs = (res.data?.data || [])
          .filter((e) => e.status !== 'CANCELLED' && !activePlanPatientIds.has(e.patient_id) && !activePlanUhids.has(e.uhid))
          .slice(0, 15)

        const results = await Promise.allSettled(
          recentEncs.map((e) => api.get<{ data: any }>(`/encounters/${e.id}/consultation`)),
        )
        if (cancelled) return
        const advised: ConsultationAdvisedPlan[] = []
        results.forEach((r, idx) => {
          if (r.status !== 'fulfilled' || !r.value.data?.data) return
          const con = r.value.data.data
          const enc = recentEncs[idx]
          const hasPlanText = Boolean(con.treatment_plan && String(con.treatment_plan).trim())
          const procs: string[] = Array.isArray(con.procedures) ? con.procedures.filter(Boolean) : []
          if (!hasPlanText && procs.length === 0) return
          advised.push({
            encounter_id: enc.id,
            patient_id: enc.patient_id,
            patient_name: enc.patient_name,
            uhid: enc.uhid,
            doctor_id: enc.doctor_id,
            doctor_name: enc.doctor_name,
            visit_date: enc.visit_date,
            indication: con.diagnoses?.[0]?.diagnosis || con.chief_complaints || '',
            treatment_plan: con.treatment_plan || '',
            procedures: procs,
          })
        })
        setAdvisedPlans(advised)
      })
      .catch(() => { })
    return () => { cancelled = true }
  }, [plans])

  // Auto-fill Doctor, Indication & Notes from the patient's latest Consultation when patient is selected
  useEffect(() => {
    if (!form.patient_id) return
    let cancelled = false
    api.get<{ data: any[] }>(`/encounters?patient_id=${form.patient_id}`)
      .then(async (res) => {
        if (cancelled) return
        const activeEnc = (res.data?.data || []).find((e) => e.status !== 'CANCELLED')
        if (!activeEnc) return
        let con: any = null
        try {
          const conRes = await api.get<{ data: any }>(`/encounters/${activeEnc.id}/consultation`)
          con = conRes.data?.data
        } catch {
          // no consultation yet
        }
        if (cancelled) return
        const diagText = con?.diagnoses?.[0]?.diagnosis || con?.chief_complaints || ''
        setForm((prev) => ({
          ...prev,
          doctor_id: prev.doctor_id || activeEnc.doctor_id || '',
          indication: prev.indication || diagText,
          doctor_instructions: prev.doctor_instructions || con?.treatment_plan || '',
          notes: prev.notes || con?.treatment_plan || '',
        }))
      })
      .catch(() => { })
    return () => { cancelled = true }
  }, [form.patient_id])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const body = {
        patient_id: form.patient_id,
        procedure_type_id: form.procedure_type_id,
        doctor_id: form.doctor_id || undefined,
        planned_sessions: parseInt(form.planned_sessions, 10),
        session_duration_minutes: parseInt(form.session_duration_minutes, 10) || 45,
        frequency: form.frequency,
        start_date: form.start_date,
        start_time: form.start_time || '09:00',
        assigned_therapist_user_id: form.assigned_therapist_user_id || undefined,
        indication: form.indication,
        doctor_instructions: form.doctor_instructions.trim() || form.notes.trim() || 'Follow standard Ayurvedic therapy protocol',
        notes: form.notes,
      }
      const res = await api.post<{ data: { id: string } }>('/treatment-plans', body)
      setForm({ ...emptyForm })
      setTab('list')
      load()
      // Open the new plan on its own page instead of a modal.
      navigate(`/admin/treatment-plans/${res.data.data.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Failed to create plan'))
    } finally {
      setLoading(false)
    }
  }

  const panchakarma = procedureTypes.filter((p) => p.category === 'PANCHAKARMA')

  const filteredAdvised = advisedPlans.filter((ap) => {
    if (statusFilter && statusFilter !== 'ADVISED') return false
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      ap.patient_name.toLowerCase().includes(q) ||
      ap.uhid.toLowerCase().includes(q) ||
      ap.doctor_name.toLowerCase().includes(q)
    )
  })

  const openCreateFromAdvised = (ap: ConsultationAdvisedPlan) => {
    const matchedProc = procedureTypes.find((pt) =>
      ap.procedures.some(
        (p) => pt.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(pt.name.toLowerCase()),
      ),
    )
    setForm({
      ...emptyForm,
      patient_id: ap.patient_id,
      doctor_id: ap.doctor_id || '',
      procedure_type_id: matchedProc?.id || '',
      indication: ap.indication,
      notes: [ap.treatment_plan, ap.procedures.length ? `Procedures: ${ap.procedures.join(', ')}` : '']
        .filter(Boolean)
        .join(' | '),
      start_date: new Date().toISOString().slice(0, 10),
    })
    setSelectedAdvised(null)
    setTab('create')
  }

  return (
    <div>
      <PageHeader title="Treatment Plans" subtitle="Panchakarma & procedure courses" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Button variant={tab === 'list' ? 'primary' : 'secondary'} onClick={() => setTab('list')}>
          Plans
        </Button>
        <Can permission="treatment.create">
          <Button variant={tab === 'create' ? 'primary' : 'secondary'} onClick={() => setTab('create')}>
            Create Plan
          </Button>
        </Can>
        {statusFilter && (
          <Button variant="ghost" onClick={() => { setStatusFilter(''); load() }}>
            Clear status filter
          </Button>
        )}
      </div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {tab === 'list' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Status">
                <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); load() }}>
                  <option value="">All statuses</option>
                  <option value="ADVISED">Pending Setup (Doctor Advised)</option>
                  <option value="PLANNED">Planned</option>
                  <option value="APPROVED">Approved</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Search">
                  <Input
                    placeholder="Patient name or UHID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') load() }}
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            {!plans ? (
              <Spinner label="Loading plans..." />
            ) : plans.length === 0 && filteredAdvised.length === 0 ? (
              <EmptyState message="No treatment plans found" />
            ) : (
              <Table headers={['Plan No', 'Patient', 'Procedure', 'Doctor', 'Sessions', 'Start', 'Therapist', 'Status', '']}>
                {filteredAdvised.map((ap) => (
                  <tr
                    key={`advised-${ap.encounter_id}`}
                    onClick={() => setSelectedAdvised(ap)}
                    className="cursor-pointer bg-emerald-50/20 hover:bg-emerald-50/60 dark:bg-emerald-950/10 dark:hover:bg-emerald-950/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Badge color="amber">ADVISED</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 dark:text-slate-100">{ap.patient_name}</span>
                      <span className="ml-1 font-mono text-xs text-slate-400 dark:text-slate-500">{ap.uhid}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {ap.procedures.length > 0 ? ap.procedures.join(', ') : 'Consultation Plan'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{ap.doctor_name}</td>
                    <td className="px-4 py-3 text-slate-400">—</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {ap.visit_date ? ap.visit_date.slice(0, 10) : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-400">—</td>
                    <td className="px-4 py-3">
                      <Badge color="amber">PENDING SETUP</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedAdvised(ap)
                        }}
                        className="text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {plans.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                      <Link to={`/admin/treatment-plans/${p.id}`} className="hover:underline">
                        {p.plan_no}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-800 dark:text-slate-100">{p.patient_name}</span>
                      <span className="ml-1 font-mono text-xs text-slate-400 dark:text-slate-500">{p.patient_uh_id}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.procedure_name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.doctor_name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{p.completed_sessions}</span>
                      <span className="text-slate-400 dark:text-slate-500">/{p.planned_sessions}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.start_date}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.therapist_name || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge color={planStatusColor(p.status)}>{p.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/admin/treatment-plans/${p.id}`} className="text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          {selectedAdvised && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
              onClick={() => setSelectedAdvised(null)}
            >
              <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
              <Card className="w-full space-y-4 p-5 shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {selectedAdvised.patient_name}
                      </h3>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {selectedAdvised.uhid}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Advised by {selectedAdvised.doctor_name} • {selectedAdvised.visit_date?.slice(0, 10)}
                    </p>
                  </div>
                  <Badge color="amber">PENDING SETUP</Badge>
                </div>

                <div className="space-y-2.5 text-sm">
                  {selectedAdvised.indication && (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 block">
                        Diagnosis / Indication
                      </span>
                      <p className="text-slate-800 dark:text-slate-200">{selectedAdvised.indication}</p>
                    </div>
                  )}
                  {selectedAdvised.procedures.length > 0 && (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 block">
                        Advised Procedures
                      </span>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {selectedAdvised.procedures.map((proc) => (
                          <Badge key={proc} color="blue">{proc}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {selectedAdvised.treatment_plan && (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 block">
                        Doctor Treatment Plan Notes
                      </span>
                      <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        {selectedAdvised.treatment_plan}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Button variant="secondary" onClick={() => setSelectedAdvised(null)}>
                    Close
                  </Button>
                  <Button onClick={() => openCreateFromAdvised(selectedAdvised)}>
                    + Create Treatment Plan
                  </Button>
                </div>
              </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'create' && (
        <Card className="max-w-3xl">
          <CardHeader title="Create Treatment Plan" subtitle="Doctor orders a procedure course; sessions are auto-scheduled" />
          <form onSubmit={create} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Patient *">
              <Select value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })} required>
                <option value="">Select patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.uhid})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prescribing Doctor (Required if not a doctor)">
              <Select value={form.doctor_id} onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}>
                <option value="">Select doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Procedure *">
              <Select value={form.procedure_type_id} onChange={(e) => setForm({ ...form, procedure_type_id: e.target.value })} required>
                <option value="">Select procedure</option>
                {panchakarma.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Number of Sessions *">
              <Input
                type="number"
                min={1}
                max={60}
                value={form.planned_sessions}
                onChange={(e) => setForm({ ...form, planned_sessions: e.target.value })}
                required
              />
            </Field>
            <Field label="Frequency *">
              <Select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} required>
                <option value="DAILY">Daily</option>
                <option value="ALTERNATE_DAY">Alternate day</option>
                <option value="WEEKLY">Weekly</option>
              </Select>
            </Field>
            <Field label="Start Date *">
              <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
            </Field>
            <Field label="Start Time *">
              <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required />
            </Field>
            <Field label="Session Duration (mins) *">
              <Input
                type="number"
                min={5}
                max={480}
                value={form.session_duration_minutes}
                onChange={(e) => setForm({ ...form, session_duration_minutes: e.target.value })}
                required
              />
            </Field>
            <Field label="Therapist">
              <Select value={form.assigned_therapist_user_id} onChange={(e) => setForm({ ...form, assigned_therapist_user_id: e.target.value })}>
                <option value="">Unassigned</option>
                {therapists.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Indication">
                <Input value={form.indication} onChange={(e) => setForm({ ...form, indication: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Doctor Instructions *">
                <Input
                  value={form.doctor_instructions}
                  onChange={(e) => setForm({ ...form, doctor_instructions: e.target.value })}
                  placeholder="Procedure steps, taila/kwatha details, precautions..."
                  required
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={loading}>
                {loading ? 'Creating...' : 'Create Plan'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
