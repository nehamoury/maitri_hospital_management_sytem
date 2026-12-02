import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../../lib/api'
import { Can } from '../../../lib/can'
import { Card, CardHeader, Badge, EmptyState, Spinner, Button, Input, Select, Field, Textarea } from '../../../components/ui'
import { Upload } from 'lucide-react'

interface MedOrder {
  id: string
  medicine_name: string
  formulation: string
  dosage: string
  route: string
  frequency: string
  duration: string
  scheduled_times: string[]
  quantity: number
  issued_qty: number
  remaining_qty: number
  instructions: string
  anupana: string
  is_prn: boolean
  prn_indication: string
  status: string
  version: number
  verified_by?: string
  verified_at?: string
  discontinue_reason?: string
  doctor_name: string
  created_at: string
  source_document_id?: string
}

interface RxDoc {
  id: string
  file_name: string
  verification_status: string
  uploaded_by: string
  uploaded_at: string
  transcribed_by?: string
  transcribed_at?: string
  clarification_required: boolean
  clarification_notes?: string
}

const STATUS_COLOR: Record<string, 'green' | 'blue' | 'amber' | 'red' | 'slate' | 'purple'> = {
  DRAFT: 'slate',
  PENDING_VERIFICATION: 'amber',
  ACTIVE: 'green',
  PARTIALLY_ISSUED: 'blue',
  ISSUED: 'green',
  ON_HOLD: 'amber',
  DISCONTINUED: 'red',
  CANCELLED: 'slate',
  COMPLETED: 'green',
}

export default function MedicationOrdersPanel({ admissionId }: { admissionId: string }) {
  const [orders, setOrders] = useState<MedOrder[]>([])
  const [docs, setDocs] = useState<RxDoc[]>([])
  const [medicines, setMedicines] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    medicine_name: '',
    medicine_id: '',
    formulation: '',
    dosage: '',
    route: 'Oral',
    frequency: '',
    duration: '',
    scheduled_times: '',
    quantity: '',
    dose_quantity: '1',
    dose_unit: '',
    instructions: '',
    anupana: '',
    is_prn: false,
    prn_indication: '',
    max_daily_dose: '',
    source_document_id: '',
  })
  const [discontinueId, setDiscontinueId] = useState<string | null>(null)
  const [discontinueReason, setDiscontinueReason] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [o, d, m] = await Promise.all([
        api.get(`/ipd/admissions/${admissionId}/medication-orders`),
        api.get(`/ipd/admissions/${admissionId}/prescription-documents`),
        api.get('/medicines').catch(() => null),
      ])
      setOrders((o.data?.data ?? []) as MedOrder[])
      setDocs((d.data?.data ?? []) as RxDoc[])
      setMedicines((m?.data?.data ?? []) as { id: string; name: string }[])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load medication orders'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [admissionId])

  const createOrder = async () => {
    if (!form.medicine_name.trim() || !form.quantity) return
    const rawTimes = form.scheduled_times.split(',').map((s) => s.trim()).filter(Boolean)
    const normalizedTimes: string[] = []
    for (const t of rawTimes) {
      const m = t.match(/^(\d{1,2}):(\d{2})$/)
      if (!m) {
        setError(`Invalid scheduled time "${t}". Use 24-hour HH:MM format, e.g. 08:00, 14:00, 20:00.`)
        return
      }
      const hh = Number(m[1])
      const mm = Number(m[2])
      if (hh > 23 || mm > 59) {
        setError(`Invalid scheduled time "${t}". Hours must be 00-23 and minutes 00-59.`)
        return
      }
      normalizedTimes.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`)
    }
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const medId = form.medicine_id.trim()
    const docId = form.source_document_id.trim()
    setSubmitting(true)
    setError('')
    try {
      const payload = {
        medicine_name: form.medicine_name.trim(),
        medicine_id: uuidRe.test(medId) ? medId : undefined,
        formulation: form.formulation.trim() || undefined,
        dosage: form.dosage.trim(),
        route: form.route,
        frequency: form.frequency.trim(),
        duration: form.duration.trim(),
        scheduled_times: normalizedTimes.length > 0 ? normalizedTimes : undefined,
        quantity: Number(form.quantity),
        dose_quantity: Number(form.dose_quantity) || 1,
        dose_unit: form.dose_unit.trim() || undefined,
        instructions: form.instructions.trim(),
        anupana: form.anupana.trim(),
        is_prn: form.is_prn,
        prn_indication: form.prn_indication.trim(),
        max_daily_dose: form.max_daily_dose.trim(),
        source_document_id: uuidRe.test(docId) ? docId : undefined,
      }
      await api.post(`/ipd/admissions/${admissionId}/medication-orders`, payload)
      setShowForm(false)
      setForm({ medicine_name: '', medicine_id: '', formulation: '', dosage: '', route: 'Oral', frequency: '', duration: '', scheduled_times: '', quantity: '', dose_quantity: '1', dose_unit: '', instructions: '', anupana: '', is_prn: false, prn_indication: '', max_daily_dose: '', source_document_id: '' })
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to create order'))
    } finally {
      setSubmitting(false)
    }
  }

  const verifyOrder = async (id: string) => {
    try {
      await api.post(`/ipd/medication-orders/${id}/verify`, {})
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to verify order'))
    }
  }

  const discontinue = async () => {
    if (!discontinueId || !discontinueReason.trim()) return
    try {
      await api.post(`/ipd/medication-orders/${discontinueId}/discontinue`, { reason: discontinueReason.trim() })
      setDiscontinueId(null)
      setDiscontinueReason('')
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to discontinue order'))
    }
  }

  const uploadPrescription = async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('doc_type', 'HANDWRITTEN_PRESCRIPTION')
    try {
      await api.post(`/ipd/admissions/${admissionId}/prescription-documents`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      setShowUpload(false)
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to upload prescription'))
    }
  }

  const verifyDoc = async (id: string) => {
    try {
      await api.post(`/ipd/prescription-documents/${id}/verify`, {})
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to verify document'))
    }
  }

  if (loading) return <Spinner label="Loading medication orders..." />

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <Card>
        <CardHeader title="Medication Orders" subtitle="Doctor's structured medicine orders (verified orders go to pharmacy)"
          action={
            <div className="flex flex-wrap gap-2">
              <Can permission="ipd.medication.upload"><Button variant="secondary" onClick={() => setShowUpload((v) => !v)}>{showUpload ? 'Close' : 'Upload Prescription'}</Button></Can>
              <Can permission="ipd.medication.order"><Button onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : '+ New Order'}</Button></Can>
            </div>
          } />
        {showUpload && (
          <div className="mx-5 mt-4 mb-2">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-teal-300/80 bg-teal-50/30 px-4 py-6 text-center transition-colors hover:border-teal-500 hover:bg-teal-50/60 dark:border-teal-800/60 dark:bg-teal-950/20 dark:hover:border-teal-600">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-300">
                <Upload className="h-5 w-5" />
              </div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Upload Handwritten Prescription / Parchi
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Click to browse JPG, PNG, or PDF
              </div>
              <input
                type="file"
                className="sr-only"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void uploadPrescription(f)
                  e.target.value = ''
                }}
              />
            </label>
          </div>
        )}
        {showForm && (
          <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-4 md:grid-cols-2">
            <Field label="Medicine Name *"><Input value={form.medicine_name} onChange={(e) => setForm({ ...form, medicine_name: e.target.value })} placeholder="e.g. Ashwagandharishta" /></Field>
            <Field label="Pharmacy Medicine (optional)">
              <Select
                value={form.medicine_id}
                onChange={(e) => {
                  const id = e.target.value
                  const med = medicines.find((m) => m.id === id)
                  setForm({ ...form, medicine_id: id, medicine_name: med ? med.name : form.medicine_name })
                }}
              >
                <option value="">Custom / Outside medicine</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Formulation"><Input value={form.formulation} onChange={(e) => setForm({ ...form, formulation: e.target.value })} /></Field>
            <Field label="Dosage"><Input value={form.dosage} onChange={(e) => setForm({ ...form, dosage: e.target.value })} /></Field>
            <Field label="Route"><Select value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })}><option>Oral</option><option>Topical</option><option>Injection</option><option>Inhalation</option><option>Rectal</option></Select></Field>
            <Field label="Frequency"><Input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} placeholder="Twice daily" /></Field>
            <Field label="Duration"><Input value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="5 days" /></Field>
            <Field label="Quantity *"><Input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
            <Field label="Dose Quantity" hint="units per administration"><Input type="number" value={form.dose_quantity} onChange={(e) => setForm({ ...form, dose_quantity: e.target.value })} /></Field>
            <Field label="Dose Unit"><Input value={form.dose_unit} onChange={(e) => setForm({ ...form, dose_unit: e.target.value })} placeholder="tablet, ml, g" /></Field>
            <Field label="Scheduled Times (comma)" hint="e.g. 08:00,14:00,20:00"><Input value={form.scheduled_times} onChange={(e) => setForm({ ...form, scheduled_times: e.target.value })} /></Field>
            <Field label="Anupana"><Input value={form.anupana} onChange={(e) => setForm({ ...form, anupana: e.target.value })} /></Field>
            <Field label="Instructions"><Textarea value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></Field>
            <div className="flex items-center gap-2"><input type="checkbox" checked={form.is_prn} onChange={(e) => setForm({ ...form, is_prn: e.target.checked })} /><label className="text-sm">PRN (as needed)</label></div>
            {form.is_prn && <>
              <Field label="PRN Indication"><Input value={form.prn_indication} onChange={(e) => setForm({ ...form, prn_indication: e.target.value })} /></Field>
              <Field label="Max Daily Dose"><Input value={form.max_daily_dose} onChange={(e) => setForm({ ...form, max_daily_dose: e.target.value })} /></Field>
            </>}
            <Field label="Source Prescription Doc (optional)">
              <Select value={form.source_document_id} onChange={(e) => setForm({ ...form, source_document_id: e.target.value })}>
                <option value="">None</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>{d.file_name} ({d.verification_status})</option>
                ))}
              </Select>
            </Field>
            <div className="md:col-span-2 flex gap-2">
              <Button onClick={createOrder} disabled={submitting}>{submitting ? 'Saving...' : 'Create Order'}</Button>
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
            </div>
          </div>
        )}
        {orders.length === 0 ? (
          <EmptyState message="No medication orders yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b text-left text-xs uppercase text-slate-500"><th className="py-2 pr-3">Medicine</th><th className="py-2 pr-3">Dose / Route</th><th className="py-2 pr-3">Freq / Duration</th><th className="py-2 pr-3">Qty (Issued)</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b">
                    <td className="py-2"><div className="font-medium">{o.medicine_name}</div><div className="text-xs text-slate-500">{o.formulation} {o.anupana && `· ${o.anupana}`}</div></td>
                    <td className="py-2">{o.dosage} · {o.route}</td>
                    <td className="py-2">{o.frequency} · {o.duration}<div className="text-xs text-slate-500">{o.scheduled_times?.join(', ')}</div></td>
                    <td className="py-2">{o.quantity} ({o.issued_qty})</td>
                    <td className="py-2"><Badge color={STATUS_COLOR[o.status] ?? 'slate'}>{o.status}</Badge></td>
                    <td className="py-2 flex gap-1">
                      {o.status === 'PENDING_VERIFICATION' && <Can permission="ipd.medication.verify"><Button onClick={() => verifyOrder(o.id)}>Verify</Button></Can>}
                      {['ACTIVE', 'PARTIALLY_ISSUED'].includes(o.status) && <Can permission="ipd.medication.order"><Button variant="secondary" onClick={() => { setDiscontinueId(o.id); setDiscontinueReason('') }}>Discontinue</Button></Can>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {discontinueId && (
        <Card className="max-w-md">
          <CardHeader title="Discontinue Order" />
          <Field label="Reason *"><Textarea value={discontinueReason} onChange={(e) => setDiscontinueReason(e.target.value)} /></Field>
          <div className="mt-3 flex gap-2">
            <Button onClick={discontinue} disabled={!discontinueReason.trim()}>Discontinue</Button>
            <Button variant="secondary" onClick={() => setDiscontinueId(null)}>Cancel</Button>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="Prescription Documents" subtitle="Handwritten prescriptions uploaded for this admission" />
        {docs.length === 0 ? (
          <EmptyState message="No prescription documents uploaded." />
        ) : (
          <div className="space-y-2">
            {docs.map((d) => (
              <div key={d.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-slate-200 p-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium break-words">{d.file_name}</div>
                  <div className="text-xs text-slate-500">Uploaded by {d.uploaded_by} · {new Date(d.uploaded_at).toLocaleString()}</div>
                  {d.clarification_required && <div className="text-xs text-red-600">Clarification: {d.clarification_notes}</div>}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Badge color={d.verification_status === 'VERIFIED' ? 'green' : d.verification_status === 'REJECTED' ? 'red' : 'amber'}>{d.verification_status}</Badge>
                  {d.verification_status === 'PENDING' && <Can permission="ipd.medication.verify"><Button onClick={() => verifyDoc(d.id)}>Verify</Button></Can>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
