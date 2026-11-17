import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Button, Input, Select, Field } from '../../components/ui'
import { PatientCombobox } from '../../components/PatientCombobox'
import { Calendar, ArrowLeft, Stethoscope, User } from 'lucide-react'
import { toast } from 'sonner'

interface Patient {
  id: string
  uhid: string
  full_name: string
  mobile?: string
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

export default function AppointmentNew() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const preselectedDoctorId = searchParams.get('doctor_id') || ''
  const preselectedPatientId = searchParams.get('patient_id') || ''

  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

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
    Promise.allSettled([
      api.get<{ data: Patient[] }>('/patients'),
      api.get<{ data: Doctor[] }>('/doctors'),
      api.get<{ data: Department[] }>('/departments'),
    ]).then(([pRes, dRes, depRes]) => {
      if (pRes.status === 'fulfilled') setPatients(pRes.value.data.data || [])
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
  }, [preselectedDoctorId])

  const filteredDoctors = useMemo(() => {
    if (!form.department_id) return doctors
    return doctors.filter((d) => d.department_id === form.department_id)
  }, [doctors, form.department_id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!form.patient_id) {
      setError('Please select a patient')
      setLoading(false)
      return
    }
    if (!form.doctor_id) {
      setError('Please select a consulting doctor')
      setLoading(false)
      return
    }
    if (!form.appointment_date) {
      setError('Please choose an appointment date')
      setLoading(false)
      return
    }

    try {
      const payload = {
        patient_id: form.patient_id,
        doctor_id: form.doctor_id,
        appointment_date: form.appointment_date,
        time_slot: form.time_slot,
        reason: form.reason ? `[${form.mode}] ${form.reason}` : form.mode,
      }

      await api.post('/appointments', payload)
      toast.success('Appointment booked successfully with OPD Queue Token generated!')
      navigate('/admin/appointments')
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
            <Link to="/admin/appointments" className="hover:text-primary transition-colors">Appointments</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">New Appointment</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <Calendar className="h-6 w-6 text-primary" />
            Book New Clinical Appointment
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Schedule an OPD patient consultation, assign Ayurvedic practitioner, and issue Queue Token.
          </p>
        </div>

        <Button variant="secondary" onClick={() => navigate('/admin/appointments')} className="self-start sm:self-auto">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Appointments
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Patient Information
          </h2>

          <div className="space-y-4">
            <PatientCombobox
              patients={patients}
              value={form.patient_id}
              onChange={(patientId) => setForm({ ...form, patient_id: patientId })}
              required
              label="Select Registered Patient"
              hint="Instant search by Name, UHID, or Mobile"
              placeholder="Search by Patient Name, UHID, or 10-digit mobile..."
            />

            <p className="text-xs text-muted-foreground">
              Patient not registered in hospital records yet?{' '}
              <Link to="/admin/patients/new" className="text-primary font-bold hover:underline">
                + Register New Patient First
              </Link>
            </p>
          </div>
        </Card>

        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-primary" />
            Doctor & Specialty Department
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Clinical Department" hint="Filter doctors by wing">
              <Select
                value={form.department_id}
                onChange={(e) => {
                  setForm({ ...form, department_id: e.target.value, doctor_id: '' })
                }}
              >
                <option value="">All Hospital Departments</option>
                {departments.map((dep) => (
                  <option key={dep.id} value={dep.id}>
                    {dep.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Consulting Doctor *" hint="Assigned Ayurvedic physician">
              <Select
                required
                value={form.doctor_id}
                onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
              >
                <option value="">-- Select Doctor --</option>
                {filteredDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.full_name} {doc.specialization ? `(${doc.specialization})` : ''}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Appointment Date *" hint="Consultation date">
              <Input
                type="date"
                required
                min={todayStr}
                value={form.appointment_date}
                onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              />
            </Field>

            <Field label="Preferred Time Slot" hint="Morning or Evening OPD">
              <Select
                value={form.time_slot}
                onChange={(e) => setForm({ ...form, time_slot: e.target.value })}
              >
                <option value="09:00 AM">09:00 AM - 09:30 AM</option>
                <option value="09:30 AM">09:30 AM - 10:00 AM</option>
                <option value="10:00 AM">10:00 AM - 10:30 AM</option>
                <option value="10:30 AM">10:30 AM - 11:00 AM</option>
                <option value="11:00 AM">11:00 AM - 11:30 AM</option>
                <option value="11:30 AM">11:30 AM - 12:00 PM</option>
                <option value="12:00 PM">12:00 PM - 12:30 PM</option>
                <option value="02:00 PM">02:00 PM - 02:30 PM</option>
                <option value="02:30 PM">02:30 PM - 03:00 PM</option>
                <option value="03:00 PM">03:00 PM - 03:30 PM</option>
                <option value="03:30 PM">03:30 PM - 04:00 PM</option>
                <option value="04:00 PM">04:00 PM - 04:30 PM</option>
                <option value="04:30 PM">04:30 PM - 05:00 PM</option>
              </Select>
            </Field>

            <Field label="Consultation Mode">
              <Select
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value })}
              >
                <option value="In-person">In-Person OPD Visit</option>
                <option value="Online">Online Video / Teleconsultation</option>
              </Select>
            </Field>

            <Field label="Symptoms / Chief Complaints" hint="e.g. Joint pain, chronic acidity, insomnia">
              <Input
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Reason for visit / symptoms"
              />
            </Field>
          </div>
        </Card>

        {/* Submit Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin/appointments')} className="w-full sm:w-auto justify-center">
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="w-full sm:w-auto justify-center px-6 py-2.5 font-semibold">
            {loading ? 'Booking Appointment...' : 'Confirm & Generate Queue Token'}
          </Button>
        </div>
      </form>
    </div>
  )
}
