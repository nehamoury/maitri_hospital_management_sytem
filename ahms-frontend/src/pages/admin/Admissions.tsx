import { useEffect, useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, Spinner, PageHeader, Button, Select, Input, Field } from '../../components/ui'
import { PatientCombobox } from '../../components/PatientCombobox'
import { PlusCircle, HelpCircle, ClipboardList } from 'lucide-react'

interface Admission {
  id: string
  admission_no: string
  patient_id: string
  uhid: string
  patient_name: string
  gender: string
  age: string
  department_id: string
  department_name: string
  doctor_id: string
  doctor_name: string
  bed_id?: string
  bed_no?: string
  ward_name?: string
  admission_type: string
  admission_date: string
  reason: string
  status: string
  created_at: string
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
}

interface Department {
  id: string
  name: string
}

interface Bed {
  id: string
  ward_id: string
  ward_name?: string
  bed_no: string
  bed_type: string
  status: string
}

const statusColor = (s: string) => {
  switch (s) {
    case 'ADMITTED':
      return 'green'
    case 'DISCHARGED':
      return 'slate'
    case 'TRANSFERRED':
      return 'blue'
    case 'CANCELLED':
      return 'red'
    default:
      return 'amber'
  }
}

export default function Admissions() {
  const [searchParams] = useSearchParams()
  const prefillPatientId = searchParams.get('patient_id')

  const [admissions, setAdmissions] = useState<Admission[] | null>(null)
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [beds, setBeds] = useState<Bed[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(Boolean(prefillPatientId))
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    patient_id: prefillPatientId || '',
    department_id: '',
    doctor_id: '',
    bed_id: '',
    admission_type: 'PLANNED',
    admission_date: new Date().toISOString().slice(0, 10),
    admission_time: '',
    reason: '',
    diagnosis: '',
    notes: '',
    expected_discharge_date: '',
  })

  useEffect(() => {
    if (prefillPatientId) {
      setForm((prev) => ({ ...prev, patient_id: prefillPatientId }))
      setShowForm(true)
    }
  }, [prefillPatientId])

  const load = () => {
    api
      .get<{ data: Admission[] }>('/admissions')
      .then((res) => setAdmissions(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load admissions')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Patient[] }>('/patients').then((res) => setPatients(res.data.data)).catch(() => {})
    api.get<{ data: Doctor[] }>('/doctors').then((res) => setDoctors(res.data.data)).catch(() => {})
    api.get<{ data: Department[] }>('/departments').then((res) => setDepartments(res.data.data)).catch(() => {})
    api.get<{ data: Bed[] }>('/beds').then((res) => setBeds(res.data.data)).catch(() => {})
  }, [])

  // Filter departments for IPD: Remove 'Casualty' and 'Rasashastra & Bhaishajya Kalpana'
  const ipdDepartments = useMemo(() => {
    return departments.filter((d) => {
      const n = (d.name || '').toLowerCase()
      return (
        !n.includes('casualty') &&
        !n.includes('rasashastra') &&
        !n.includes('bhaishajya')
      )
    })
  }, [departments])

  // Doctors filtered by selected department in admission form
  const filteredDoctors = useMemo(() => {
    if (!form.department_id) return doctors
    return doctors.filter((d) => d.department_id === form.department_id)
  }, [doctors, form.department_id])

  // Track bed IDs currently occupied by ADMITTED patients
  const occupiedBedIds = useMemo(() => {
    return new Set(
      (admissions || [])
        .filter((a) => a.status === 'ADMITTED' && a.bed_id)
        .map((a) => a.bed_id)
    )
  }, [admissions])

  // Only show beds that are AVAILABLE and not currently allocated to an admitted patient
  const availableBeds = useMemo(() => {
    return beds.filter(
      (b) => (b.status === 'AVAILABLE' || !b.status) && !occupiedBedIds.has(b.id)
    )
  }, [beds, occupiedBedIds])

  const admit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post('/admissions', {
        ...form,
        bed_id: form.bed_id || undefined,
        admission_time: form.admission_time || undefined,
        expected_discharge_date: form.expected_discharge_date || undefined,
      })
      setShowForm(false)
      setForm({ ...form, patient_id: '', department_id: '', doctor_id: '', bed_id: '', admission_time: '', reason: '', diagnosis: '', notes: '', expected_discharge_date: '' })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to admit patient'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="IPD Admissions"
        subtitle="Manage inpatient stays, allocate ward beds, and track admission logs."
        action={
          <div className="flex items-center gap-2">
            <Link to="/admin/records/death">
              <Button variant="secondary" className="flex items-center gap-1.5 text-xs">
                <ClipboardList className="h-4 w-4 text-slate-500" /> Death Records
              </Button>
            </Link>
            <Can permission="admission.create">
              <Button onClick={() => setShowForm((v) => !v)} className="flex items-center gap-1.5 shadow-sm">
                <PlusCircle className="h-4.5 w-4.5" />
                {showForm ? 'Cancel Admission' : 'Admit Patient'}
              </Button>
            </Can>
          </div>
        }
      />
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/20 dark:border-red-900/30 dark:text-red-400">
          {error}
        </div>
      )}

      {showForm && (
        <Card className="mb-6 animate-in fade-in slide-in-from-top-2 duration-150">
          <CardHeader title="New Inpatient Admission" />
          <form onSubmit={admit} className="grid gap-4 p-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <PatientCombobox
                patients={patients}
                value={form.patient_id}
                onChange={(patientId) => setForm({ ...form, patient_id: patientId })}
                required
                label="Select Patient"
                hint="Instant search by Name, UHID, or Mobile"
                placeholder="Search patient by Name, UHID, or Mobile..."
              />
            </div>
            <Field label="Department *">
              <Select
                value={form.department_id}
                onChange={(e) => {
                  const newDeptId = e.target.value
                  setForm((prev) => {
                    const stillValid = doctors.some(
                      (d) => d.id === prev.doctor_id && d.department_id === newDeptId
                    )
                    return {
                      ...prev,
                      department_id: newDeptId,
                      doctor_id: stillValid ? prev.doctor_id : '',
                    }
                  })
                }}
                required
              >
                <option value="">Select department</option>
                {ipdDepartments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Doctor *">
              <Select
                value={form.doctor_id}
                onChange={(e) => {
                  const selectedDocId = e.target.value
                  const doc = doctors.find((d) => d.id === selectedDocId)
                  setForm((prev) => ({
                    ...prev,
                    doctor_id: selectedDocId,
                    department_id: prev.department_id || (doc?.department_id ?? prev.department_id),
                  }))
                }}
                required
              >
                <option value="">
                  {form.department_id
                    ? filteredDoctors.length > 0
                      ? `Select doctor (${filteredDoctors.length} available)`
                      : 'No doctor in this department'
                    : 'Select doctor (or choose department first)'}
                </option>
                {filteredDoctors.map((d) => {
                  const cleanName = d.full_name.startsWith('Dr.') || d.full_name.startsWith('Dr ')
                    ? d.full_name
                    : `Dr. ${d.full_name}`
                  return (
                    <option key={d.id} value={d.id}>
                      {cleanName}
                      {!form.department_id && d.department_name ? ` · ${d.department_name}` : ''}
                      {d.specialization ? ` (${d.specialization})` : ''}
                    </option>
                  )
                })}
              </Select>
            </Field>
            <Field label="Allocate Bed (available)">
              <Select value={form.bed_id} onChange={(e) => setForm({ ...form, bed_id: e.target.value })}>
                <option value="">Allocate later</option>
                {availableBeds.map((b) => (
                  <option key={b.id} value={b.id}>{b.bed_no} — {b.ward_name || 'Ward'} ({b.bed_type || 'General'})</option>
                ))}
              </Select>
            </Field>
            <Field label="Admission Type">
              <Select value={form.admission_type} onChange={(e) => setForm({ ...form, admission_type: e.target.value })}>
                <option value="PLANNED">Planned</option>
                <option value="EMERGENCY">Emergency</option>
              </Select>
            </Field>
            <Field label="Admission Date">
              <Input type="date" value={form.admission_date} onChange={(e) => setForm({ ...form, admission_date: e.target.value })} />
            </Field>
            <Field label="Admission Time">
              <Input type="time" value={form.admission_time} onChange={(e) => setForm({ ...form, admission_time: e.target.value })} />
            </Field>
            <Field label="Expected Discharge Date (Optional — तय न हो तो खाली रखें)">
              <div className="relative flex items-center">
                <Input
                  type="date"
                  value={form.expected_discharge_date}
                  onChange={(e) => setForm({ ...form, expected_discharge_date: e.target.value })}
                />
                {form.expected_discharge_date && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, expected_discharge_date: '' })}
                    className="absolute right-9 text-xs text-slate-400 hover:text-rose-500 font-semibold px-1.5 py-0.5 rounded"
                    title="Clear date"
                  >
                    Clear
                  </button>
                )}
              </div>
              <span className="text-[11px] text-slate-500 mt-0.5 block">
                तय न होने पर इसे खाली छोड़ दें। मरीज़ का इलाज पूरा होने पर बाद में डिस्चार्ज किया जाता है।
              </span>
            </Field>
            <Field label="Reason for Admission">
              <Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Severe vata disorder, needs Panchakarma" />
            </Field>
            <Field label="Initial Diagnosis">
              <Input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="e.g. Amavata (Rheumatoid Arthritis)" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Admission Notes">
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-border bg-muted/30/50 px-4 py-2.5 text-sm outline-none transition-all focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 placeholder:text-muted-foreground"
                  placeholder="Clinical observations or instructions..."
                />
              </Field>
            </div>
            <div className="sm:col-span-2 flex gap-3 pt-2 border-t border-border mt-2">
              <Button type="submit" disabled={loading}>{loading ? 'Admitting...' : 'Admit Patient'}</Button>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {!admissions ? (
          <Spinner label="Loading admissions..." />
        ) : admissions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <HelpCircle className="h-10 w-10 text-muted-foreground/60 mb-3" />
            <p className="text-sm font-semibold text-foreground">No IPD admissions found</p>
            <p className="text-xs text-muted-foreground mt-1">There are no active or historic inpatient admission records recorded.</p>
          </div>
        ) : (
          <Table headers={['Admission No', 'Patient', 'Department', 'Doctor', 'Bed', 'Type', 'Date', 'Status', '']}>
            {admissions.map((a) => (
              <tr key={a.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 font-mono text-xs text-primary font-semibold">{a.admission_no}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <Link to={`/admin/patients/${a.patient_id}`} className="font-semibold text-foreground hover:text-primary transition-colors">
                      {a.patient_name?.trim() ? a.patient_name : <span className="italic text-muted-foreground">Unnamed Patient</span>}
                    </Link>
                    <span className="font-mono text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{a.uhid}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{a.department_name}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{a.doctor_name}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">
                  {a.bed_no
                    ? (a.status === 'DISCHARGED' || a.status === 'CANCELLED'
                        ? <span className="text-slate-400">{a.bed_no} (Released)</span>
                        : `${a.bed_no}${a.ward_name ? ` (${a.ward_name})` : ''}`)
                    : '—'}
                </td>
                <td className="px-4 py-3 text-muted-foreground text-xs font-semibold">{a.admission_type}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(a.admission_date).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                <td className="px-4 py-3">
                  <Badge color={statusColor(a.status)}>{a.status}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <Link to={`/admin/admissions/${a.id}`} className="text-sm font-semibold text-primary hover:underline">
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}
