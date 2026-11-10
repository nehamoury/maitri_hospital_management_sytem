import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Button, Input, Select, Field } from '../../components/ui'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { toast } from 'sonner'

interface Department {
  id: string
  name: string
}

export default function DoctorNew() {
  const navigate = useNavigate()
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    mobile: '',
    password: '',
    department_id: '',
    specialization: '',
    qualification: '',
    designation: 'Specialist',
    registration_no: '',
    experience_years: '5',
    consultation_fee: '300',
    image_url: '',
    is_active: true,
  })

  useEffect(() => {
    api
      .get<{ data: Department[] }>('/departments')
      .then((res) => setDepartments(res.data.data || []))
      .catch(() => {})
  }, [])

  const uploadPhoto = async (file: File) => {
    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post<{ data: { photo_url: string } }>('/upload/doctor-photo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setForm((prev) => ({ ...prev, image_url: res.data.data.photo_url }))
      toast.success('Doctor photo uploaded successfully!')
    } catch (err) {
      setError(errorMessage(err, 'Doctor image upload failed'))
      toast.error('Failed to upload doctor photo')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!form.department_id) {
      setError('Please select a hospital department')
      setLoading(false)
      return
    }

    try {
      await api.post('/doctors', {
        full_name: form.full_name,
        email: form.email,
        mobile: form.mobile,
        password: form.password || 'Doctor123!',
        department_id: form.department_id,
        specialization: form.specialization,
        qualification: form.qualification,
        designation: form.designation,
        registration_no: form.registration_no,
        experience_years: Number(form.experience_years) || 0,
        consultation_fee: Number(form.consultation_fee) || 0,
        image_url: form.image_url,
        is_active: form.is_active,
      })

      toast.success(`${form.full_name} registered successfully!`)
      navigate('/admin/doctors')
    } catch (err) {
      setError(errorMessage(err, 'Failed to register doctor'))
      toast.error('Failed to register doctor')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span>/</span>
            <Link to="/admin/doctors" className="hover:text-primary transition-colors">Doctors</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">Add Doctor</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <UserPlus className="h-6 w-6 text-primary" />
            Register New Practitioner
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Create physician profile, Ayurvedic specialty, council credentials, and login account.
          </p>
        </div>

        <Button variant="secondary" onClick={() => navigate('/admin/doctors')} className="self-start sm:self-auto">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Doctors List
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Personal & Account Credentials */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
            Personal & Login Credentials
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Full Name *" hint="Include title (e.g. Dr. Ramesh Gupta)">
              <Input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Dr. Full Name"
              />
            </Field>

            <Field label="Official Email *" hint="Used for system login">
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="doctor@maitri.hospital"
              />
            </Field>

            <Field label="Mobile Number *" hint="10-digit primary phone">
              <Input
                required
                type="tel"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="9876543210"
              />
            </Field>

            <Field label="Temporary Password" hint="Default: Doctor123! if left blank">
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Leave blank for default"
              />
            </Field>
          </div>
        </Card>

        {/* Section 2: Clinical Specialization & Council Registration */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
            Clinical Specialization & Council Registration
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Department *" hint="Clinical specialty ward">
              <Select
                required
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
              >
                <option value="">Select Department...</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Hospital Designation" hint="e.g. Principal/MS, Specialist, MO, Reader">
              <Input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Specialist / MO / HOD"
              />
            </Field>

            <Field label="Specialization Details" hint="e.g. Kayachikitsa, Panchakarma, Shalya">
              <Input
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                placeholder="Panchakarma & Spine Care"
              />
            </Field>

            <Field label="Qualifications" hint="Degree & institutions">
              <Input
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="B.A.M.S., M.D. (Kayachikitsa)"
              />
            </Field>

            <Field label="Ayurvedic Council Reg. No" hint="State/National Board Reg (e.g. CG05030AYURVEDA)">
              <Input
                value={form.registration_no}
                onChange={(e) => setForm({ ...form, registration_no: e.target.value })}
                placeholder="CG00123AYURVEDA"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Experience (Years)">
                <Input
                  type="number"
                  min="0"
                  value={form.experience_years}
                  onChange={(e) => setForm({ ...form, experience_years: e.target.value })}
                />
              </Field>

              <Field label="Consultation Fee (₹)">
                <Input
                  type="number"
                  min="0"
                  value={form.consultation_fee}
                  onChange={(e) => setForm({ ...form, consultation_fee: e.target.value })}
                />
              </Field>
            </div>
          </div>
        </Card>

        {/* Section 3: Profile Photo & Account Status */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">3</span>
            Doctor Profile Photo & Status
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-6 items-center">
            <div className="space-y-4">
              <Field label="Upload Photo File" hint="Upload square JPG/PNG photo">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) uploadPhoto(e.target.files[0])
                  }}
                  disabled={uploading}
                  className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                />
              </Field>

              <Field label="Or Direct Photo URL" hint="Direct HTTPS image link">
                <Input
                  type="url"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="https://example.com/photo.jpg"
                />
              </Field>

              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                />
                <label htmlFor="is_active" className="text-sm font-semibold text-foreground cursor-pointer">
                  Doctor Account Active & Available for Consultations
                </label>
              </div>
            </div>

            {/* Avatar Preview */}
            <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-muted/30 border border-border">
              <span className="text-xs font-semibold text-muted-foreground mb-2">Live Preview</span>
              {form.image_url ? (
                <img
                  src={form.image_url}
                  alt="Doctor Preview"
                  className="h-24 w-24 rounded-full object-cover border-2 border-primary/20 shadow-md"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              ) : (
                <div className="h-24 w-24 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl border-2 border-primary/20 shadow-xs">
                  {form.full_name ? form.full_name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase() : 'DR'}
                </div>
              )}
              <span className="text-xs font-bold text-foreground mt-2 max-w-[140px] truncate text-center">
                {form.full_name || 'Dr. Practitioner'}
              </span>
              <span className="text-[10px] text-muted-foreground">{form.designation}</span>
            </div>
          </div>
        </Card>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin/doctors')}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading || uploading} className="px-6 py-2.5 font-semibold">
            {loading ? 'Registering Doctor...' : 'Register Practitioner'}
          </Button>
        </div>
      </form>
    </div>
  )
}
