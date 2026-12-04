import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Button, Input, Select, Textarea, Field } from '../../components/ui'
import { ArrowLeft, FolderPlus } from 'lucide-react'
import { toast } from 'sonner'

export default function DepartmentNew() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    name: '',
    code: '',
    type: 'Clinical',
    room_no: '',
    description: '',
    default_fee: '0',
    is_active: true,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const nameUpper = form.name.trim().toUpperCase()
      await api.post('/departments', {
        name: nameUpper,
        code: form.code.trim().toUpperCase() || undefined,
        type: form.type,
        room_no: form.room_no.trim(),
        description: form.description.trim(),
        default_fee: Number(form.default_fee) || 0,
        is_active: form.is_active,
      })

      toast.success(`Department "${nameUpper}" created successfully!`)
      navigate('/admin/departments')
    } catch (err) {
      setError(errorMessage(err, 'Failed to create department'))
      toast.error('Failed to create department')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-12">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span>/</span>
            <Link to="/admin/departments" className="hover:text-primary transition-colors">Departments</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">Add Department</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <FolderPlus className="h-6 w-6 text-primary" />
            Add Hospital Department
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Configure new specialty Ayurvedic wing and clinical category.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/admin/departments')}
          className="group self-start sm:self-auto inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary active:scale-[0.98] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
          <span>Back to Departments</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive font-medium flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field label="Department Name *" hint="e.g. KAYACHIKITSA, PANCHAKARMA, SHALYA">
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value.toUpperCase() })}
                placeholder="e.g. KAYACHIKITSA"
                className="uppercase font-semibold tracking-wide"
              />
            </Field>

            <Field label="Department Code" hint="Unique short code (auto-generated if blank)">
              <Input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="e.g. KAYACHIK"
                maxLength={20}
              />
            </Field>

            <Field label="Operational Wing Type *">
              <Select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="Clinical">Clinical Medical Specialty</option>
                <option value="OPD">Outpatient Consultation (OPD)</option>
                <option value="Procedure">Panchakarma & Procedures</option>
                <option value="Wellness">Wellness & Longevity</option>
                <option value="Pharmacy">In-house Pharmacy & Store</option>
                <option value="Emergency">24×7 Casualty & Emergency</option>
              </Select>
            </Field>

            <Field label="Room Number" hint="OPD / consultation room shown on token slips">
              <Input
                value={form.room_no}
                onChange={(e) => setForm({ ...form, room_no: e.target.value })}
                placeholder="e.g. Room No. 01 (Ground Floor)"
                maxLength={100}
              />
            </Field>

            <div className="md:col-span-2">
              <Field label="Description" hint="Clinical scope and patient services offered">
                <Textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Overview of treatments, conditions handled, and specialized clinical facilities..."
                />
              </Field>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <input
                type="checkbox"
                id="dept_active"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
              />
              <label htmlFor="dept_active" className="text-sm font-semibold text-foreground cursor-pointer">
                Department Active & Accepting Patient Registrations
              </label>
            </div>
          </div>
        </Card>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/admin/departments')}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading} className="px-6 py-2.5 font-semibold">
            {loading ? 'Creating Department...' : 'Save Department'}
          </Button>
        </div>
      </form>
    </div>
  )
}
