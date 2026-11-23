import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Card, Button, Input, Select, Field, Spinner } from '../../components/ui'
import { ArrowLeft, UserPlus, Stethoscope, KeyRound, Eye, EyeOff, ShieldCheck, AlertCircle, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'

interface Department {
  id: string
  name: string
}

export default function DoctorNew() {
  const { id } = useParams<{ id?: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { user } = useAuth()
  const canUpdate = user?.permissions?.includes('doctor.update') || user?.role_name === 'SUPER_ADMIN' || user?.role_name === 'HOSPITAL_ADMIN'

  const [departments, setDepartments] = useState<Department[]>([])
  const [initialLoading, setInitialLoading] = useState(isEdit)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  // Form State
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
    consultation_fee: '0',
    image_url: '',
    is_active: true,
  })

  const [previewError, setPreviewError] = useState(false)

  // Password Reset in Edit Mode
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  // Load Departments
  useEffect(() => {
    api
      .get<{ data: Department[] }>('/departments')
      .then((res) => setDepartments(res.data.data || []))
      .catch(() => {})
  }, [])

  // Load Doctor Details if in Edit Mode
  useEffect(() => {
    if (!id) return
    setInitialLoading(true)
    api
      .get<{
        data: {
          id: string
          full_name: string
          email: string
          mobile: string
          department_id: string
          specialization: string
          qualification: string
          designation?: string
          registration_no?: string
          experience_years: number
          image_url: string
          is_active: boolean
        }
      }>(`/doctors/${id}`)
      .then((res) => {
        const d = res.data.data
        if (d) {
          setForm({
            full_name: d.full_name || '',
            email: d.email || '',
            mobile: d.mobile || '',
            password: '',
            department_id: d.department_id || '',
            specialization: d.specialization || '',
            qualification: d.qualification || '',
            designation: d.designation || 'Specialist',
            registration_no: d.registration_no || '',
            experience_years: String(d.experience_years ?? 5),
            consultation_fee: '0',
            image_url: d.image_url || '',
            is_active: d.is_active ?? true,
          })
        }
      })
      .catch((err) => {
        setError(errorMessage(err, 'Failed to load doctor profile details'))
      })
      .finally(() => {
        setInitialLoading(false)
      })
  }, [id])

  const uploadPhoto = async (file: File) => {
    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post<{ data: { photo_url: string } }>('/upload/doctor-photo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setPreviewError(false)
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
    setError('')
    setPasswordError('')

    if (!form.department_id) {
      setError('Please select a hospital department')
      return
    }

    // Password reset validation in Edit mode
    if (isEdit && (newPassword || confirmPassword)) {
      if (!newPassword) {
        setPasswordError('Please enter a new password')
        return
      }
      if (newPassword.length < 8) {
        setPasswordError('New password must be at least 8 characters long')
        return
      }
      if (!confirmPassword) {
        setPasswordError('Please confirm the new password')
        return
      }
      if (newPassword !== confirmPassword) {
        setPasswordError('Passwords do not match. Please verify both fields.')
        return
      }
    }

    setLoading(true)

    try {
      if (isEdit) {
        const payload: Record<string, unknown> = {
          full_name: form.full_name,
          mobile: form.mobile,
          department_id: form.department_id,
          specialization: form.specialization,
          qualification: form.qualification,
          designation: form.designation,
          registration_no: form.registration_no,
          experience_years: Number(form.experience_years) || 0,
          consultation_fee: 0,
          image_url: form.image_url,
          is_active: form.is_active,
        }

        if (newPassword) {
          payload.password = newPassword
        }

        await api.put(`/doctors/${id}`, payload)
        if (newPassword) {
          toast.success(`Profile and login password updated for ${form.full_name}`)
        } else {
          toast.success('Doctor profile updated successfully!')
        }
        navigate(`/admin/doctors/${id}`)
      } else {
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
          consultation_fee: 0,
          image_url: form.image_url,
          is_active: form.is_active,
        })

        toast.success(`${form.full_name} registered successfully!`)
        navigate('/admin/doctors')
      }
    } catch (err) {
      const msg = errorMessage(err, isEdit ? 'Failed to update doctor profile' : 'Failed to register doctor')
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  if (initialLoading) {
    return (
      <div className="py-20 flex justify-center">
        <Spinner label="Loading practitioner profile..." />
      </div>
    )
  }

  if (isEdit && !canUpdate) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-4 rounded-xl bg-destructive/10 text-destructive text-sm font-semibold flex items-center justify-center gap-2">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>Access Denied: You do not have permission to edit doctor profiles or reset credentials.</span>
        </div>
        <Button variant="secondary" onClick={() => navigate('/admin/doctors')}>
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Doctors List
        </Button>
      </div>
    )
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
            <span className="text-foreground font-semibold">
              {isEdit ? 'Edit Doctor' : 'Add Doctor'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            {isEdit ? (
              <Stethoscope className="h-6 w-6 text-primary" />
            ) : (
              <UserPlus className="h-6 w-6 text-primary" />
            )}
            {isEdit ? `Edit Practitioner Profile — ${form.full_name || 'Doctor'}` : 'Register New Practitioner'}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isEdit
              ? 'Update physician profile, clinical specialty, council credentials, and login account.'
              : 'Create physician profile, Ayurvedic specialty, council credentials, and login account.'}
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={() => (isEdit && id ? navigate(`/admin/doctors/${id}`) : navigate('/admin/doctors'))}
          className="self-start sm:self-auto"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          {isEdit ? 'Back to Profile' : 'Back to Doctors List'}
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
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
                name="full_name"
                autoComplete="name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Dr. Full Name"
              />
            </Field>

            {isEdit ? (
              <Field label="Official Email" hint="Account login identifier (read-only)">
                <Input
                  type="email"
                  id="email"
                  name="username"
                  autoComplete="username"
                  value={form.email}
                  readOnly
                  className="bg-muted/40 cursor-not-allowed opacity-80"
                />
              </Field>
            ) : (
              <Field label="Official Email *" hint="Used for system login">
                <Input
                  required
                  type="email"
                  id="email"
                  name="username"
                  autoComplete="username"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="doctor@maitri.hospital"
                />
              </Field>
            )}

            <Field label="Mobile Number *" hint="10-digit primary phone (can also be used to login)">
              <Input
                required
                type="tel"
                id="mobile"
                name="mobile"
                autoComplete="tel"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="9876543210"
              />
            </Field>

            {!isEdit && (
              <Field label="Temporary Password" hint="Default: Doctor123! if left blank">
                <Input
                  type="password"
                  id="password"
                  name="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Leave blank for default"
                />
              </Field>
            )}
          </div>

          {/* Account Security / Reset Password (Edit Mode) */}
          {isEdit && (
            <div className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-border/60">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                      Account Security & Login Password
                      <span className="text-[10px] font-normal normal-case text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                        Optional
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Leave blank to keep existing password unchanged. Enter a new password only if a reset is required.
                    </p>
                  </div>
                </div>
                {newPassword && (
                  <span className="self-start sm:self-auto text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-200/60 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Pending Password Reset
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                <Field label="New Password">
                  <div className="relative">
                    <Input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value)
                        if (passwordError) setPasswordError('')
                      }}
                      placeholder="Leave blank to keep unchanged"
                      autoComplete="new-password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      tabIndex={-1}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {newPassword && newPassword.length < 8 ? (
                    <span className="mt-1.5 block text-xs font-medium text-destructive">Must be at least 8 characters long</span>
                  ) : (
                    <span className="mt-1.5 block text-xs text-muted-foreground">Minimum 8 characters</span>
                  )}
                </Field>

                <Field label="Confirm New Password">
                  <div className="relative">
                    <Input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value)
                        if (passwordError) setPasswordError('')
                      }}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      disabled={!newPassword}
                      className="pr-10 disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      tabIndex={-1}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      disabled={!newPassword}
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmPassword && newPassword !== confirmPassword ? (
                    <span className="mt-1.5 block text-xs font-medium text-destructive">Passwords do not match</span>
                  ) : (
                    <span className="mt-1.5 block text-xs text-muted-foreground">Re-type the new password</span>
                  )}
                </Field>
              </div>

              {passwordError && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-xs font-semibold text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}
            </div>
          )}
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
                    {d.name.toUpperCase()}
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

            <Field label="Specialization Details *" hint="e.g. Kayachikitsa, Panchakarma, Shalya">
              <Input
                required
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
              <Field label="Upload Photo File" hint="Upload square JPG/PNG photo (max 2MB)">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) uploadPhoto(e.target.files[0])
                  }}
                  disabled={uploading}
                  className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                />
                {uploading && <p className="text-xs text-primary animate-pulse mt-1">Uploading photo...</p>}
              </Field>

              <Field label="Or Direct Photo URL" hint="Image file path or direct image link">
                <Input
                  type="text"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="/uploads/doctors/... or https://..."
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
            <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-muted/30 border border-border min-w-[160px]">
              <span className="text-xs font-semibold text-muted-foreground mb-2">Live Preview</span>
              {form.image_url && !previewError ? (
                <img
                  src={form.image_url}
                  alt="Doctor Preview"
                  className="h-24 w-24 rounded-full object-cover border-2 border-primary/20 shadow-md"
                  onError={() => setPreviewError(true)}
                />
              ) : (
                <div className="h-24 w-24 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl border-2 border-primary/20 shadow-xs">
                  {form.full_name
                    ? form.full_name
                        .split(' ')
                        .filter(Boolean)
                        .map((n) => n[0])
                        .join('')
                        .toUpperCase()
                    : 'DR'}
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
          <Button
            type="button"
            variant="secondary"
            onClick={() => (isEdit && id ? navigate(`/admin/doctors/${id}`) : navigate('/admin/doctors'))}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={loading || uploading} className="px-6 py-2.5 font-semibold">
            {loading
              ? isEdit
                ? 'Updating Doctor...'
                : 'Registering Doctor...'
              : isEdit
              ? 'Update Practitioner Profile'
              : 'Register Practitioner'}
          </Button>
        </div>
      </form>
    </div>
  )
}
