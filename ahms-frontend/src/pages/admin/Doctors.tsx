import { useEffect, useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'
import { Search, Trash2, Eye, X, Pencil, UserPlus, Phone } from 'lucide-react'

interface Doctor {
  id: string
  full_name: string
  email: string
  mobile: string
  department_id: string
  department_name: string
  specialization: string
  qualification: string
  designation?: string
  registration_no?: string
  experience_years: number
  consultation_fee: number
  image_url: string
  is_active: boolean
}

interface Department {
  id: string
  name: string
}

export default function Doctors() {
  const navigate = useNavigate()
  const [doctors, setDoctors] = useState<Doctor[] | null>(null)
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingDoc, setViewingDoc] = useState<Doctor | null>(null)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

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
    } catch (err) {
      setError(errorMessage(err, 'Doctor image upload failed'))
    } finally {
      setUploading(false)
    }
  }
  
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    mobile: '',
    password: '',
    department_id: '',
    specialization: '',
    qualification: '',
    designation: '',
    registration_no: '',
    experience_years: '',
    consultation_fee: '',
    image_url: '',
    is_active: true
  })

  const load = () => {
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((res) => setDoctors(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load doctors')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Department[] }>('/departments').then((res) => setDepartments(res.data.data)).catch(() => {})
  }, [])

  const getDoctorPriority = (d: Doctor): number => {
    const des = (d.designation || '').toLowerCase()
    if (des.includes('principal') || des.includes('superintendent') || des.includes('ms')) return 1
    if (des.includes('specialist') || des.includes('professor') || des.includes('h.o.d') || des.includes('hod')) return 2
    if (des.includes('d.m.s') || des.includes('reader')) return 3
    if (des.includes('mo') || des.includes('medical officer')) return 4
    return 5
  }

  const sortedDoctors = [...(doctors || [])].sort((a, b) => {
    const pA = getDoctorPriority(a)
    const pB = getDoctorPriority(b)
    if (pA !== pB) return pA - pB
    return (a.full_name || '').localeCompare(b.full_name || '')
  })

  const filteredDoctors = sortedDoctors.filter((d) => {
    const term = query.toLowerCase()
    return (
      d.full_name.toLowerCase().includes(term) ||
      d.email.toLowerCase().includes(term) ||
      d.mobile.toLowerCase().includes(term) ||
      d.department_name.toLowerCase().includes(term) ||
      d.specialization.toLowerCase().includes(term) ||
      (d.designation && d.designation.toLowerCase().includes(term)) ||
      (d.registration_no && d.registration_no.toLowerCase().includes(term)) ||
      (d.qualification && d.qualification.toLowerCase().includes(term))
    )
  })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      if (editingId) {
        await api.put(`/doctors/${editingId}`, {
          full_name: form.full_name,
          mobile: form.mobile,
          department_id: form.department_id,
          specialization: form.specialization,
          qualification: form.qualification,
          designation: form.designation,
          registration_no: form.registration_no,
          experience_years: Number(form.experience_years) || 0,
          consultation_fee: Number(form.consultation_fee) || 0,
          image_url: form.image_url,
          is_active: form.is_active
        })
      } else {
        await api.post('/doctors', {
          ...form,
          experience_years: Number(form.experience_years) || 0,
          consultation_fee: Number(form.consultation_fee) || 0,
        })
      }
      setShowForm(false)
      setEditingId(null)
      setForm({ full_name: '', email: '', mobile: '', password: '', department_id: '', specialization: '', qualification: '', designation: '', registration_no: '', experience_years: '', consultation_fee: '', image_url: '', is_active: true })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save doctor details'))
    } finally {
      setLoading(false)
    }
  }

  const startEdit = (d: Doctor) => {
    setEditingId(d.id)
    setForm({
      full_name: d.full_name,
      email: d.email,
      mobile: d.mobile,
      password: '',
      department_id: d.department_id,
      specialization: d.specialization,
      qualification: d.qualification,
      designation: d.designation || '',
      registration_no: d.registration_no || '',
      experience_years: String(d.experience_years),
      consultation_fee: String(d.consultation_fee),
      image_url: d.image_url || '',
      is_active: d.is_active
    })
    setShowForm(true)
    setViewingDoc(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remove = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this doctor profile?')) return
    setError('')
    try {
      await api.delete(`/doctors/${id}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete doctor. They may have existing appointments.'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctors Master"
        subtitle="Manage hospital practitioners, designations, registrations, specializations, login credentials, and fees."
        action={
          <Can permission="doctor.create">
            <Link to="/admin/doctors/new">
              <Button className="font-semibold shadow-xs">
                <UserPlus className="h-4 w-4 mr-1.5" />
                + Add Doctor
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

      {viewingDoc && (
        <Card className="mb-6 max-w-xl animate-in fade-in slide-in-from-top-2 duration-150 border-primary/20">
          <CardHeader 
            title="Practitioner Profile" 
            action={
              <Button variant="ghost" onClick={() => setViewingDoc(null)}>
                Close Details
              </Button>
            } 
          />
          <div className="p-6 space-y-4 text-sm text-foreground">
            <div className="flex items-center gap-4 py-2 border-b border-border">
              {viewingDoc.image_url ? (
                <img
                  src={viewingDoc.image_url}
                  alt={viewingDoc.full_name}
                  className="h-16 w-16 rounded-full object-cover border border-border ring-2 ring-primary/10 shrink-0"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg border border-primary/20 shrink-0">
                  {viewingDoc.full_name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase() || 'DR'}
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Profile Avatar</p>
                <p className="text-xs break-all font-mono text-muted-foreground mt-0.5">{viewingDoc.image_url || 'Default System Initials'}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Full Name</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.full_name}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Designation</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.designation || 'Specialist'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Registration Number</p>
                <p className="font-mono font-semibold text-primary mt-0.5">{viewingDoc.registration_no || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Department</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.department_name}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Specialization</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.specialization}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Qualification</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.qualification || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Experience</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.experience_years} Years</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Consultation Fee</p>
                <p className="font-semibold text-foreground mt-0.5">₹{viewingDoc.consultation_fee.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Mobile Number</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.mobile}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Email Address</p>
                <p className="font-semibold text-foreground mt-0.5">{viewingDoc.email}</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {showForm && (
        <Card className="mb-6 max-w-2xl animate-in fade-in slide-in-from-top-2 duration-150">
          <CardHeader title={editingId ? 'Edit Doctor Profile' : 'Register New Doctor'} />
          <form onSubmit={save} className="grid gap-4 p-6 sm:grid-cols-2">
            <Field label="Full Name *">
              <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
            </Field>
            {!editingId && (
              <>
                <Field label="Email Address *">
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </Field>
                <Field label="Login Password *" hint="Minimum 8 characters — used for portal login">
                  <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
                </Field>
              </>
            )}
            <Field label="Mobile Number *">
              <Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} required />
            </Field>
            <Field label="Department *">
              <Select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} required>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Designation" hint="e.g. Principal/MS, Specialist, MO, DMS">
              <Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="Principal/MS, Specialist, MO..." />
            </Field>
            <Field label="Registration No." hint="State Ayurvedic Council Reg. No.">
              <Input value={form.registration_no} onChange={(e) => setForm({ ...form, registration_no: e.target.value })} placeholder="CG05030AYURVEDA" />
            </Field>
            <Field label="Specialization *">
              <Input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} required placeholder="Kayachikitsa, Shalya Tantra..." />
            </Field>
            <Field label="Qualification">
              <Input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} placeholder="B.A.M.S., M.D., M.S., Ph.D." />
            </Field>
            <Field label="Experience (Years)">
              <Input type="number" min={0} value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: e.target.value })} />
            </Field>
            <Field label="Consultation Fee (₹)" hint="Leave 0 to inherit department default">
              <Input type="number" min={0} value={form.consultation_fee} onChange={(e) => setForm({ ...form, consultation_fee: e.target.value })} />
            </Field>
            {editingId && (
              <Field label="Practitioner Status">
                <Select
                  value={form.is_active ? 'true' : 'false'}
                  onChange={(e) => setForm({ ...form, is_active: e.target.value === 'true' })}
                >
                  <option value="true">ACTIVE</option>
                  <option value="false">INACTIVE</option>
                </Select>
              </Field>
            )}
            
            <div className="sm:col-span-2 grid sm:grid-cols-3 gap-6 items-center bg-muted/20 p-4 rounded-xl border border-border">
              <div className="sm:col-span-2 space-y-4">
                <Field label="Upload Doctor Profile Photo" hint="Choose an image file (max 2MB)">
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) uploadPhoto(file)
                    }}
                    className="w-full text-xs text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-muted file:text-foreground hover:file:bg-muted/70 cursor-pointer"
                  />
                  {uploading && <p className="text-xs text-primary animate-pulse">Uploading photo...</p>}
                </Field>
                <div className="relative flex py-2 items-center">
                  <div className="flex-grow border-t border-border"></div>
                  <span className="flex-shrink mx-4 text-xs font-semibold text-muted-foreground">OR</span>
                  <div className="flex-grow border-t border-border"></div>
                </div>
                <Field label="Image URL Source" hint="Paste direct web avatar link">
                  <Input 
                    type="text" 
                    value={form.image_url} 
                    onChange={(e) => setForm({ ...form, image_url: e.target.value })} 
                    placeholder="https://example.com/avatar.jpg"
                  />
                </Field>
              </div>
              <div className="flex flex-col items-center justify-center pt-2">
                <span className="text-xs font-semibold text-muted-foreground mb-2">Live Avatar</span>
                {form.image_url ? (
                  <img
                    src={form.image_url}
                    alt="Preview"
                    className="h-20 w-20 rounded-full object-cover border border-border"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="h-20 w-20 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg border border-primary/20">
                    {form.full_name ? form.full_name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase() : 'DR'}
                  </div>
                )}
              </div>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-border mt-2 flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? 'Saving...' : editingId ? 'Update Profile' : 'Register Doctor'}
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
              placeholder="Search doctors by name, designation, reg no, department, specialization, mobile..."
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
        {!doctors ? (
          <Spinner label="Loading practitioner registry..." />
        ) : filteredDoctors.length === 0 ? (
          <EmptyState message="No doctors found matching queries" />
        ) : (
          <>
            <Table headers={['Doctor Profile', 'Contact Number', 'Designation / Reg No', 'Department', 'Specialization', 'Qualification', 'Status', 'Actions']}>
              {filteredDoctors.slice((page - 1) * 10, page * 10).map((d) => (
                <tr
                  key={d.id}
                  onClick={() => navigate(`/admin/doctors/${d.id}`)}
                  className="hover:bg-muted/40 transition-colors cursor-pointer group"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/admin/doctors/${d.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 group-hover:opacity-85 transition-opacity"
                        title="View Doctor Profile"
                      >
                        {d.image_url ? (
                          <img
                            src={d.image_url}
                            alt={d.full_name}
                            className="h-10 w-10 rounded-full object-cover border border-border shrink-0 shadow-2xs"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm border border-primary/20 shrink-0 shadow-2xs">
                            {d.full_name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase() || 'DR'}
                          </div>
                        )}
                      </Link>
                      <div>
                        <Link
                          to={`/admin/doctors/${d.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-bold text-foreground hover:text-primary hover:underline transition-colors block text-sm"
                        >
                          {d.full_name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground font-normal">{d.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {d.mobile ? (
                      <a
                        href={`tel:${d.mobile}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground hover:text-primary transition-colors font-mono py-1 px-2.5 rounded-lg bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/60 dark:hover:bg-slate-700/60 border border-slate-200/60 dark:border-slate-700/50"
                        title="Call doctor"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{d.mobile}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground text-xs">{d.designation || 'Specialist'}</div>
                    {d.registration_no ? (
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 text-[10px] font-mono font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 rounded border border-emerald-200/50">
                        {d.registration_no}
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs font-medium">{d.department_name}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">{d.specialization}</td>
                  <td className="px-4 py-3 text-foreground text-xs font-semibold">{d.qualification || '—'}</td>
                  <td className="px-4 py-3">
                    <Badge color={d.is_active ? 'green' : 'red'}>{d.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5 justify-end">
                      <Link
                        to={`/admin/doctors/${d.id}`}
                        title="View Doctor Details"
                        aria-label="View Details"
                        className="w-8 h-8 rounded-lg bg-blue-100/90 hover:bg-blue-200 text-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-400 flex items-center justify-center transition-colors cursor-pointer border border-blue-200/70 dark:border-blue-800/50 shadow-xs active:scale-95"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <Can permission="doctor.update">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            startEdit(d)
                          }}
                          title="Edit Doctor"
                          aria-label="Edit"
                          className="w-8 h-8 rounded-lg bg-emerald-100/90 hover:bg-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50 shadow-xs active:scale-95"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </Can>
                      <Can permission="doctor.delete">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            remove(d.id)
                          }}
                          title="Delete Doctor"
                          aria-label="Delete"
                          className="w-8 h-8 rounded-lg bg-rose-100/90 hover:bg-rose-200 text-rose-500 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-400 flex items-center justify-center transition-colors cursor-pointer border border-rose-200/70 dark:border-rose-800/50 shadow-xs active:scale-95"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </Can>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted/10">
              <span className="text-xs text-muted-foreground font-medium">
                Showing {(page - 1) * 10 + 1} to {Math.min(page * 10, filteredDoctors.length)} of {filteredDoctors.length} doctors
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                  Previous
                </Button>
                <Button variant="secondary" onClick={() => setPage(p => Math.min(Math.ceil(filteredDoctors.length / 10), p + 1))} disabled={page === Math.ceil(filteredDoctors.length / 10)}>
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
