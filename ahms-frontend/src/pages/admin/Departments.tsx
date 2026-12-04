import { useEffect, useState, useMemo } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'
import { Search, Plus, Trash2, Edit, Eye, X, Building2 } from 'lucide-react'
import { cn } from '../../lib/utils'

interface Department {
  id: string
  code: string
  name: string
  type: string
  room_no?: string
  description: string
  default_fee: number
  is_active: boolean
  created_at: string
}

interface Doctor {
  id: string
  full_name: string
  department_id: string
}

const DEPARTMENT_TYPES = ['OPD', 'Procedure', 'Wellness', 'Clinical', 'Pharmacy', 'Emergency']

export default function Departments() {
  const [departments, setDepartments] = useState<Department[] | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')

  // Form Fields
  const [formName, setFormName] = useState('')
  const [formCode, setFormCode] = useState('')
  const [formType, setFormType] = useState('OPD')
  const [formRoomNo, setFormRoomNo] = useState('')
  const [formFee, setFormFee] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formIsActive, setFormIsActive] = useState(true)

  const load = () => {
    api
      .get<{ data: Department[] }>('/departments')
      .then((res) => setDepartments(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load departments')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Doctor[] }>('/doctors').then((res) => setDoctors(res.data.data || [])).catch(() => {})
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const payload = {
        name: formName.trim().toUpperCase(),
        code: formCode.trim().toUpperCase(),
        type: formType,
        room_no: formRoomNo.trim(),
        description: formDescription,
        default_fee: Number(formFee || 0),
      }

      if (editingId) {
        await api.put(`/departments/${editingId}`, { ...payload, is_active: formIsActive })
      } else {
        await api.post('/departments', payload)
      }
      setShowForm(false)
      setEditingId(null)
      resetForm()
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save department'))
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormName('')
    setFormCode('')
    setFormType('OPD')
    setFormRoomNo('')
    setFormFee('')
    setFormDescription('')
    setFormIsActive(true)
  }

  const startEdit = (d: Department) => {
    setEditingId(d.id)
    setFormName(d.name)
    setFormCode(d.code || '')
    setFormType(d.type || 'Clinical')
    setFormRoomNo(d.room_no || '')
    setFormFee(d.default_fee ? String(d.default_fee) : '')
    setFormDescription(d.description || '')
    setFormIsActive(d.is_active)
    setShowForm(true)
  }

  const remove = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this department?')) return
    setError('')
    try {
      await api.delete(`/departments/${id}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete department. It may be linked to existing doctors.'))
    }
  }

  const processedDepartments = useMemo(() => {
    if (!departments) return []
    return departments.map((d) => {
      const assignedDocs = doctors.filter(doc => doc.department_id === d.id)
      return {
        ...d,
        doctorCount: assignedDocs.length,
      }
    }).filter(d => {
      const matchSearch = searchQuery === '' ||
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.code || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.type.toLowerCase().includes(searchQuery.toLowerCase())

      const matchStatus = statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && d.is_active) ||
        (statusFilter === 'INACTIVE' && !d.is_active)

      return matchSearch && matchStatus
    })
  }, [departments, doctors, searchQuery, statusFilter])

  const navigate = useNavigate()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments Master"
        subtitle="Configure hospital specialty clinics, consultation pricing, and operational types."
        action={
          <Can permission="department.create">
            <Link to="/admin/departments/new">
              <Button className="flex items-center gap-2 shadow-xs font-semibold">
                <Plus className="h-4 w-4" />
                Add Department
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

      {/* Edit / Create Modal Popup Dialog */}
      {showForm && (
        <div role="dialog" aria-modal="true" aria-label={editingId ? 'Edit Department Record' : 'Create Hospital Department'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4.5 bg-muted/20">
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  {editingId ? 'Edit Department Record' : 'Create Hospital Department'}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {editingId ? 'Modify department settings, type classification and operational status.' : 'Register a new specialty clinical department.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditingId(null); }}
                className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={save} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Department Name *">
                  <Input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value.toUpperCase())}
                    required
                    placeholder="e.g. PANCHAKARMA"
                    className="uppercase font-semibold tracking-wide"
                  />
                </Field>
                <Field label="Department Code (Auto-generated)">
                  <Input
                    value={formCode}
                    disabled
                    className="bg-muted/50 cursor-not-allowed text-xs font-medium font-mono"
                  />
                </Field>
                <Field label="Department Type *">
                  <Select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    required
                  >
                    {DEPARTMENT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </Select>
                </Field>
                {editingId ? (
                  <Field label="Operational Status">
                    <Select
                      value={formIsActive ? 'true' : 'false'}
                      onChange={(e) => setFormIsActive(e.target.value === 'true')}
                    >
                      <option value="true">ACTIVE</option>
                      <option value="false">INACTIVE</option>
                    </Select>
                  </Field>
                ) : (
                  <Field label="Room Number">
                    <Input
                      value={formRoomNo}
                      onChange={(e) => setFormRoomNo(e.target.value)}
                      placeholder="e.g. Room No. 01"
                    />
                  </Field>
                )}
              </div>

              {editingId && (
                <Field label="Room Number">
                  <Input
                    value={formRoomNo}
                    onChange={(e) => setFormRoomNo(e.target.value)}
                    placeholder="e.g. Room No. 01 (Ground Floor)"
                  />
                </Field>
              )}

              <Field label="Brief Description">
                <Input
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="e.g. Traditional Ayurvedic detoxification treatments and therapies."
                />
              </Field>

              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => { setShowForm(false); setEditingId(null); }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={loading} className="px-5">
                  {loading ? 'Saving...' : editingId ? 'Update Department' : 'Create Department'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filter and Search controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between bg-muted/20 border border-border p-4 rounded-2xl">
        <div className="w-full sm:max-w-sm relative">
          <span className="absolute inset-y-0 left-3 flex items-center text-muted-foreground">
            <Search className="h-4 w-4" />
          </span>
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search department name, code, type..."
            className="pl-9 pr-8"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-3 flex items-center text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex gap-1.5 bg-muted/50 p-1 rounded-xl border border-border shrink-0">
          {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                'px-4 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer',
                statusFilter === status
                  ? 'bg-card text-foreground shadow border border-border'
                  : 'text-muted-foreground hover:text-foreground border border-transparent'
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Department List Table */}
      <Card>
        {!departments ? (
          <Spinner label="Loading departments inventory..." />
        ) : processedDepartments.length === 0 ? (
          <EmptyState message="No departments registered" />
        ) : (
          <Table headers={['Code', 'Name', 'Type', 'Room No.', 'Practitioners', 'Status', '']}>
            {processedDepartments.map((d) => (
              <tr key={d.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-sm font-semibold text-primary">
                  {d.code || '—'}
                </td>
                <td className="px-4 py-3 font-semibold text-foreground text-sm uppercase tracking-wide">{d.name.toUpperCase()}</td>
                <td className="px-4 py-3 text-muted-foreground text-sm">{d.type || '—'}</td>
                <td className="px-4 py-3 text-sm text-foreground">{d.room_no || '—'}</td>
                <td className="px-4 py-3 text-foreground font-medium text-sm">{d.doctorCount}</td>
                <td className="px-4 py-3">
                  <Badge color={d.is_active ? 'green' : 'red'}>{d.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex gap-1.5 justify-end">
                    <button onClick={() => navigate(`/admin/departments/${d.id}`)} aria-label={`View ${d.name} details`} className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-xs font-bold text-primary hover:bg-muted cursor-pointer" title="View details">
                      <Eye className="h-4.5 w-4.5" />
                    </button>
                    <Can permission="department.update">
                      <button onClick={() => startEdit(d)} aria-label={`Edit ${d.name}`} className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-xs font-bold text-primary hover:bg-muted cursor-pointer" title="Edit department">
                        <Edit className="h-4.5 w-4.5" />
                      </button>
                    </Can>
                    <Can permission="department.delete">
                      <button onClick={() => remove(d.id)} aria-label={`Delete ${d.name}`} className="min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-lg text-xs font-bold text-destructive hover:bg-destructive/10 cursor-pointer" title="Delete department">
                        <Trash2 className="h-4.5 w-4.5" />
                      </button>
                    </Can>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  )
}
