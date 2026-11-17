import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../../lib/api'
import { Can } from '../../../lib/can'
import { Card, CardHeader, Badge, EmptyState, Spinner, Button, Input, Select, Field } from '../../../components/ui'

interface IpdOrder {
  order_id: string
  patient_name: string
  uhid: string
  admission_no: string
  ward_name: string
  bed_no: string
  doctor_name: string
  medicine_name: string
  formulation: string
  dosage: string
  route: string
  frequency: string
  quantity: number
  issued_qty: number
  remaining_qty: number
  status: string
  verified_at: string
}

interface IssueItem {
  medicine_name: string
  qty: number
  unit_price: number
  amount: number
  tax_amount: number
  allocations: { batch_number: string; qty: number }[]
}

interface IpdIssue {
  issue_id: string
  issue_no: string
  order_id: string
  admission_id: string
  patient_id: string
  status: string
  qty: number
  amount: number
  tax_amount: number
  bill?: { bill_no: string; net_amount: number; due_amount: number; payment_status: string }
  items: IssueItem[]
  issued_by: string
  issued_at: string
}

export default function PharmacyIPDOrdersPanel() {
  const [orders, setOrders] = useState<IpdOrder[]>([])
  const [issues, setIssues] = useState<IpdIssue[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ACTIVE')
  const [selectedOrder, setSelectedOrder] = useState<string>('')
  const [qty, setQty] = useState('')
  const [batchId, setBatchId] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [returnIssue, setReturnIssue] = useState<string | null>(null)
  const [returnQty, setReturnQty] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnRestockable, setReturnRestockable] = useState(true)
  const [returnItemId, setReturnItemId] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [o, i] = await Promise.all([
        api.get('/ipd-orders', { params: { status: statusFilter } }),
        api.get('/ipd-issues'),
      ])
      setOrders((o.data?.data ?? []) as IpdOrder[])
      setIssues((i.data?.data ?? []) as IpdIssue[])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load IPD orders'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [statusFilter])

  const issue = async () => {
    if (!selectedOrder || !qty) return
    setSubmitting(true)
    try {
      await api.post('/ipd-orders/issue', {
        order_id: selectedOrder,
        quantity: Number(qty),
        batch_id: batchId.trim() || undefined,
        notes: notes.trim(),
      })
      setSelectedOrder('')
      setQty('')
      setBatchId('')
      setNotes('')
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to issue medicines'))
    } finally {
      setSubmitting(false)
    }
  }

  const doReturn = async () => {
    if (!returnIssue || !returnItemId || !returnQty || !returnReason.trim()) return
    try {
      await api.post(`/ipd-issues/${returnIssue}/return`, {
        item_id: returnItemId,
        quantity: Number(returnQty),
        reason: returnReason.trim(),
        restockable: returnRestockable,
      })
      setReturnIssue(null)
      setReturnQty('')
      setReturnReason('')
      setReturnItemId('')
      await load()
    } catch (e) {
      setError(errorMessage(e, 'Failed to return medicines'))
    }
  }

  if (loading) return <Spinner label="Loading IPD orders..." />

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3.5 sm:p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="shrink-0 text-red-500 font-bold">⚠️</span>
            <span className="truncate">{error}</span>
          </div>
          <button onClick={() => setError('')} className="shrink-0 text-xs font-semibold text-red-600 hover:text-red-800 underline">Dismiss</button>
        </div>
      )}

      <Card>
        <CardHeader title="Issue IPD Medicines" subtitle="Issue medicines against verified doctor orders (FEFO batch allocation)" />
        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Order">
              <Select value={selectedOrder} onChange={(e) => setSelectedOrder(e.target.value)} className="truncate">
                <option value="">Select verified order</option>
                {orders.filter((o) => o.remaining_qty > 0).map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    {o.patient_name} · {o.medicine_name} · remaining {o.remaining_qty}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Quantity"><Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 5" /></Field>
            <Field label="Batch ID (optional)"><Input value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder="leave blank for FEFO" /></Field>
            <Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" /></Field>
          </div>
          <div className="pt-1">
            <Can permission="ipd.medication.dispense"><Button onClick={issue} disabled={submitting || !selectedOrder || !qty}>{submitting ? 'Issuing...' : 'Issue Medicines'}</Button></Can>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Verified IPD Orders"
          action={
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-w-[130px] text-xs">
              <option value="">All</option>
              <option value="ACTIVE">Active</option>
              <option value="PARTIALLY_ISSUED">Partially Issued</option>
              <option value="ISSUED">Issued</option>
            </Select>
          }
        />
        {orders.length === 0 ? (
          <EmptyState message="No IPD orders match this filter." />
        ) : (
          <div className="overflow-x-auto p-2 sm:p-4">
            <table className="w-full text-xs sm:text-sm min-w-[650px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs uppercase text-slate-500">
                  <th className="py-2.5 px-3">Patient / Admission</th>
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Dose / Route</th>
                  <th className="py-2.5 px-3">Qty (Issued)</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => (
                  <tr key={o.order_id} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3"><div className="font-medium text-slate-900 dark:text-slate-100">{o.patient_name}</div><div className="text-xs text-slate-500">{o.admission_no} · {o.ward_name} {o.bed_no}</div></td>
                    <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200">{o.medicine_name}<div className="text-xs text-slate-500 font-normal">{o.formulation}</div></td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{o.dosage} · {o.route}<div className="text-xs text-slate-500">{o.frequency}</div></td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">{o.quantity} ({o.issued_qty})</td>
                    <td className="py-2.5 px-3"><Badge color={o.status === 'ISSUED' ? 'green' : o.status === 'PARTIALLY_ISSUED' ? 'blue' : 'amber'}>{o.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Issue History" />
        {issues.length === 0 ? (
          <EmptyState message="No IPD issues yet." />
        ) : (
          <div className="p-4 sm:p-6 space-y-3">
            {issues.map((iss) => (
              <div key={iss.issue_id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{iss.issue_no}</div>
                    <div className="text-xs text-slate-500">{new Date(iss.issued_at).toLocaleString()} · {iss.issued_by}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">₹{iss.amount.toFixed(2)}</div>
                    {iss.bill && <div className="text-xs text-slate-500">{iss.bill.bill_no} · {iss.bill.payment_status}</div>}
                  </div>
                </div>
                <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  {iss.items.map((it, i) => (
                    <div key={i}>{it.medicine_name} × {it.qty} @ ₹{it.unit_price} (batches: {it.allocations.map((a) => `${a.batch_number} (${a.qty})`).join(', ')})</div>
                  ))}
                </div>
                <div className="mt-2.5">
                  <Can permission="ipd.medication.return">
                    <Button variant="secondary" onClick={() => { setReturnIssue(iss.issue_id); setReturnItemId(iss.items[0]?.medicine_name ? iss.items[0].medicine_name : ''); }}>Return</Button>
                  </Can>
                </div>
                {returnIssue === iss.issue_id && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 md:grid-cols-4">
                    <Field label="Item ID"><Input value={returnItemId} onChange={(e) => setReturnItemId(e.target.value)} placeholder="issue item UUID" /></Field>
                    <Field label="Qty"><Input type="number" value={returnQty} onChange={(e) => setReturnQty(e.target.value)} /></Field>
                    <Field label="Reason"><Input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} /></Field>
                    <div className="flex items-end gap-2">
                      <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={returnRestockable} onChange={(e) => setReturnRestockable(e.target.checked)} /> Restockable</label>
                      <Button onClick={doReturn}>Confirm</Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
