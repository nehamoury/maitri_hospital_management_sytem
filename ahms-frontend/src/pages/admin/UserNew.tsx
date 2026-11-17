import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { useCan } from '../../lib/can'
import { Card, Button, Input, Select, Field } from '../../components/ui'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { toast } from 'sonner'

interface Role {
  id: string
  name: string
  display_name: string
  description: string
}

export default function UserNew() {
  const navigate = useNavigate()
  const { isSuperAdmin } = useCan()
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    mobile: '',
    password: '',
    role_id: '',
    designation: '',
    qualification: '',
    registration_no: '',
    is_active: true,
  })

  useEffect(() => {
    api
      .get<{ data: Role[] }>('/roles')
      .then((res) => setRoles(res.data.data || []))
      .catch(() => {})
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (!form.role_id) {
      setError('Please select an administrative or clinical role')
      setLoading(false)
      return
    }

    try {
      await api.post('/users', {
        full_name: form.full_name,
        email: form.email,
        mobile: form.mobile,
        password: form.password || 'Staff123!',
        role_id: form.role_id,
        designation: form.designation,
        qualification: form.qualification,
        registration_no: form.registration_no,
        is_active: form.is_active,
      })

      toast.success(`${form.full_name} added to hospital directory!`)
      navigate('/admin/users')
    } catch (err) {
      setError(errorMessage(err, 'Failed to create staff member account'))
      toast.error('Failed to create staff member account')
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
            <Link to="/admin/users" className="hover:text-primary transition-colors">Staff Users</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">Add Staff</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <UserPlus className="h-6 w-6 text-primary" />
            Add Hospital Staff Member
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Register appointed nurses, pharmacists, lab technicians, clerical and support staff.
          </p>
        </div>

        <Button variant="secondary" onClick={() => navigate('/admin/users')} className="self-start sm:self-auto">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Staff Directory
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Personal & Role Details */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">1</span>
            Personal & Access Level
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Full Name *" hint="Employee complete name">
              <Input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Staff Member Name"
              />
            </Field>

            <Field label="System Access Role *" hint="Determines dashboard permissions">
              <Select
                required
                value={form.role_id}
                onChange={(e) => setForm({ ...form, role_id: e.target.value })}
              >
                <option value="">Select Role...</option>
                {roles
                  .filter((r) => r.name !== 'PATIENT' && (isSuperAdmin || r.name !== 'SUPER_ADMIN'))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.display_name || r.name}
                    </option>
                  ))}
              </Select>
            </Field>

            <Field label="Official Email *" hint="Used for system login">
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="staff@maitri.hospital"
              />
            </Field>

            <Field label="Mobile Phone *" hint="10-digit contact number">
              <Input
                required
                type="tel"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="9876543210"
              />
            </Field>

            <Field label="Temporary Password" hint="Default: Staff123! if blank">
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Leave blank for default"
              />
            </Field>
          </div>
        </Card>

        {/* Section 2: Hospital Designation & Qualifications */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200 mb-4 pb-2 border-b border-border flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">2</span>
            Hospital Designation & Qualifications
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Hospital Designation" hint="e.g. Nurse, Pharmacist, Lab Technician, DEO, Sweeper">
              <Input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Nurse / Lab Technician / Accountant"
              />
            </Field>

            <Field label="Academic Qualification" hint="e.g. B.Sc. Nursing, DMLT, B.Com, 12th">
              <Input
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="B.Sc. Nursing / DMLT"
              />
            </Field>

            <Field label="Council / Board Reg. No (If applicable)" hint="Nursing/Pharmacy Council Registration">
              <Input
                value={form.registration_no}
                onChange={(e) => setForm({ ...form, registration_no: e.target.value })}
                placeholder="e.g. XV-7885 / 10213 CGPHAR"
              />
            </Field>

            <div className="flex items-center gap-3 pt-6">
              <input
                type="checkbox"
                id="staff_is_active"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
              />
              <label htmlFor="staff_is_active" className="text-sm font-semibold text-foreground cursor-pointer">
                Account Active & Allowed to Sign In
              </label>
            </div>
          </div>
        </Card>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin/users')}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="px-6 py-2.5 font-semibold">
            {loading ? 'Adding Staff...' : 'Add Staff Member'}
          </Button>
        </div>
      </form>
    </div>
  )
}
