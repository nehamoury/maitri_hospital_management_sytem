import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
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

const planStatusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'APPROVED' || s === 'IN_PROGRESS' ? 'blue' : 'amber'

const emptyForm = {
  patient_id: '',
  procedure_type_id: '',
  planned_sessions: '7',
  frequency: 'DAILY',
  start_date: '',
  doctor_id: '',
  assigned_therapist_user_id: '',
  indication: '',
  notes: '',
}

export default function TreatmentPlans() {
  const navigate = useNavigate()
  const [plans, setPlans] = useState<PlanListItem[] | null>(null)
  const [procedureTypes, setProcedureTypes] = useState<ProcedureType[]>([])
  const [therapists, setTherapists] = useState<Therapist[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [patients, setPatients] = useState<Patient[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'list' | 'create'>('list')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ ...emptyForm })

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
        frequency: form.frequency,
        start_date: form.start_date,
        assigned_therapist_user_id: form.assigned_therapist_user_id || undefined,
        indication: form.indication,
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
            ) : plans.length === 0 ? (
              <EmptyState message="No treatment plans found" />
            ) : (
              <Table headers={['Plan No', 'Patient', 'Procedure', 'Doctor', 'Sessions', 'Start', 'Therapist', 'Status', '']}>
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
