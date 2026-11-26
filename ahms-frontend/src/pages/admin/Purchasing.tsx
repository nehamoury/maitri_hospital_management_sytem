import { Fragment, useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, Spinner, Button, Input, Select, Field } from '../../components/ui'
import type { Supplier } from './Suppliers'

interface Medicine {
  id: string
  name: string
  unit: string
  purchase_unit: string
  pack_size: number
}

interface PurchaseItem {
  id: string
  medicine_id: string
  medicine_name: string
  batch_number: string
  expiry_date: string
  purchase_unit: string
  purchase_qty: number
  pack_size: number
  base_units: number
  received_base_units: number
  purchase_rate_per_unit: number
  unit_cost: number
  discount: number
  tax: number
  line_total: number
}

interface Purchase {
  id: string
  supplier_id: string
  supplier_name: string
  invoice_number: string
  invoice_date: string
  total_amount: number
  amount_paid: number
  outstanding: number
  return_amount: number
  payment_status: string
  status: string
  items: PurchaseItem[]
}

const rupee = (n: number) => `₹${(n || 0).toFixed(2)}`

type DraftItem = {
  key: number
  medicine_id: string
  batch_number: string
  expiry_date: string
  purchase_qty: string
  pack_size: string
  purchase_rate_per_unit: string
  discount: string
  tax: string
}

let lineKey = 1

export default function Purchasing() {
  const [list, setList] = useState<Purchase[] | null>(null)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [medicines, setMedicines] = useState<Medicine[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [returnLine, setReturnLine] = useState<{ invoiceId: string; itemId: string; label: string; remaining: number } | null>(null)
  const [returnQty, setReturnQty] = useState('')
  const [returnReason, setReturnReason] = useState('')

  const [header, setHeader] = useState({ supplier_id: '', invoice_number: '', invoice_date: '', other_charges: '', amount_paid: '', payment_method: 'CASH', notes: '' })
  const [items, setItems] = useState<DraftItem[]>([])

  const load = () => {
    api.get<{ data: Purchase[] }>('/purchases').then((r) => setList(r.data.data)).catch((e) => setError(errorMessage(e, 'Failed to load purchases')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Supplier[] }>('/suppliers').then((r) => setSuppliers(r.data.data)).catch(() => { })
    api.get<{ data: Medicine[] }>('/medicines').then((r) => setMedicines(r.data.data)).catch(() => { })
  }, [])

  const addItem = () => setItems((prev) => [...prev, { key: lineKey++, medicine_id: '', batch_number: '', expiry_date: '', purchase_qty: '', pack_size: '', purchase_rate_per_unit: '', discount: '', tax: '' }])

  const updateItem = (key: number, patch: Partial<DraftItem>) => setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)))
  const removeItem = (key: number) => setItems((prev) => prev.filter((it) => it.key !== key))

  const medById = useMemo(() => Object.fromEntries(medicines.map((m) => [m.id, m])) as Record<string, Medicine>, [medicines])

  // Live preview of totals (source of truth stays on the backend).
  const computed = items.map((it) => {
    const med = medById[it.medicine_id]
    const packSize = Number(it.pack_size) || med?.pack_size || 1
    const qty = Number(it.purchase_qty) || 0
    const rate = Number(it.purchase_rate_per_unit) || 0
    const goods = rate * qty
    const lineTotal = goods - (Number(it.discount) || 0) + (Number(it.tax) || 0)
    return { ...it, packSize, baseUnits: qty * packSize, lineTotal }
  })
  const grandTotal = computed.reduce((s, c) => s + c.lineTotal, 0) + (Number(header.other_charges) || 0)

  const resetForm = () => {
    setHeader({ supplier_id: '', invoice_number: '', invoice_date: '', other_charges: '', amount_paid: '', payment_method: 'CASH', notes: '' })
    setItems([])
  }

  const saveDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!header.supplier_id || !header.invoice_number || items.length === 0) {
      setError('Supplier, invoice number and at least one item are required')
      return
    }
    setLoading(true)
    setError('')
    try {
      await api.post('/purchases', {
        supplier_id: header.supplier_id,
        invoice_number: header.invoice_number,
        invoice_date: header.invoice_date || undefined,
        other_charges: Number(header.other_charges) || 0,
        amount_paid: Number(header.amount_paid) || 0,
        payment_method: header.payment_method,
        notes: header.notes,
        items: computed.map((c) => ({
          medicine_id: c.medicine_id,
          batch_number: c.batch_number,
          expiry_date: c.expiry_date || undefined,
          purchase_qty: Number(c.purchase_qty) || 0,
          pack_size: c.packSize,
          purchase_rate_per_unit: Number(c.purchase_rate_per_unit) || 0,
          discount: Number(c.discount) || 0,
          tax: Number(c.tax) || 0,
        })),
      })
      setShowForm(false)
      resetForm()
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save purchase'))
    } finally {
      setLoading(false)
    }
  }

  const finalize = async (p: Purchase) => {
    setError('')
    try {
      await api.post(`/purchases/${p.id}/finalize`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to finalize purchase'))
    }
  }

  const openReturn = (invoiceId: string, it: PurchaseItem) => {
    setError('')
    setReturnQty('')
    setReturnReason('')
    setReturnLine({
      invoiceId,
      itemId: it.id,
      label: `${it.medicine_name} · batch ${it.batch_number}`,
      remaining: it.received_base_units,
    })
  }

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!returnLine) return
    setError('')
    if (!returnQty || Number(returnQty) <= 0) {
      setError('Enter a return quantity greater than zero')
      return
    }
    if (returnReason.trim().length < 2) {
      setError('Enter a return reason')
      return
    }
    setLoading(true)
    try {
      await api.post(`/purchases/${returnLine.invoiceId}/returns`, {
        item_id: returnLine.itemId,
        quantity: Number(returnQty),
        reason: returnReason.trim(),
      })
      setReturnLine(null)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to return purchase line'))
    } finally {
      setLoading(false)
    }
  }

  const statusBadge = (s: string) =>
    s === 'FINALIZED' ? <Badge color="green">FINALIZED</Badge> : s === 'CANCELLED' ? <Badge color="red">CANCELLED</Badge> : <Badge color="amber">DRAFT</Badge>

  return (
    <div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {showForm && (
        <Card className="mb-6">
          <CardHeader
            title="New Purchase Invoice"
            subtitle="Save as draft, then finalize to add stock"
            action={
              <Button variant="secondary" onClick={() => { setShowForm(false); resetForm(); }}>
                Close Form
              </Button>
            }
          />
          <form onSubmit={saveDraft} className="p-5">
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Supplier *">
                <Select value={header.supplier_id} onChange={(e) => setHeader({ ...header, supplier_id: e.target.value })} required>
                  <option value="">Select...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Invoice No *">
                <Input value={header.invoice_number} onChange={(e) => setHeader({ ...header, invoice_number: e.target.value })} required />
              </Field>
              <Field label="Invoice Date">
                <Input type="date" value={header.invoice_date} onChange={(e) => setHeader({ ...header, invoice_date: e.target.value })} />
              </Field>
              <Field label="Payment Method">
                <Select value={header.payment_method} onChange={(e) => setHeader({ ...header, payment_method: e.target.value })}>
                  <option>CASH</option>
                  <option>UPI</option>
                  <option>CARD</option>
                  <option>CREDIT</option>
                </Select>
              </Field>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-2 py-1">Medicine</th>
                    <th className="px-2 py-1">Batch</th>
                    <th className="px-2 py-1">Expiry</th>
                    <th className="px-2 py-1">Qty</th>
                    <th className="px-2 py-1">Pack</th>
                    <th className="px-2 py-1">Base Units</th>
                    <th className="px-2 py-1">Rate/pack</th>
                    <th className="px-2 py-1">Disc</th>
                    <th className="px-2 py-1">Tax</th>
                    <th className="px-2 py-1">Line</th>
                    <th className="px-2 py-1"></th>
                  </tr>
                </thead>
                <tbody>
                  {computed.map((c, idx) => (
                    <tr key={c.key} className="border-t border-slate-100">
                      <td className="px-2 py-1">
                        <Select value={c.medicine_id} onChange={(e) => updateItem(c.key, { medicine_id: e.target.value })} required>
                          <option value="">Select...</option>
                          {medicines.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-2 py-1"><Input className="w-28" value={c.batch_number} onChange={(e) => updateItem(c.key, { batch_number: e.target.value })} required /></td>
                      <td className="px-2 py-1"><Input type="date" className="w-36" value={c.expiry_date} onChange={(e) => updateItem(c.key, { expiry_date: e.target.value })} /></td>
                      <td className="px-2 py-1"><Input type="number" className="w-20" value={c.purchase_qty} onChange={(e) => updateItem(c.key, { purchase_qty: e.target.value })} required /></td>
                      <td className="px-2 py-1"><Input type="number" className="w-20" placeholder="auto" value={c.pack_size} onChange={(e) => updateItem(c.key, { pack_size: e.target.value })} /></td>
                      <td className="px-2 py-1 text-slate-500">{c.baseUnits}</td>
                      <td className="px-2 py-1"><Input type="number" step="0.01" className="w-24" value={c.purchase_rate_per_unit} onChange={(e) => updateItem(c.key, { purchase_rate_per_unit: e.target.value })} /></td>
                      <td className="px-2 py-1"><Input type="number" step="0.01" className="w-20" value={c.discount} onChange={(e) => updateItem(c.key, { discount: e.target.value })} /></td>
                      <td className="px-2 py-1"><Input type="number" step="0.01" className="w-20" value={c.tax} onChange={(e) => updateItem(c.key, { tax: e.target.value })} /></td>
                      <td className="px-2 py-1 font-medium">{rupee(c.lineTotal)}</td>
                      <td className="px-2 py-1">
                        <button type="button" onClick={() => removeItem(items[idx].key)} className="text-red-500 hover:underline">✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {items.length === 0 && <p className="py-3 text-sm text-slate-400">No items yet — add at least one medicine line.</p>}
            </div>

            <div className="mt-3 flex items-center gap-4">
              <Button type="button" variant="secondary" onClick={addItem}>+ Add Item</Button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <Field label="Other Charges"><Input type="number" step="0.01" value={header.other_charges} onChange={(e) => setHeader({ ...header, other_charges: e.target.value })} /></Field>
              <Field label="Amount Paid"><Input type="number" step="0.01" value={header.amount_paid} onChange={(e) => setHeader({ ...header, amount_paid: e.target.value })} /></Field>
              <Field label="Notes"><Input value={header.notes} onChange={(e) => setHeader({ ...header, notes: e.target.value })} /></Field>
              <div className="flex items-end justify-end text-lg font-semibold text-slate-800">Total: {rupee(grandTotal)}</div>
            </div>

            <div className="mt-4">
              <Button type="submit" disabled={loading}>{loading ? 'Saving...' : 'Save as Draft'}</Button>
            </div>
          </form>
        </Card>
      )}

      {returnLine && (
        <Card className="mb-6 max-w-2xl">
          <CardHeader title="Return to Supplier" subtitle={returnLine.label} />
          <form onSubmit={submitReturn} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Quantity (base units) *" hint={`Received: ${returnLine.remaining}`}>
              <Input type="number" step="any" min={0} value={returnQty} onChange={(e) => setReturnQty(e.target.value)} required />
            </Field>
            <Field label="Reason *">
              <Input value={returnReason} onChange={(e) => setReturnReason(e.target.value)} required placeholder="e.g. near-expiry stock rejected" />
            </Field>
            <div className="sm:col-span-2 flex gap-2">
              <Button type="submit" variant="danger" disabled={loading}>{loading ? 'Returning...' : 'Confirm Return'}</Button>
              <Button type="button" variant="secondary" onClick={() => setReturnLine(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Purchase Invoices"
          subtitle="Record and track supplier medicine purchase invoices"
          action={
            <Can permission="pharmacy.purchase">
              <Button onClick={() => (showForm ? (setShowForm(false), resetForm()) : setShowForm(true))}>
                {showForm ? 'Close' : '+ New Purchase'}
              </Button>
            </Can>
          }
        />
        {!list ? (
          <Spinner label="Loading purchases..." />
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm text-slate-500">No purchases recorded yet</p>
            <Can permission="pharmacy.purchase">
              {!showForm && (
                <Button className="mt-3" onClick={() => setShowForm(true)}>
                  + Create First Purchase Invoice
                </Button>
              )}
            </Can>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table headers={['Invoice', 'Supplier', 'Date', 'Total', 'Paid', 'Outstanding', 'Status', '']}>
              {list.map((p) => (
                <Fragment key={p.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.invoice_number}</td>
                    <td className="px-4 py-3 text-slate-700">{p.supplier_name}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{p.invoice_date}</td>
                    <td className="px-4 py-3">{rupee(p.total_amount)}</td>
                    <td className="px-4 py-3">{rupee(p.amount_paid)}</td>
                    <td className="px-4 py-3">{rupee(p.outstanding)}</td>
                    <td className="px-4 py-3">{statusBadge(p.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-3">
                        <button onClick={() => setExpanded(expanded === p.id ? null : p.id)} className="text-sm text-slate-500 hover:underline">
                          {expanded === p.id ? 'Hide' : 'Items'}
                        </button>
                        {p.status === 'DRAFT' && (
                          <Can permission="pharmacy.purchase">
                            <button onClick={() => finalize(p)} className="text-sm font-medium text-emerald-700 hover:underline">Finalize</button>
                          </Can>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expanded === p.id && (
                    <tr key={`${p.id}-detail`} className="bg-slate-50/60">
                      <td colSpan={8} className="px-6 py-3">
                        <table className="w-full text-left text-xs">
                          <thead className="text-slate-500">
                            <tr>
                              <th className="py-1">Medicine</th>
                              <th className="py-1">Batch</th>
                              <th className="py-1">Expiry</th>
                              <th className="py-1">Qty</th>
                              <th className="py-1">Base Units</th>
                              <th className="py-1">Received</th>
                              <th className="py-1">Line Total</th>
                              {p.status === 'FINALIZED' && <Can permission="pharmacy.purchase"><th className="py-1"></th></Can>}
                            </tr>
                          </thead>
                          <tbody>
                            {(p.items || []).length === 0 ? (
                              <tr>
                                <td colSpan={p.status === 'FINALIZED' ? 8 : 7} className="py-2 text-center text-slate-400">
                                  No items recorded in this invoice.
                                </td>
                              </tr>
                            ) : (
                              (p.items || []).map((it) => (
                                <tr key={it.id} className="border-t border-slate-200">
                                  <td className="py-1">{it.medicine_name}</td>
                                  <td className="py-1 font-mono">{it.batch_number}</td>
                                  <td className="py-1">{it.expiry_date || '—'}</td>
                                  <td className="py-1">{it.purchase_qty} {it.purchase_unit}</td>
                                  <td className="py-1">{it.base_units}</td>
                                  <td className="py-1">{it.received_base_units}</td>
                                  <td className="py-1">{rupee(it.line_total)}</td>
                                  {p.status === 'FINALIZED' && (
                                    <Can permission="pharmacy.purchase">
                                      <td className="py-1">
                                        <button onClick={() => openReturn(p.id, it)} className="text-sm text-red-700 hover:underline">Return</button>
                                      </td>
                                    </Can>
                                  )}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </Table>
          </div>
        )}
      </Card>
    </div>
  )
}
