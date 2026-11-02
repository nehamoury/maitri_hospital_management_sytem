import { useEffect, useMemo, useState } from 'react'
import { api, errorMessage, openPrescriptionPrint, openDocPrint, downloadBillPdf } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, Badge, EmptyState, Spinner, Button, Input, Select } from '../../components/ui'

interface RxItem {
  id: string
  medicine: string
  formulation: string
  dose: string
  frequency: string
  duration: string
  quantity: number
  anupana: string
  route: string
  instructions: string
  dispensed_qty: number
}

interface Prescription {
  id: string
  encounter_id: string
  doctor_name: string
  status: string
  notes: string
  patient_name: string
  patient_uh_id: string
  items: RxItem[]
  created_at: string
}

interface Medicine {
  id: string
  name: string
  formulation: string
  unit: string
  batch_number: string
  expiry_date: string
  stock_qty: number
  low_stock_threshold: number
}

interface DispenseAllocation {
  batch_number: string
  qty: number
}

interface DispenseItemResult {
  medicine_name: string
  dispensed_qty: number
  unit_price: number
  amount: number
  tax_amount: number
  allocations: DispenseAllocation[]
}

interface DispenseBill {
  id: string
  bill_no: string
  total_amount: number
  tax_amount: number
  discount: number
  net_amount: number
  paid_amount: number
  due_amount: number
  payment_status: string
}

interface DispenseResult {
  dispensing_id: string
  prescription_id: string
  status: string
  duplicate: boolean
  bill?: DispenseBill
  items: DispenseItemResult[]
  prescription_status: string
}

const PAYMENT_METHODS = ['CASH', 'CARD', 'UPI']
const inr = (n: number) => `₹${(n ?? 0).toFixed(2)}`

const STATUS_FILTERS = [
  { key: 'PRESCRIBED', label: 'Prescribed' },
  { key: 'PARTIALLY_DISPENSED', label: 'Partially Dispensed' },
  { key: 'DISPENSED', label: 'Dispensed' },
]

const statusBadge = (s: string) => {
  if (s === 'DISPENSED') return <Badge color="green">DISPENSED</Badge>
  if (s === 'PARTIALLY_DISPENSED') return <Badge color="amber">PARTIALLY DISPENSED</Badge>
  return <Badge color="blue">PRESCRIBED</Badge>
}

export default function Dispensing() {
  const [list, setList] = useState<Prescription[] | null>(null)
  const [medicines, setMedicines] = useState<Medicine[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('PRESCRIBED')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [medSelections, setMedSelections] = useState<Record<string, string>>({})
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [amountPaid, setAmountPaid] = useState('')
  const [discount, setDiscount] = useState('')
  const [result, setResult] = useState<DispenseResult | null>(null)
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnReason, setReturnReason] = useState('')

  const load = () => {
    const params: Record<string, string> = {}
    if (search) params.search = search
    if (status) params.status = status
    api
      .get<{ data: Prescription[] }>('/prescriptions', { params })
      .then((res) => setList(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load prescriptions')))
  }

  useEffect(load, [search, status])

  useEffect(() => {
    api
      .get<{ data: Medicine[] }>('/medicines')
      .then((res) => setMedicines(res.data.data))
      .catch(() => {})
  }, [])

  const remaining = (item: RxItem) => Math.max(0, item.quantity - item.dispensed_qty)

  const matchingMedicine = useMemo(() => {
    const map: Record<string, string> = {}
    for (const rx of list ?? []) {
      for (const it of rx.items) {
        const match = medicines.find((m) => m.name.toLowerCase() === it.medicine.toLowerCase())
        if (match) map[it.id] = match.id
      }
    }
    return map
  }, [list, medicines])

  const open = (id: string) => {
    setOpenId(openId === id ? null : id)
    const rx = list?.find((r) => r.id === id)
    if (rx) {
      const q: Record<string, string> = {}
      const m: Record<string, string> = {}
      for (const it of rx.items) {
        q[it.id] = String(remaining(it))
        m[it.id] = medSelections[it.id] ?? matchingMedicine[it.id] ?? ''
      }
      setQuantities(q)
      setMedSelections(m)
      setPaymentMethod('CASH')
      setAmountPaid('')
      setDiscount('')
    }
  }

  const dispense = async (rx: Prescription) => {
    setError('')
    setLoading(true)
    try {
      const active = rx.items.filter((it) => Number(quantities[it.id]) > 0)
      if (active.length === 0) {
        setError('Enter a quantity for at least one item')
        return
      }
      const missing = active.find((it) => !medSelections[it.id])
      if (missing) {
        setError(`Select stock medicine for "${missing.medicine}"`)
        return
      }
      const items = active.map((it) => ({
        prescription_item_id: it.id,
        quantity: Number(quantities[it.id]),
        medicine_id: medSelections[it.id],
      }))
      const payload: Record<string, unknown> = {
        items,
        idempotency_key: crypto.randomUUID(),
        payment_method: paymentMethod,
      }
      if (discount !== '' && Number(discount) > 0) payload.discount = Number(discount)
      if (amountPaid !== '') payload.amount_paid = Number(amountPaid)

      const res = await api.post<{ data: DispenseResult }>(`/prescriptions/${rx.id}/dispense`, payload)
      setResult(res.data.data)
      setOpenId(null)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to dispense'))
    } finally {
      setLoading(false)
    }
  }

  const returnDispensing = async () => {
    if (!result) return
    setError('')
    if (returnReason.trim().length < 2) {
      setError('Enter a return reason (min 2 characters)')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<{ data: DispenseResult }>(`/dispensings/${result.dispensing_id}/return`, {
        reason: returnReason.trim(),
      })
      setResult(res.data.data)
      setReturnOpen(false)
      setReturnReason('')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to return dispensing'))
    } finally {
      setLoading(false)
    }
  }

  const medicineOptions = (itemId: string, rxId: string) => {
    const rx = list?.find((r) => r.id === rxId)
    const item = rx?.items.find((i) => i.id === itemId)
    const name = item?.medicine.toLowerCase() ?? ''
    const matches = medicines.filter((m) => m.name.toLowerCase().includes(name))
    const options = matches.length > 0 ? matches : medicines
    return options
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {result && (
        <Card className="mb-6">
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <div>
              <h3 className="font-semibold text-slate-800">
                {result.status === 'REVERSED'
                  ? <>Returned <Badge color="slate">REVERSED</Badge></>
                  : <>Dispensed {result.duplicate ? '(already recorded)' : ''}</>}
              </h3>
              {result.bill && <p className="font-mono text-xs text-slate-500">{result.bill.bill_no}</p>}
            </div>
            <div className="flex gap-2">
              {result.bill && (
                <Can permission="bill.print">
                  <Button variant="secondary" onClick={() => openDocPrint(`/bills/${result.bill!.id}/print`).catch(() => {})}>
                    Print Receipt
                  </Button>
                  <Button variant="secondary" onClick={() => downloadBillPdf(result.bill!.id, result.bill!.bill_no).catch(() => {})}>
                    Download PDF
                  </Button>
                </Can>
              )}
              {result.status !== 'REVERSED' && (
                <Can permission="pharmacy.dispense">
                  <Button variant="danger" onClick={() => setReturnOpen((v) => !v)}>
                    {returnOpen ? 'Cancel Return' : 'Return'}
                  </Button>
                </Can>
              )}
              <Button variant="secondary" onClick={() => { setResult(null); setReturnOpen(false); setReturnReason('') }}>
                Dismiss
              </Button>
            </div>
          </div>

          {returnOpen && result.status !== 'REVERSED' && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-red-50/50 p-4">
              <Input
                placeholder="Return reason (e.g. patient returned unopened strips)"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="max-w-md flex-1"
              />
              <Button variant="danger" onClick={returnDispensing} disabled={loading}>
                {loading ? 'Returning...' : 'Confirm Return'}
              </Button>
            </div>
          )}

          <div className="p-4">
            <div className="space-y-2">
              {result.items.map((it, i) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium text-slate-800">{it.medicine_name}</span>
                    <span className="ml-2 text-slate-500">
                      {it.dispensed_qty} {it.allocations.map((a) => a.batch_number).filter(Boolean).join(', ')}
                    </span>
                  </div>
                  <span className="text-slate-700">{inr(it.amount + it.tax_amount)}</span>
                </div>
              ))}
            </div>
            {result.bill && (
              <div className="mt-4 space-y-1 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{inr(result.bill.total_amount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span>{inr(result.bill.tax_amount)}</span>
                </div>
                {result.bill.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Discount</span>
                    <span>-{inr(result.bill.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>Net</span>
                  <span>{inr(result.bill.net_amount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Paid</span>
                  <span>{inr(result.bill.paid_amount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Due</span>
                  <span>{inr(result.bill.due_amount)}</span>
                </div>
                <div className="pt-1 text-right">
                  <Badge color={result.bill.payment_status === 'PAID' ? 'green' : result.bill.payment_status === 'PARTIAL' ? 'amber' : 'red'}>
                    {result.bill.payment_status}
                  </Badge>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <Input placeholder="Search patient name or UHID..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          <div className="flex gap-1">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setStatus(f.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  status === f.key ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {!list ? (
          <Spinner label="Loading prescriptions..." />
        ) : list.length === 0 ? (
          <EmptyState message="No prescriptions match this filter" />
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((rx) => (
              <div key={rx.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => open(rx.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      open(rx.id)
                    }
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">{rx.patient_name}</span>
                      <span className="font-mono text-xs text-slate-400">{rx.patient_uh_id}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Dr. {rx.doctor_name} · {new Date(rx.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {statusBadge(rx.status)}
                    <Can permission="prescription.print">
                      <Button
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation()
                          openPrescriptionPrint(rx.id).catch(() => {})
                        }}
                      >
                        Print
                      </Button>
                    </Can>
                  </div>
                </div>

                {openId === rx.id && (
                  <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-4">
                    {rx.items.length === 0 ? (
                      <p className="text-sm text-slate-500">No medicine lines on this prescription.</p>
                    ) : (
                      <div className="space-y-3">
                        {rx.items.map((it) => {
                          const rem = remaining(it)
                          const match = medicines.find((m) => m.id === medSelections[it.id])
                          const insufficient = match && Number(quantities[it.id]) > match.stock_qty
                          return (
                            <div key={it.id} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-12 sm:items-center">
                              <div className="sm:col-span-4">
                                <div className="font-medium text-slate-800">
                                  {it.medicine}
                                  {it.formulation && <span className="text-slate-400"> ({it.formulation})</span>}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {[it.dose, it.frequency, it.duration].filter(Boolean).join(' · ')}
                                  {it.anupana && ` · with ${it.anupana}`}
                                </div>
                              </div>
                              <div className="text-sm text-slate-600 sm:col-span-2">
                                Dispensed {it.dispensed_qty}/{it.quantity}
                              </div>
                              <div className="sm:col-span-2">
                                <Select
                                  value={medSelections[it.id] ?? ''}
                                  onChange={(e) => setMedSelections({ ...medSelections, [it.id]: e.target.value })}
                                  className="text-sm"
                                >
                                  <option value="">No stock link</option>
                                  {medicineOptions(it.id, rx.id).map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name} ({m.batch_number || 'no batch'} · {m.stock_qty} {m.unit})
                                    </option>
                                  ))}
                                </Select>
                              </div>
                              <div className="sm:col-span-2">
                                <Input
                                  type="number"
                                  min={0}
                                  max={rem}
                                  value={quantities[it.id] ?? ''}
                                  onChange={(e) => setQuantities({ ...quantities, [it.id]: e.target.value })}
                                  placeholder="Qty"
                                  className="w-full"
                                  disabled={rem === 0}
                                />
                                {insufficient && <p className="mt-1 text-xs text-red-600">Stock: {match.stock_qty}</p>}
                                {rem === 0 && <p className="mt-1 text-xs text-green-600">Fully dispensed</p>}
                              </div>
                            </div>
                          )
                        })}
                        <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-4 sm:items-end">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">Payment Method</label>
                            <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                              {PAYMENT_METHODS.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">Discount (₹)</label>
                            <Input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">Amount Paid (empty = full)</label>
                            <Input type="number" min={0} value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} placeholder="Pay in full" />
                          </div>
                          <p className="text-xs text-slate-400 sm:col-span-1">
                            Stock is deducted FEFO automatically and a pharmacy bill is generated.
                          </p>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" onClick={() => setOpenId(null)}>
                            Cancel
                          </Button>
                          <Button onClick={() => dispense(rx)} disabled={loading}>
                            {loading ? 'Dispensing...' : 'Dispense'}
                          </Button>
                        </div>
                      </div>
                    )}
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
