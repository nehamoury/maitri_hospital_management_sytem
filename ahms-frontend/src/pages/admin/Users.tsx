import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can, useCan } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'
import { Search, X, Pencil, Trash2, UserPlus } from 'lucide-react'

interface User {
  id: string
  full_name: string
  email: string
  mobile: string
  role_id: string
  role_name: string
  role_display_name: string
  designation?: string
  qualification?: string
  registration_no?: string
  is_active: boolean
  created_at: string
}

interface Role {
  id: string
  name: string
  display_name: string
  description: string
}

export default function Users() {
  const { isSuperAdmin } = useCan()
  const [users, setUsers] = useState<User[] | null>(null)
  const [roles, setRoles] = useState<Role[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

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

  const [searchParams] = useSearchParams()

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      setShowForm(true)
      setEditingId(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [searchParams])

  useEffect(() => {
    setPage(1)
  }, [query])

  const load = () => {
    api
      .get<{ data: User[] }>('/users')
      .then((res) => setUsers(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load staff users')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Role[] }>('/roles').then((res) => setRoles(res.data.data || [])).catch(() => {})
  }, [])

  const getRolePriority = (u: User): number => {
    // 1. Doctors & Medical Officers (Principal, Specialists, Consultants, MO, DMS)
    if (
      u.role_name === 'DOCTOR' ||
      u.full_name.toLowerCase().startsWith('dr.') ||
      u.designation?.toLowerCase().includes('principal') ||
      u.designation?.toLowerCase().includes('specialist') ||
      u.designation?.toLowerCase().includes('mo') ||
      u.designation?.toLowerCase().includes('d.m.s')
    ) {
      return 1
    }
    // 2. Nursing Staff
    if (u.role_name === 'NURSE' || u.designation?.toLowerCase().includes('nurse')) {
      return 2
    }
    // 3. Pharmacy
    if (u.role_name === 'PHARMACIST' || u.designation?.toLowerCase().includes('pharmacist')) {
      return 3
    }
    // 4. Lab Technicians & Diagnostic Staff
    if (
      u.role_name === 'LAB_STAFF' ||
      u.designation?.toLowerCase().includes('lab') ||
      u.designation?.toLowerCase().includes('x-ray') ||
      u.designation?.toLowerCase().includes('dmlt')
    ) {
      return 4
    }
    // 5. System Administrators
    if (u.role_name === 'SUPER_ADMIN' || u.role_name === 'ADMIN') {
      return 5
    }
    // 6. Administrative / Front Desk / Accounts / DEO
    if (
      u.role_name === 'RECEPTIONIST' ||
      u.role_name === 'BILLING_ACCOUNTS' ||
      u.designation?.toLowerCase().includes('accountant') ||
      u.designation?.toLowerCase().includes('deo') ||
      u.designation?.toLowerCase().includes('computer operator')
    ) {
      return 6
    }
    // 7. Support Staff (Ward boys, Care takers, Drivers, Sweepers)
    return 7
  }

  const sortedUsers = [...(users || [])].sort((a, b) => {
    const pA = getRolePriority(a)
    const pB = getRolePriority(b)
    if (pA !== pB) return pA - pB
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  })

  const filteredUsers = sortedUsers.filter((u) => {
    // Hide Developer / Super Admin account from Hospital Admin and staff
    if (!isSuperAdmin && u.role_name === 'SUPER_ADMIN') return false
    const term = query.toLowerCase()
    return (
      u.full_name.toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      u.mobile.toLowerCase().includes(term) ||
      (u.role_display_name && u.role_display_name.toLowerCase().includes(term)) ||
      (u.role_name && u.role_name.toLowerCase().includes(term)) ||
      (u.designation && u.designation.toLowerCase().includes(term)) ||
      (u.qualification && u.qualification.toLowerCase().includes(term)) ||
      (u.registration_no && u.registration_no.toLowerCase().includes(term))
    )
  })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      if (editingId) {
        await api.put(`/users/${editingId}`, {
          full_name: form.full_name,
          email: form.email,
          mobile: form.mobile,
          role_id: form.role_id,
          designation: form.designation,
          qualification: form.qualification,
          registration_no: form.registration_no,
          is_active: form.is_active,
          ...(form.password ? { password: form.password } : {}),
        })
      } else {
        await api.post('/users', {
          full_name: form.full_name,
          email: form.email,
          mobile: form.mobile,
          password: form.password,
          role_id: form.role_id,
          designation: form.designation,
          qualification: form.qualification,
          registration_no: form.registration_no,
        })
      }
      setShowForm(false)
      setEditingId(null)
      setForm({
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
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save staff user'))
    } finally {
      setLoading(false)
    }
  }

  const startEdit = (u: User) => {
    setEditingId(u.id)
    setForm({
      full_name: u.full_name,
      email: u.email,
      mobile: u.mobile,
      password: '',
      role_id: u.role_id,
      designation: u.designation || '',
      qualification: u.qualification || '',
      registration_no: u.registration_no || '',
      is_active: u.is_active,
    })
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remove = async (id: string) => {
    if (!window.confirm('Deactivate this staff login? They will no longer be able to sign in.')) return
    setError('')
    try {
      await api.delete(`/users/${id}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to deactivate user'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & Employee Directory"
        subtitle="Manage hospital appointed staff, qualifications, designations, council registrations, and system access."
        action={
          <Can permission="user.create">
            <Link to="/admin/users/new">
              <Button className="font-semibold shadow-xs">
                <UserPlus className="h-4 w-4 mr-1.5" />
                Add Staff Member
              </Button>
            </Link>
          </Can>
        }
      />
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/20 dark:border-red-900/30 dark:text-red-400">
          {error}
        </div>
      )}

      {showForm && (
        <Card className="mb-6 max-w-2xl animate-in fade-in slide-in-from-top-2 duration-150">
          <CardHeader title={editingId ? 'Edit Staff Details' : 'Add Appointed Staff / Employee'} />
          <form onSubmit={save} className="grid gap-4 p-6 sm:grid-cols-2">
            <Field label="Full Name *">
              <Input
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
                placeholder="e.g. Meenakshi Sahu"
              />
            </Field>
            <Field label="System Role *">
              <Select value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })} required>
                <option value="">Select system role</option>
                {roles
                  .filter((r) => r.name !== 'PATIENT' && (isSuperAdmin || r.name !== 'SUPER_ADMIN'))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.display_name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Designation" hint="e.g. Nurse, PHARMACIST, Lab Technician, DEO, Ward Boy">
              <Input
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Nurse, Lab Technician, Care Taker..."
              />
            </Field>
            <Field label="Qualification" hint="e.g. B.SC.Nursing, DMLT, B.com, 12th">
              <Input
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="B.SC.Nursing, DMLT, M.Pharma, DCA..."
              />
            </Field>
            <Field label="Registration No." hint="e.g. Nursing / Pharmacy Council Reg. No.">
              <Input
                value={form.registration_no}
                onChange={(e) => setForm({ ...form, registration_no: e.target.value })}
                placeholder="XV-7885, 10213 CGPHAR, 9497(CG)..."
              />
            </Field>
            <Field label="Mobile Number *">
              <Input
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                required
                placeholder="10-digit mobile number"
              />
            </Field>
            <Field label="Email Address *">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                placeholder="staff@maitriayurveda.in"
              />
            </Field>
            <Field
              label={editingId ? 'Reset Password' : 'Login Password *'}
              hint={editingId ? 'Leave blank to keep existing password' : 'Minimum 8 characters — used for portal login'}
            >
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required={!editingId}
                placeholder={editingId ? '••••••••' : 'Set secure password'}
              />
            </Field>
            {editingId && (
              <Field label="Account Status">
                <Select
                  value={form.is_active ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, is_active: e.target.value === 'true' })}
                >
                  <option value="true">ACTIVE</option>
                  <option value="false">INACTIVE</option>
                </Select>
              </Field>
            )}
            <div className="sm:col-span-2 pt-2 border-t border-border mt-2 flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? 'Saving...' : editingId ? 'Update Staff Member' : 'Add Staff Member'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        <div className="p-4 border-b border-border">
          <div className="relative">
            <span className="absolute inset-y-0 left-3 flex items-center text-muted-foreground">
              <Search className="h-4 w-4" />
            </span>
            <Input
              placeholder="Search staff by name, designation, qualification, reg no, role, mobile, email..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9 pr-8"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute inset-y-0 right-3 flex items-center text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {!users ? (
          <Spinner label="Loading staff users..." />
        ) : filteredUsers.length === 0 ? (
          <EmptyState message="No staff users found matching your search" />
        ) : (
          <>
            <Table headers={['Staff Member', 'Role & Designation', 'Qualification', 'Registration No', 'Contact Details', 'Status', 'Actions']}>
              {filteredUsers.slice((page - 1) * 10, page * 10).map((u) => (
                <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground text-sm">{u.full_name}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground text-xs">
                      {u.designation || u.role_display_name || u.role_name}
                    </div>
                    <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                      {u.role_display_name || u.role_name}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-semibold text-foreground">{u.qualification || '—'}</span>
                  </td>
                  <td className="px-4 py-3">
                    {u.registration_no ? (
                      <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 rounded border border-emerald-200/50">
                        {u.registration_no}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-medium text-foreground">{u.mobile}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={u.is_active ? 'green' : 'red'}>{u.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center gap-2 justify-end">
                      {(isSuperAdmin || u.role_name !== 'SUPER_ADMIN') && (
                        <Can permission="user.update">
                          <button
                            type="button"
                            onClick={() => startEdit(u)}
                            title="Edit Staff Member"
                            aria-label="Edit"
                            className="w-8 h-8 rounded-lg bg-emerald-100/90 hover:bg-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50 shadow-xs active:scale-95"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </Can>
                      )}
                      {u.role_name !== 'SUPER_ADMIN' && (
                        <Can permission="user.delete">
                          <button
                            type="button"
                            onClick={() => remove(u.id)}
                            title={u.is_active ? 'Deactivate Staff Login' : 'Reactivate Staff Login'}
                            aria-label="Deactivate"
                            className="w-8 h-8 rounded-lg bg-rose-100/90 hover:bg-rose-200 text-rose-500 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-400 flex items-center justify-center transition-colors cursor-pointer border border-rose-200/70 dark:border-rose-800/50 shadow-xs active:scale-95"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </Can>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted/10">
              <span className="text-xs text-muted-foreground font-medium">
                Showing {(page - 1) * 10 + 1} to {Math.min(page * 10, filteredUsers.length)} of {filteredUsers.length} staff members
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setPage((p) => Math.min(Math.ceil(filteredUsers.length / 10), p + 1))}
                  disabled={page === Math.ceil(filteredUsers.length / 10)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
