import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useCan } from '../../lib/can'
import { Card, Button, Input, Select, Field } from '../../components/ui'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Upload,
  UserPlus,
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Building2,
  GraduationCap,
  Lock,
  Calendar,
  Flag,
  FileText,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'

interface Role {
  id: string
  name: string
  display_name: string
}

interface Department {
  id: string
  name: string
}

const STEPS = [
  { id: 1, title: 'Personal Information' },
  { id: 2, title: 'Contact Information' },
  { id: 3, title: 'Professional Details' },
  { id: 4, title: 'Qualifications' },
  { id: 5, title: 'Account Setup' },
] as const

export default function UserNew() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const editId = searchParams.get('edit')
  const isEdit = Boolean(editId)
  const { can } = useCan()
  const isSuperAdmin = can('role.manage')

  const [roles, setRoles] = useState<Role[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [step, setStep] = useState<number>(1)
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string>('')

  const [form, setForm] = useState({
    // Step 1: Personal
    first_name: '',
    last_name: '',
    gender: '',
    date_of_birth: '',
    blood_group: '',
    marital_status: '',
    nationality: 'India',

    // Step 2: Contact
    email: '',
    mobile: '',
    emergency_contact_name: '',
    emergency_contact_number: '',
    address: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',

    // Step 3: Professional
    staff_id: `STF-${String(Math.floor(1000 + Math.random() * 9000))}`,
    join_date: new Date().toISOString().split('T')[0],
    role_id: '',
    designation: '',
    department_id: '',
    department_name: '',
    specialization: '',
    experience_years: '',
    employment_type: 'Full-Time',
    shift: 'Morning',

    // Step 4: Qualifications
    qualification: '',
    university: '',
    passing_year: '',
    registration_no: '',
    certifications: '',

    // Step 5: Account Setup
    username: '',
    password: '',
    confirm_password: '',
    photo_url: '',
    bio: '',
    is_active: true,
    agree_terms: false,
  })

  useEffect(() => {
    api
      .get<{ data: Role[] }>('/roles')
      .then((res) => setRoles(res.data.data || []))
      .catch(() => {})
    api
      .get<{ data: Department[] }>('/departments')
      .then((res) => setDepartments(res.data.data || []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!editId) return
    setInitialLoading(true)
    api
      .get<{ data: any }>(`/users/${editId}`)
      .then((res) => {
        const u = res.data.data
        if (!u) return
        const nameParts = String(u.full_name || '').trim().split(/\s+/)
        const fallbackFirst = nameParts[0] || ''
        const fallbackLast = nameParts.slice(1).join(' ')
        setForm((prev) => ({
          ...prev,
          first_name: u.first_name || fallbackFirst,
          last_name: u.last_name || fallbackLast,
          gender: u.gender || '',
          date_of_birth: u.date_of_birth || '',
          blood_group: u.blood_group || '',
          marital_status: u.marital_status || '',
          nationality: u.nationality || 'India',
          email: u.email || '',
          mobile: u.mobile || '',
          emergency_contact_name: u.emergency_contact_name || '',
          emergency_contact_number: u.emergency_contact_number || '',
          address: u.address || '',
          city: u.city || '',
          state: u.state || '',
          postal_code: u.postal_code || '',
          country: u.country || 'India',
          staff_id: u.staff_id || prev.staff_id,
          join_date: u.join_date || prev.join_date,
          role_id: u.role_id || '',
          designation: u.designation || '',
          department_id: u.department_id || '',
          department_name: u.department_name || '',
          specialization: u.specialization || '',
          experience_years: u.experience_years || '',
          employment_type: u.employment_type || 'Full-Time',
          shift: u.shift || 'Morning',
          qualification: u.qualification || '',
          university: u.university || '',
          passing_year: u.passing_year || '',
          registration_no: u.registration_no || '',
          certifications: u.certifications || '',
          username: u.username || (u.email ? String(u.email).split('@')[0] : ''),
          password: '',
          confirm_password: '',
          photo_url: u.photo_url || '',
          bio: u.bio || '',
          is_active: u.is_active !== undefined ? Boolean(u.is_active) : true,
          agree_terms: true,
        }))
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load staff member details')))
      .finally(() => setInitialLoading(false))
  }, [editId])

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const validateStep = (s: number): boolean => {
    const errs: Record<string, string> = {}

    if (s === 1) {
      if (!form.first_name.trim()) errs.first_name = 'First name is required'
      if (!form.last_name.trim()) errs.last_name = 'Last name is required'
      if (!isEdit) {
        if (!form.gender) errs.gender = 'Gender is required'
        if (!form.date_of_birth) errs.date_of_birth = 'Date of birth is required'
      }
    } else if (s === 2) {
      if (!form.email.trim()) errs.email = 'Email is required'
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address'
      if (!form.mobile.trim()) errs.mobile = 'Mobile number is required'
      else if (form.mobile.trim().length < 10) errs.mobile = 'Enter at least 10 digits'
      if (!isEdit && !form.address.trim()) errs.address = 'Address is required'
    } else if (s === 3) {
      if (!isEdit && !form.staff_id.trim()) errs.staff_id = 'Staff ID is required'
      if (!form.role_id) errs.role_id = 'System role is required'
      if (!isEdit && !form.designation.trim()) errs.designation = 'Designation is required'
      if (!isEdit && !form.department_id) errs.department_id = 'Department is required'
    } else if (s === 5) {
      if (!isEdit && !form.username.trim()) errs.username = 'Username is required'
      if (!isEdit) {
        if (!form.password) errs.password = 'Password is required'
        else if (form.password.length < 8) errs.password = 'Password must be at least 8 characters'
        if (!form.confirm_password) errs.confirm_password = 'Confirm password is required'
        else if (form.password !== form.confirm_password) errs.confirm_password = 'Passwords do not match'
      } else if (form.password) {
        if (form.password.length < 8) errs.password = 'Password must be at least 8 characters'
        if (form.password !== form.confirm_password) errs.confirm_password = 'Passwords do not match'
      }
      if (!form.agree_terms) errs.agree_terms = 'You must agree to the terms and conditions'
    }

    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleNext = () => {
    if (!validateStep(step)) return
    // Auto-fill username from email when entering Step 5 if still blank
    if (step === 4 && !form.username.trim() && form.email.trim()) {
      setForm((prev) => ({ ...prev, username: prev.email.trim().split('@')[0] }))
    }
    setError('')
    setStep((s) => Math.min(5, s + 1))
  }

  const handleBack = () => {
    setError('')
    setStep((s) => Math.max(1, s - 1))
  }

  const handlePhotoChange = (file?: File) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Profile photo must be under 2 MB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      setPhotoPreview(result)
      updateField('photo_url', file.name)
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateStep(5)) return

    setLoading(true)
    setError('')

    const fullName = `${form.first_name.trim()} ${form.last_name.trim()}`.trim()
    const payload: Record<string, any> = {
      full_name: fullName,
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      gender: form.gender,
      date_of_birth: form.date_of_birth,
      blood_group: form.blood_group,
      marital_status: form.marital_status,
      nationality: form.nationality.trim(),
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      username: form.username.trim(),
      photo_url: form.photo_url,
      bio: form.bio.trim(),
      role_id: form.role_id,
      emergency_contact_name: form.emergency_contact_name.trim(),
      emergency_contact_number: form.emergency_contact_number.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postal_code: form.postal_code.trim(),
      country: form.country.trim(),
      staff_id: form.staff_id.trim(),
      join_date: form.join_date,
      department_id: form.department_id,
      department_name: form.department_name,
      designation: form.designation.trim(),
      specialization: form.specialization.trim(),
      experience_years: form.experience_years.trim(),
      employment_type: form.employment_type,
      shift: form.shift,
      qualification: form.qualification.trim(),
      university: form.university.trim(),
      passing_year: form.passing_year.trim(),
      certifications: form.certifications.trim(),
      registration_no: form.registration_no.trim(),
      is_active: form.is_active,
    }
    if (form.password) {
      payload.password = form.password
    }

    try {
      if (isEdit && editId) {
        await api.put(`/users/${editId}`, payload)
        toast.success(`${fullName} updated successfully!`)
      } else {
        await api.post('/users', payload)
        toast.success(`${fullName} added to hospital directory!`)
      }
      navigate('/admin/users')
    } catch (err) {
      const msg = isEdit ? 'Failed to update staff member account' : 'Failed to create staff member account'
      setError(errorMessage(err, msg))
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const errClass = (key: string) =>
    fieldErrors[key] ? 'border-rose-500 focus:ring-rose-500/20 focus:border-rose-500' : ''

  return (
    <div className="space-y-6 w-full pb-12">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span>/</span>
            <Link to="/admin/users" className="hover:text-primary transition-colors">Staff Users</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">{isEdit ? 'Edit Staff' : 'Add Staff'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <UserPlus className="h-6 w-6 text-primary" />
            {isEdit ? 'Edit Staff Member' : 'Add Staff'}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isEdit ? 'Update staff profile, role, department, and account settings' : 'Complete all required fields for staff onboarding'}
          </p>
        </div>

        <Button variant="secondary" onClick={() => navigate('/admin/users')} className="self-start sm:self-auto cursor-pointer">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Staff Directory
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium">
          {error}
        </div>
      )}

      {initialLoading ? (
        <Card className="p-12 text-center text-sm text-muted-foreground">Loading staff details...</Card>
      ) : (
      <Card className="p-5 sm:p-7 space-y-7">
        {/* 5-Step Horizontal Stepper */}
        <div className="flex items-center gap-2 overflow-x-auto lg:overflow-visible lg:justify-between pb-2">
          {STEPS.map((s, idx) => {
            const isCompleted = step > s.id
            const isActive = step === s.id
            return (
              <div key={s.id} className="flex items-center shrink-0 lg:flex-1 lg:min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isEdit || s.id < step) setStep(s.id)
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : isCompleted || isEdit
                      ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                      : 'text-slate-400 dark:text-slate-500 cursor-default'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isActive
                        ? 'bg-[#25388c] text-white'
                        : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isCompleted ? <Check className="h-3.5 w-3.5" /> : s.id}
                  </span>
                  <span>{s.title}</span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div className="hidden lg:block flex-1 h-px bg-slate-200 dark:bg-slate-800 mx-2" />
                )}
              </div>
            )
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* ── STEP 1: PERSONAL INFORMATION ── */}
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#25388c] dark:text-teal-300 flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="First Name *">
                  <Input
                    value={form.first_name}
                    onChange={(e) => updateField('first_name', e.target.value)}
                    placeholder="Enter first name"
                    className={errClass('first_name')}
                  />
                  {fieldErrors.first_name && <p className="text-xs text-rose-500 mt-1">{fieldErrors.first_name}</p>}
                </Field>

                <Field label="Last Name *">
                  <Input
                    value={form.last_name}
                    onChange={(e) => updateField('last_name', e.target.value)}
                    placeholder="Enter last name"
                    className={errClass('last_name')}
                  />
                  {fieldErrors.last_name && <p className="text-xs text-rose-500 mt-1">{fieldErrors.last_name}</p>}
                </Field>

                <Field label="Gender *">
                  <Select
                    value={form.gender}
                    onChange={(e) => updateField('gender', e.target.value)}
                    className={errClass('gender')}
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </Select>
                  {fieldErrors.gender && <p className="text-xs text-rose-500 mt-1">{fieldErrors.gender}</p>}
                </Field>

                <Field label="Date Of Birth *">
                  <div className="relative">
                    <Input
                      type="date"
                      value={form.date_of_birth}
                      onChange={(e) => updateField('date_of_birth', e.target.value)}
                      className={errClass('date_of_birth')}
                    />
                  </div>
                  {fieldErrors.date_of_birth && <p className="text-xs text-rose-500 mt-1">{fieldErrors.date_of_birth}</p>}
                </Field>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <Field label="Blood Group">
                  <Select value={form.blood_group} onChange={(e) => updateField('blood_group', e.target.value)}>
                    <option value="">Select Blood Group</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </Select>
                </Field>

                <Field label="Marital Status">
                  <Select value={form.marital_status} onChange={(e) => updateField('marital_status', e.target.value)}>
                    <option value="">Select Status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Other">Other</option>
                  </Select>
                </Field>

                <Field label="Nationality">
                  <div className="relative">
                    <Input
                      value={form.nationality}
                      onChange={(e) => updateField('nationality', e.target.value)}
                      placeholder="India"
                      className="pr-9"
                    />
                    <Flag className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </Field>
              </div>
            </div>
          )}

          {/* ── STEP 2: CONTACT INFORMATION ── */}
          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#25388c] dark:text-teal-300 flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Contact Information
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Email *">
                  <div className="relative">
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="staff@maitri.hospital"
                      className={`pr-9 ${errClass('email')}`}
                    />
                    <Mail className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {fieldErrors.email && <p className="text-xs text-rose-500 mt-1">{fieldErrors.email}</p>}
                </Field>

                <Field label="Mobile *">
                  <div className="relative">
                    <Input
                      type="tel"
                      value={form.mobile}
                      onChange={(e) => updateField('mobile', e.target.value)}
                      placeholder="9876543210"
                      className={`pr-9 ${errClass('mobile')}`}
                    />
                    <Phone className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {fieldErrors.mobile && <p className="text-xs text-rose-500 mt-1">{fieldErrors.mobile}</p>}
                </Field>

                <Field label="Emergency Contact Name">
                  <Input
                    value={form.emergency_contact_name}
                    onChange={(e) => updateField('emergency_contact_name', e.target.value)}
                    placeholder="Emergency contact full name"
                  />
                </Field>

                <Field label="Emergency Contact Number">
                  <Input
                    type="tel"
                    value={form.emergency_contact_number}
                    onChange={(e) => updateField('emergency_contact_number', e.target.value)}
                    placeholder="Emergency mobile number"
                  />
                </Field>
              </div>

              <Field label="Address *">
                <div className="relative">
                  <textarea
                    rows={3}
                    value={form.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    placeholder="Enter street address..."
                    className={`w-full rounded-xl border border-input bg-background px-3.5 py-2.5 pr-9 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 ${errClass('address')}`}
                  />
                  <MapPin className="h-4 w-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
                {fieldErrors.address && <p className="text-xs text-rose-500 mt-1">{fieldErrors.address}</p>}
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Field label="City">
                  <Input value={form.city} onChange={(e) => updateField('city', e.target.value)} placeholder="City" />
                </Field>
                <Field label="State/Province">
                  <Input value={form.state} onChange={(e) => updateField('state', e.target.value)} placeholder="State" />
                </Field>
                <Field label="Postal Code">
                  <Input value={form.postal_code} onChange={(e) => updateField('postal_code', e.target.value)} placeholder="491001" />
                </Field>
                <Field label="Country">
                  <Input value={form.country} onChange={(e) => updateField('country', e.target.value)} placeholder="India" />
                </Field>
              </div>
            </div>
          )}

          {/* ── STEP 3: PROFESSIONAL DETAILS ── */}
          {step === 3 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#25388c] dark:text-teal-300 flex items-center gap-2">
                <Briefcase className="h-5 w-5" />
                Professional Information
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Staff ID *">
                  <Input
                    value={form.staff_id}
                    onChange={(e) => updateField('staff_id', e.target.value)}
                    placeholder="STF-1001"
                    className={`font-mono ${errClass('staff_id')}`}
                  />
                  {fieldErrors.staff_id && <p className="text-xs text-rose-500 mt-1">{fieldErrors.staff_id}</p>}
                </Field>

                <Field label="Join Date">
                  <div className="relative">
                    <Input
                      type="date"
                      value={form.join_date}
                      onChange={(e) => updateField('join_date', e.target.value)}
                    />
                    <Calendar className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none hidden" />
                  </div>
                </Field>

                <Field label="System Access Role *">
                  <Select
                    value={form.role_id}
                    onChange={(e) => updateField('role_id', e.target.value)}
                    className={errClass('role_id')}
                  >
                    <option value="">Select System Role</option>
                    {roles
                      .filter((r) => r.name !== 'PATIENT' && (isSuperAdmin || r.name !== 'SUPER_ADMIN'))
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.display_name || r.name}
                        </option>
                      ))}
                  </Select>
                  {fieldErrors.role_id && <p className="text-xs text-rose-500 mt-1">{fieldErrors.role_id}</p>}
                </Field>

                <Field label="Designation *">
                  <Input
                    value={form.designation}
                    onChange={(e) => updateField('designation', e.target.value)}
                    placeholder="e.g. Receptionist, Nurse, Pharmacist"
                    className={errClass('designation')}
                  />
                  {fieldErrors.designation && <p className="text-xs text-rose-500 mt-1">{fieldErrors.designation}</p>}
                </Field>

                <Field label="Select Department *">
                  <div className="relative">
                    <Select
                      value={form.department_id}
                      onChange={(e) => {
                        const dept = departments.find((d) => d.id === e.target.value)
                        updateField('department_id', e.target.value)
                        setForm((prev) => ({ ...prev, department_id: e.target.value, department_name: dept?.name || '' }))
                      }}
                      className={errClass('department_id')}
                    >
                      <option value="">Select Department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                    <Building2 className="h-4 w-4 text-slate-400 absolute right-8 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {fieldErrors.department_id && <p className="text-xs text-rose-500 mt-1">{fieldErrors.department_id}</p>}
                </Field>

                <Field label="Specialization">
                  <div className="relative">
                    <Input
                      value={form.specialization}
                      onChange={(e) => updateField('specialization', e.target.value)}
                      placeholder="e.g. OPD Desk, Panchakarma, ICU"
                      className="pr-9"
                    />
                    <Sparkles className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </Field>

                <Field label="Experience (years)">
                  <Input
                    type="number"
                    min="0"
                    max="60"
                    value={form.experience_years}
                    onChange={(e) => updateField('experience_years', e.target.value)}
                    placeholder="e.g. 3"
                  />
                </Field>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Employment Type">
                    <Select value={form.employment_type} onChange={(e) => updateField('employment_type', e.target.value)}>
                      <option value="Full-Time">Full-Time</option>
                      <option value="Part-Time">Part-Time</option>
                      <option value="Contract">Contract</option>
                      <option value="Visiting">Visiting</option>
                    </Select>
                  </Field>

                  <Field label="Shift">
                    <Select value={form.shift} onChange={(e) => updateField('shift', e.target.value)}>
                      <option value="Morning">Morning (8AM - 4PM)</option>
                      <option value="Evening">Evening (2PM - 10PM)</option>
                      <option value="Night">Night (10PM - 6AM)</option>
                      <option value="Rotational">Rotational</option>
                    </Select>
                  </Field>
                </div>
              </div>
            </div>
          )}

          {/* ── STEP 4: QUALIFICATIONS ── */}
          {step === 4 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#25388c] dark:text-teal-300 flex items-center gap-2">
                <GraduationCap className="h-5 w-5" />
                Qualifications &amp; Credentials
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Highest Qualification" hint="e.g. B.Sc. Nursing, DMLT, B.Com, BAMS">
                  <Input
                    value={form.qualification}
                    onChange={(e) => updateField('qualification', e.target.value)}
                    placeholder="B.Sc. Nursing / DMLT / MBA"
                  />
                </Field>

                <Field label="University / Institution">
                  <Input
                    value={form.university}
                    onChange={(e) => updateField('university', e.target.value)}
                    placeholder="University or College name"
                  />
                </Field>

                <Field label="Passing Year">
                  <Input
                    type="number"
                    min="1960"
                    max="2035"
                    value={form.passing_year}
                    onChange={(e) => updateField('passing_year', e.target.value)}
                    placeholder="e.g. 2021"
                  />
                </Field>

                <Field label="Council / Board Reg. No (If applicable)" hint="Nursing/Pharmacy/Medical Council Reg. No">
                  <Input
                    value={form.registration_no}
                    onChange={(e) => updateField('registration_no', e.target.value)}
                    placeholder="e.g. XV-7885 / 10213 CGPHAR"
                  />
                </Field>
              </div>

              <Field label="Certifications & Additional Training">
                <textarea
                  rows={3}
                  value={form.certifications}
                  onChange={(e) => updateField('certifications', e.target.value)}
                  placeholder="List any additional certifications, workshops, or hospital training..."
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </Field>
            </div>
          )}

          {/* ── STEP 5: ACCOUNT SETUP ── */}
          {step === 5 && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-[#25388c] dark:text-teal-300 flex items-center gap-2">
                <Lock className="h-5 w-5" />
                Account Information
              </h2>

              <Field label="Username *">
                <Input
                  value={form.username}
                  onChange={(e) => updateField('username', e.target.value)}
                  placeholder="Enter username"
                  className={errClass('username')}
                />
                {fieldErrors.username && <p className="text-xs text-rose-500 mt-1">{fieldErrors.username}</p>}
              </Field>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Password *">
                  <div className="relative">
                    <Input
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="Min 8 characters"
                      className={`pr-10 ${errClass('password')}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && <p className="text-xs text-rose-500 mt-1">{fieldErrors.password}</p>}
                </Field>

                <Field label="Confirm Password *">
                  <div className="relative">
                    <Input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={form.confirm_password}
                      onChange={(e) => updateField('confirm_password', e.target.value)}
                      placeholder="Re-enter password"
                      className={`pr-10 ${errClass('confirm_password')}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {fieldErrors.confirm_password && <p className="text-xs text-rose-500 mt-1">{fieldErrors.confirm_password}</p>}
                </Field>
              </div>

              {/* Profile Photo Upload */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Profile Photo</label>
                <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-900/30">
                  <label className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-[#25388c] dark:text-teal-300 shadow-2xs hover:bg-slate-50 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Choose file</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                    />
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {form.photo_url ? form.photo_url : 'or drag and drop file here (JPG/PNG, max 2MB)'}
                  </span>
                  {photoPreview && (
                    <img src={photoPreview} alt="Preview" className="h-10 w-10 rounded-full object-cover border border-border ml-auto" />
                  )}
                </div>
              </div>

              <Field label="Bio">
                <div className="relative">
                  <textarea
                    rows={3}
                    value={form.bio}
                    onChange={(e) => updateField('bio', e.target.value)}
                    placeholder="Short staff biography or role summary..."
                    className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 pr-9 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <FileText className="h-4 w-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </Field>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => updateField('is_active', e.target.checked)}
                    className="h-4 w-4 rounded border-border text-primary cursor-pointer"
                  />
                  <span>Account Active &amp; Allowed to Sign In</span>
                </label>

                <div>
                  <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.agree_terms}
                      onChange={(e) => updateField('agree_terms', e.target.checked)}
                      className="h-4 w-4 rounded border-border text-primary cursor-pointer"
                    />
                    <span>I agree to the terms and conditions</span>
                  </label>
                  {fieldErrors.agree_terms && <p className="text-xs text-rose-500 mt-1">{fieldErrors.agree_terms}</p>}
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between pt-4 border-t border-border">
            {step > 1 ? (
              <Button type="button" variant="outline" onClick={handleBack} className="inline-flex items-center gap-1.5 cursor-pointer">
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={() => navigate('/admin/users')} className="cursor-pointer">
                Cancel
              </Button>
            )}

            {step < 5 ? (
              <Button
                type="button"
                onClick={handleNext}
                className="bg-[#25388c] hover:bg-[#1c2c72] text-white inline-flex items-center gap-1.5 px-5 cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={loading || !form.agree_terms}
                className="bg-[#25388c] hover:bg-[#1c2c72] text-white inline-flex items-center gap-1.5 px-6 cursor-pointer disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{loading ? (isEdit ? 'Saving...' : 'Submitting...') : (isEdit ? 'Save Changes' : 'Submit')}</span>
              </Button>
            )}
          </div>
        </form>
      </Card>
      )}
    </div>
  )
}
