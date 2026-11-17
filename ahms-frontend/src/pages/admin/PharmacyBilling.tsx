import { useEffect, useMemo, useState } from 'react'
import { api, errorMessage, downloadBillPdf, openDocPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, Button, Input, Select, Field } from '../../components/ui'

interface BillItem {
  id: string
  description: string
  quantity: number
  rate: number
  amount: number
  service_type: string
}

interface Payment {
  id: string
  amount: number
  method: string
  reference?: string
  created_at: string
}

interface PharmacyBill {
  id: string
  bill_no: string
  bill_type: string
  patient_id: string
  patient_name: string
  patient_uhid?: string
  total_amount: number
  discount: number
  net_amount: number
  paid_amount: number
  due_amount: number
  payment_status: string
  billed_by: string
  created_at: string
  items?: BillItem[]
  payments?: Payment[]
}

const PAYMENT_METHODS = ['CASH', 'CARD', 'UPI', 'BANK_TRANSFER']

const inr = (n: number) =>
  `₹${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const statusColor = (s: string) =>
  s === 'PAID' ? 'green' : s === 'PARTIAL' ? 'amber' : s === 'REFUNDED' ? 'slate' : 'red'

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
  { key: 'all', label: 'All time' },
] as const

type Period = (typeof PERIODS)[number]['key']

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

// PharmacyBilling is the dedicated medicine-sales ledger. It only ever shows
// bills raised by the pharmacy counter (PHARM-YYYY-NNNNNN), so hospital
// invoices never mix with medicine billing.
export default function PharmacyBilling() {
  const [bills, setBills] = useState<PharmacyBill[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState<Period>('today')
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<PharmacyBill | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [loading, setLoading] = useState(false)

  const [payAmt, setPayAmt] = useState('')
  const [payMethod, setPayMethod] = useState('CASH')
  const [payRef, setPayRef] = useState('')

  const load = () => {
    const params: Record<string, string> = { type: 'PHARMACY' }
    if (search.trim()) params.query = search.trim()
    if (status) params.status = status
    api
      .get<{ data: PharmacyBill[] }>('/bills', { params })
      .then((res) => setBills(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load pharmacy bills')))
  }

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, status])

  const visible = useMemo(() => {
    if (!bills) return []
    if (period === 'all') return bills
    const from = period === 'today' ? startOfToday() : new Date(Date.now() - 6 * 86400000)
    if (period === 'week') from.setHours(0, 0, 0, 0)
    return bills.filter((b) => new Date(b.created_at).getTime() >= from.getTime())
  }, [bills, period])

  const totals = useMemo(
    () =>
      visible.reduce(
        (acc, b) => {
          acc.bills += 1
          acc.net += b.net_amount
          acc.paid += b.paid_amount
          acc.due += b.due_amount
          return acc
        },
        { bills: 0, net: 0, paid: 0, due: 0 },
      ),
    [visible],
  )

  const openDetails = (id: string) => {
    if (openId === id) {
      setOpenId(null)
      setDetail(null)
      return
    }
    setOpenId(id)
    setDetail(null)
    setDetailLoading(true)
    setError('')
    setPayAmt('')
    setPayRef('')
    setPayMethod('CASH')
    api
      .get<{ data: PharmacyBill }>(`/bills/${id}`)
      .then((res) => setDetail(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load bill details')))
      .finally(() => setDetailLoading(false))
  }

  const collectPayment = async (billId: string) => {
    const amount = Number(payAmt)
    if (!amount || amount <= 0) {
      setError('Enter the amount received')
      return
    }
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ data: PharmacyBill }>(`/bills/${billId}/payments`, {
        amount,
        method: payMethod,
        reference: payRef.trim() || undefined,
      })
      setDetail(res.data.data)
      setPayAmt('')
      setPayRef('')
      setNotice(`Payment of ${inr(amount)} recorded on ${res.data.data.bill_no}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to record payment'))
    } finally {
      setLoading(false)
    }
  }

  const printBill = (id: string) => openDocPrint(`/bills/${id}/print`).catch(() => {})

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Pharmacy Bills" value={String(totals.bills)} hint="in selected period" />
        <SummaryCard label="Total Sales" value={inr(totals.net)} hint="net of discount" />
        <SummaryCard label="Collected" value={inr(totals.paid)} tone="green" hint="cash / card / UPI" />
        <SummaryCard label="Outstanding Due" value={inr(totals.due)} tone={totals.due > 0 ? 'red' : 'slate'} hint="to be collected" />
      </div>

      <Card>
        <CardHeader
          title="Pharmacy Bills"
          subtitle="Medicine sales invoiced separately from hospital billing (PHARM series)."
        />
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <Input
            placeholder="Search bill no, patient name or UHID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="max-w-[150px]">
            {PERIODS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </Select>
          <div className="flex gap-1">
            {[
              { key: '', label: 'All' },
              { key: 'UNPAID', label: 'Unpaid' },
              { key: 'PARTIAL', label: 'Partial' },
              { key: 'PAID', label: 'Paid' },
            ].map((f) => (
              <button
                key={f.key || 'all'}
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

        {!bills ? (
          <Spinner label="Loading pharmacy bills..." />
        ) : visible.length === 0 ? (
          <EmptyState message="No pharmacy bills in this period" />
        ) : (
          <div className="divide-y divide-slate-100">
            {visible.map((b) => (
              <div key={b.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openDetails(b.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      openDetails(b.id)
                    }
                  }}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-700">{b.bill_no}</span>
                      <span className="font-medium text-slate-800">{b.patient_name}</span>
                      <span className="font-mono text-xs text-slate-400">{b.patient_uhid}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {new Date(b.created_at).toLocaleString()} · billed by {b.billed_by || '—'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div className="text-right">
                      <div className="font-semibold text-slate-800">{inr(b.net_amount)}</div>
                      {b.due_amount > 0 && (
                        <div className="text-xs text-red-600">Due {inr(b.due_amount)}</div>
                      )}
                    </div>
                    <Badge color={statusColor(b.payment_status)}>{b.payment_status}</Badge>
                    <Can permission="bill.print">
                      <Button
                        variant="secondary"
                        onClick={(e) => {
                          e.stopPropagation()
                          printBill(b.id)
                        }}
                      >
                        Print
                      </Button>
                    </Can>
                  </div>
                </div>

                {openId === b.id && (
                  <div className="border-t border-slate-100 bg-slate-50/50 p-4">
                    {detailLoading || !detail ? (
                      <Spinner label="Loading bill..." />
                    ) : (
                      <div className="space-y-4">
                        <Table headers={['Medicine', 'Qty', 'Rate', 'Amount']}>
                          {(detail.items ?? []).map((it) => (
                            <tr key={it.id}>
                              <td className="px-4 py-2 text-slate-800">{it.description}</td>
                              <td className="px-4 py-2 text-slate-600">{it.quantity}</td>
                              <td className="px-4 py-2 text-slate-600">{inr(it.rate)}</td>
                              <td className="px-4 py-2 font-medium text-slate-800">{inr(it.amount)}</td>
                            </tr>
                          ))}
                        </Table>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                            <div className="flex justify-between py-1 text-slate-600">
                              <span>Subtotal</span>
                              <span>{inr(detail.total_amount)}</span>
                            </div>
                            <div className="flex justify-between py-1 text-slate-600">
                              <span>Discount</span>
                              <span>-{inr(detail.discount)}</span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 py-1 font-semibold text-slate-800">
                              <span>Net</span>
                              <span>{inr(detail.net_amount)}</span>
                            </div>
                            <div className="flex justify-between py-1 text-emerald-700">
                              <span>Paid</span>
                              <span>{inr(detail.paid_amount)}</span>
                            </div>
                            <div className="flex justify-between py-1 text-red-600">
                              <span>Due</span>
                              <span>{inr(detail.due_amount)}</span>
                            </div>
                          </div>

                          <div className="rounded-lg border border-slate-200 bg-white p-4">
                            {detail.due_amount > 0 ? (
                              <Can permission="billing.payment">
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Collect payment
                                </p>
                                <div className="grid gap-2 sm:grid-cols-2">
                                  <Field label="Amount (₹)">
                                    <Input
                                      type="number"
                                      min={0}
                                      value={payAmt}
                                      onChange={(e) => setPayAmt(e.target.value)}
                                      placeholder={String(detail.due_amount)}
                                    />
                                  </Field>
                                  <Field label="Method">
                                    <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                                      {PAYMENT_METHODS.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </Select>
                                  </Field>
                                  <div className="sm:col-span-2">
                                    <Field label="Reference (optional)">
                                      <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UPI ref / card last 4" />
                                    </Field>
                                  </div>
                                  <div className="flex gap-2 sm:col-span-2">
                                    <Button onClick={() => collectPayment(detail.id)} disabled={loading}>
                                      {loading ? 'Saving...' : 'Record payment'}
                                    </Button>
                                    <Button variant="secondary" onClick={() => setPayAmt(String(detail.due_amount))}>
                                      Pay full due
                                    </Button>
                                  </div>
                                </div>
                              </Can>
                            ) : (
                              <div className="flex h-full flex-col items-center justify-center py-4 text-center">
                                <Badge color="green">PAID</Badge>
                                <p className="mt-2 text-xs text-slate-500">No balance due on this bill.</p>
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                              <Can permission="bill.print">
                                <Button variant="secondary" onClick={() => printBill(detail.id)}>
                                  Print / Receipt
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={() => downloadBillPdf(detail.id, detail.bill_no).catch(() => {})}
                                >
                                  Download PDF
                                </Button>
                              </Can>
                            </div>
                          </div>
                        </div>

                        {(detail.payments ?? []).length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Payment history
                            </p>
                            <Table headers={['Date', 'Method', 'Reference', 'Amount']}>
                              {(detail.payments ?? []).map((p) => (
                                <tr key={p.id}>
                                  <td className="px-4 py-2 text-slate-600">{new Date(p.created_at).toLocaleString()}</td>
                                  <td className="px-4 py-2 text-slate-600">{p.method}</td>
                                  <td className="px-4 py-2 text-slate-500">{p.reference || '—'}</td>
                                  <td className={`px-4 py-2 font-medium ${p.amount < 0 ? 'text-red-600' : 'text-slate-800'}`}>
                                    {inr(p.amount)}
                                  </td>
                                </tr>
                              ))}
                            </Table>
                          </div>
                        )}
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

function SummaryCard({
  label,
  value,
  hint,
  tone = 'slate',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'slate' | 'green' | 'red'
}) {
  const tones: Record<string, string> = {
    slate: 'text-slate-800',
    green: 'text-emerald-700',
    red: 'text-red-600',
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  )
}
