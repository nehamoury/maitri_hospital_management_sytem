import { useEffect, useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input } from '../../components/ui'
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

export default function Doctors() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [doctors, setDoctors] = useState<Doctor[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  // Redirect legacy query parameters if any link uses ?action=add or ?edit=...
  useEffect(() => {
    const action = searchParams.get('action')
    if (action === 'add') {
      navigate('/admin/doctors/new', { replace: true })
      return
    }
    const editId = searchParams.get('edit')
    if (editId) {
      navigate(`/admin/doctors/${editId}/edit`, { replace: true })
    }
  }, [searchParams, navigate])

  const load = () => {
    api
      .get<{ data: Doctor[] }>('/doctors')
      .then((res) => setDoctors(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load doctors')))
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [query])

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
        subtitle="Manage hospital practitioners, designations, registrations, specializations, and login credentials."
        action={
          <Can permission="doctor.create">
            <Link to="/admin/doctors/new">
              <Button className="font-semibold shadow-xs">
                <UserPlus className="h-4 w-4 mr-1.5" />
                Add Doctor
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
            <Table
              headers={[
                'Doctor Profile',
                'Contact',
                'Designation / Reg No',
                'Department & Specialization',
                'Qualification',
                'Status',
                'Actions',
              ]}
            >
              {filteredDoctors.slice((page - 1) * 10, page * 10).map((d) => (
                <tr
                  key={d.id}
                  onClick={() => navigate(`/admin/doctors/${d.id}`)}
                  className="hover:bg-muted/40 transition-colors cursor-pointer group"
                >
                  <td className="pl-4 pr-2.5 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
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
                            className="h-9 w-9 rounded-full object-cover border border-border shrink-0 shadow-2xs"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs border border-primary/20 shrink-0 shadow-2xs">
                            {d.full_name
                              .split(' ')
                              .filter(Boolean)
                              .map((n) => n[0])
                              .join('')
                              .toUpperCase() || 'DR'}
                          </div>
                        )}
                      </Link>
                      <div>
                        <Link
                          to={`/admin/doctors/${d.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-semibold text-foreground hover:text-primary hover:underline transition-colors block text-sm"
                        >
                          {d.full_name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground font-normal">{d.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    {d.mobile ? (
                      <a
                        href={`tel:${d.mobile}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors font-mono py-1 px-2 rounded-lg bg-slate-100/80 hover:bg-slate-200/80 dark:bg-slate-800/60 dark:hover:bg-slate-700/60 border border-slate-200/60 dark:border-slate-700/50"
                        title="Call doctor"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{d.mobile}</span>
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">—</span>
                    )}
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <div className="font-semibold text-foreground text-xs">{d.designation || 'Specialist'}</div>
                    {d.registration_no ? (
                      <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-mono font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 rounded border border-emerald-200/60">
                        {d.registration_no}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-2.5 py-3 max-w-[195px]">
                    {d.department_name && (
                      <span
                        className="inline-block max-w-full truncate px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 text-[10px] font-semibold tracking-wide"
                        title={d.department_name.toUpperCase()}
                      >
                        {d.department_name.toUpperCase()}
                      </span>
                    )}
                    {d.specialization && (
                      <p
                        className="mt-0.5 text-xs text-muted-foreground truncate"
                        title={d.specialization}
                      >
                        {d.specialization}
                      </p>
                    )}
                  </td>
                  <td className="px-2.5 py-3 max-w-[140px]">
                    <span
                      className="block text-xs font-medium text-foreground truncate"
                      title={d.qualification || undefined}
                    >
                      {d.qualification || '—'}
                    </span>
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap">
                    <Badge color={d.is_active ? 'green' : 'red'}>{d.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                  </td>
                  <td className="pl-2.5 pr-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <Link
                        to={`/admin/doctors/${d.id}`}
                        title="View Doctor Details"
                        aria-label="View Details"
                        className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg bg-blue-100/90 hover:bg-blue-200 text-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-400 flex items-center justify-center transition-colors cursor-pointer border border-blue-200/70 dark:border-blue-800/50 shadow-xs active:scale-95"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Link>
                      <Can permission="doctor.update">
                        <Link
                          to={`/admin/doctors/${d.id}/edit`}
                          title="Edit Doctor"
                          aria-label="Edit"
                          className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg bg-emerald-100/90 hover:bg-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50 shadow-xs active:scale-95"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Link>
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
                          className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg bg-rose-100/90 hover:bg-rose-200 text-rose-500 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-400 flex items-center justify-center transition-colors cursor-pointer border border-rose-200/70 dark:border-rose-800/50 shadow-xs active:scale-95"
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
                Showing {(page - 1) * 10 + 1} to {Math.min(page * 10, filteredDoctors.length)} of{' '}
                {filteredDoctors.length} doctors
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setPage((p) => Math.min(Math.ceil(filteredDoctors.length / 10), p + 1))}
                  disabled={page === Math.ceil(filteredDoctors.length / 10)}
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
