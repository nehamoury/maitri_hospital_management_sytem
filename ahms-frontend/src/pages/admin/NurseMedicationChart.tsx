import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, EmptyState, Spinner, Button, Input, Select, Field, Textarea } from '../../components/ui'

interface MARSlot {
  scheduled_date: string
  scheduled_slot: string
  status: string
  administration_id?: string
  administered_at?: string
  nurse_name?: string
  reason?: string
}

interface MARRow {
  order_id: string
  medicine_name: string
  formulation: string
  dosage: string
  route: string
  frequency: string
  anupana: string
  instructions: string
  is_prn: boolean
  prn_indication: string
  status: string
  version: number
  quantity: number
  issued_qty: number
  remaining_qty: number
  doctor_name: string
  verified_at?: string
  slots: MARSlot[]
}

interface Chart {
  admission_id: string
  admission_no: string
  patient_name: string
  uhid: string
  ward_name?: string
  bed_no?: string
  chart_date: string
  rows: MARRow[]
}

export default function NurseMedicationChart() {
  const { id } = useParams<{ id: string }>()
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [chart, setChart] = useState<Chart | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState<{ orderId: string; slot: string } | null>(null)
  const [marForm, setMarForm] = useState({
    status: 'GIVEN',
    administered_dose: '',
    consumed_qty: '',
    route: '',
    reason: '',
    remarks: '',
    administered_at: '',
  })
  const [submitting, setSubmitting] = useState(false)

  const load = async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const res = await api.get(`/ipd/admissions/${id}/medication-chart`, { params: { date } })
      setChart(res.data?.data as Chart)
    } catch (e) {
      setError(errorMessage(e, 'Failed to load medication chart'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [id, date])

  const record = async () => {
    if (!recording) return
    setSubmitting(true)
    try {
      await api.post('/ipd/medication-administrations', {
        order_id: recording.orderId,
        scheduled_date: date,
        scheduled_slot: recording.slot,
        status: marForm.status,
        administered_dose: marForm.administered_dose || undefined,
        consumed_qty: marForm.consumed_qty ? Number(marForm.consumed_qty) : undefined,
        route: marForm.route || undefined,
        reason: marForm.reason || undefined,
        remarks: marForm.remarks || undefined,
        administered_at: marForm.administered_at ? new Date(marForm.administered_at).toISOString() : undefined,
      })
      setRecording(null)
      setMarForm({ status: 'GIVEN', administered_dose: '', consumed_qty: '', route: '', reason: '', remarks: '', administered_at: '' })
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to record administration'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Spinner label="Loading medication chart..." />
  if (!chart) return <EmptyState message="No chart available." />

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="IPD Medication Chart (MAR)" subtitle={`${chart.patient_name} · ${chart.uhid} · ${chart.admission_no} · ${chart.ward_name ?? ''} ${chart.bed_no ?? ''}`} />
        <div className="mb-3 flex items-center gap-3">
          <Field label="Chart Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        {chart.rows.length === 0 ? (
          <EmptyState message="No verified active medication orders for this date." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-slate-500">
                  <th className="py-2">Medicine</th>
                  <th className="py-2">Dose / Route</th>
                  <th className="py-2">Freq</th>
                  {chart.rows[0]?.slots.map((s) => (
                    <th key={s.scheduled_slot} className="py-2 text-center">{s.scheduled_slot}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.rows.map((r) => (
                  <tr key={r.order_id} className="border-b">
                    <td className="py-2">
                      <div className="font-medium">{r.medicine_name}</div>
                      <div className="text-xs text-slate-500">{r.formulation} {r.anupana && `· ${r.anupana}`}</div>
                      {r.is_prn && <Badge color="purple">PRN</Badge>}
                    </td>
                    <td className="py-2">{r.dosage} · {r.route}</td>
                    <td className="py-2 text-xs">{r.frequency}</td>
                    {r.slots.map((s) => (
                      <td key={s.scheduled_slot} className="py-2 text-center">
                        {s.status === 'PENDING' ? (
                          <Can permission="ipd.medication.administer">
                            <Button variant="secondary" onClick={() => { setRecording({ orderId: r.order_id, slot: s.scheduled_slot }); setMarForm({ status: 'GIVEN', administered_dose: r.dosage, route: r.route, consumed_qty: '', reason: '', remarks: '', administered_at: '' }) }}>
                              Record
                            </Button>
                          </Can>
                        ) : (
                          <Badge color={s.status === 'GIVEN' ? 'green' : s.status === 'MISSED' ? 'red' : s.status === 'REFUSED' ? 'amber' : 'slate'}>{s.status}</Badge>
                        )}
                        {s.nurse_name && <div className="text-[10px] text-slate-500">{s.nurse_name}</div>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {recording && (
        <Card className="max-w-lg">
          <CardHeader title={`Record Dose — ${recording.slot}`} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Status">
              <Select value={marForm.status} onChange={(e) => setMarForm({ ...marForm, status: e.target.value })}>
                <option value="GIVEN">Given</option>
                <option value="MISSED">Missed</option>
                <option value="REFUSED">Refused</option>
                <option value="HELD">Held</option>
              </Select>
            </Field>
            {marForm.status === 'GIVEN' && <>
              <Field label="Administered Dose"><Input value={marForm.administered_dose} onChange={(e) => setMarForm({ ...marForm, administered_dose: e.target.value })} /></Field>
              <Field label="Consumed Qty" hint="defaults to dose quantity"><Input type="number" value={marForm.consumed_qty} onChange={(e) => setMarForm({ ...marForm, consumed_qty: e.target.value })} /></Field>
              <Field label="Route"><Input value={marForm.route} onChange={(e) => setMarForm({ ...marForm, route: e.target.value })} /></Field>
              <Field label="Time (optional)"><Input type="datetime-local" value={marForm.administered_at} onChange={(e) => setMarForm({ ...marForm, administered_at: e.target.value })} /></Field>
            </>}
            {marForm.status !== 'GIVEN' && (
              <Field label="Reason *"><Textarea value={marForm.reason} onChange={(e) => setMarForm({ ...marForm, reason: e.target.value })} /></Field>
            )}
            <Field label="Remarks"><Textarea value={marForm.remarks} onChange={(e) => setMarForm({ ...marForm, remarks: e.target.value })} /></Field>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={record} disabled={submitting || (marForm.status !== 'GIVEN' && !marForm.reason.trim())}>{submitting ? 'Saving...' : 'Save'}</Button>
            <Button variant="secondary" onClick={() => setRecording(null)}>Cancel</Button>
          </div>
        </Card>
      )}
    </div>
  )
}
