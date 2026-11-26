import { Fragment, useEffect, useMemo, useState } from 'react'
import { api, errorMessage, openPrescriptionPrint, openDocPrint, downloadBillPdf } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, Badge, EmptyState, Spinner, Button, Input, Select, Textarea, Table } from '../../components/ui'
import { cn } from '../../lib/utils'
import { Printer, Download, FileSpreadsheet, Receipt } from 'lucide-react'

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
  verified_at?: string
  verified_by_name?: string
  cancelled_at?: string
  cancelled_by_name?: string
  cancellation_reason?: string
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
  selling_price: number
  tax_rate: number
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

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

// normalizeMedName makes prescription text and master names comparable:
// "tripla (churna )" and "Tripla Churna" both become "tripla churna".
const normalizeMedName = (s: string) =>
  (s || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const findMedicine = (list: Medicine[], name: string): Medicine | undefined => {
  const target = normalizeMedName(name)
  if (!target) return undefined
  const exact = list.find((m) => normalizeMedName(m.name) === target)
  if (exact) return exact
  const contains = list.find((m) => {
    const n = normalizeMedName(m.name)
    return n.startsWith(target) || target.startsWith(n)
  })
  if (contains) return contains
  return list.find((m) => {
    const n = normalizeMedName(m.name)
    return n.includes(target) || target.includes(n)
  })
}

const STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'PRESCRIBED', label: 'Prescribed' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'PARTIALLY_DISPENSED', label: 'Partially Dispensed' },
  { key: 'DISPENSED', label: 'Dispensed' },
  { key: 'CANCELLED', label: 'Cancelled' },
]

const statusBadge = (s: string) => {
  if (s === 'DISPENSED') return <Badge color="green">DISPENSED</Badge>
  if (s === 'PARTIALLY_DISPENSED') return <Badge color="amber">PARTIALLY DISPENSED</Badge>
  if (s === 'VERIFIED') return <Badge color="purple">VERIFIED</Badge>
  if (s === 'CANCELLED') return <Badge color="red">CANCELLED</Badge>
  return <Badge color="blue">PRESCRIBED</Badge>
}

// Only verified (or already partially dispensed) prescriptions may be
// dispensed; the backend enforces the same rule under a row lock.
const isDispensable = (status: string) => status === 'VERIFIED' || status === 'PARTIALLY_DISPENSED'

interface PrescriptionActionResponse {
  prescription: Prescription
  duplicate: boolean
}

export default function Dispensing() {
  const [list, setList] = useState<Prescription[] | null>(null)
  const [medicines, setMedicines] = useState<Medicine[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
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
  const [cancelTarget, setCancelTarget] = useState<Prescription | null>(null)
  const [cancelReason, setCancelReason] = useState('')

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

  const loadMedicines = () => {
    api
      .get<{ data: Medicine[] }>('/medicines')
      .then((res) => setMedicines(res.data.data))
      .catch(() => { })
  }

  useEffect(() => {
    loadMedicines()
  }, [])

  const remaining = (item: RxItem) => Math.max(0, item.quantity - item.dispensed_qty)

  const matchingMedicine = useMemo(() => {
    const map: Record<string, string> = {}
    for (const rx of list ?? []) {
      for (const it of rx.items) {
        const match = findMedicine(medicines, it.medicine)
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

  const exportDispensingExcel = () => {
    if (!list || list.length === 0) return
    const headers = ['Sr No', 'Date & Time', 'Patient Name', 'UHID', 'Doctor', 'Medicines Prescribed', 'Status', 'Verified By']
    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Dispensing Register</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1">`
    html += `<tr style="background:#0f766e;color:#ffffff;font-weight:bold;">${headers.map(h => `<th style="padding:6px 10px;">${h}</th>`).join('')}</tr>`
    list.forEach((rx, idx) => {
      const meds = (rx.items || []).map(it => `${it.medicine} (${it.quantity})`).join('; ')
      html += `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${new Date(rx.created_at).toLocaleString('en-IN')}</td>
        <td><b>${rx.patient_name || ''}</b></td>
        <td>${rx.patient_uh_id || ''}</td>
        <td>${rx.doctor_name || ''}</td>
        <td>${meds}</td>
        <td style="text-align:center;">${rx.status}</td>
        <td>${rx.verified_by_name || '—'}</td>
      </tr>`
    })
    html += `</table></body></html>`
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-dispensing-${new Date().toISOString().slice(0, 10)}.xls`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportDispensingCsv = () => {
    if (!list || list.length === 0) return
    const headers = ['Sr No', 'Date', 'Patient Name', 'UHID', 'Doctor', 'Medicines', 'Status', 'Verified By']
    const rows = list.map((rx, idx) => [
      idx + 1,
      new Date(rx.created_at).toISOString().slice(0, 10),
      `"${(rx.patient_name || '').replace(/"/g, '""')}"`,
      rx.patient_uh_id || '',
      `"${(rx.doctor_name || '').replace(/"/g, '""')}"`,
      `"${(rx.items || []).map(it => `${it.medicine} (${it.quantity})`).join('; ').replace(/"/g, '""')}"`,
      rx.status,
      `"${(rx.verified_by_name || '—').replace(/"/g, '""')}"`,
    ])
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-dispensing-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const printDispensingReport = () => {
    if (!list || list.length === 0) return
    const win = window.open('', '_blank')
    if (!win) return
    const rowsHtml = list.map((rx, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${new Date(rx.created_at).toLocaleString('en-IN')}</td>
        <td><strong>${rx.patient_name || ''}</strong><br><small style="color:#64748b">${rx.patient_uh_id || ''}</small></td>
        <td>${rx.doctor_name || ''}</td>
        <td>${(rx.items || []).map(it => `${it.medicine} (Qty: ${it.quantity})`).join(', ')}</td>
        <td style="text-align:center;font-weight:bold;">${rx.status}</td>
        <td>${rx.verified_by_name || '—'}</td>
      </tr>
    `).join('')

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Prescription Dispensing Log</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #1e293b; }
          .header { text-align: center; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
          .h-title { font-size: 18px; font-weight: 800; color: #0f766e; margin: 0; text-transform: uppercase; }
          .h-sub { font-size: 11px; color: #64748b; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-top: 10px; }
          th { background: #0f766e; color: #fff; padding: 6px 8px; text-align: left; font-size: 11px; }
          td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
          tr:nth-child(even) td { background: #f8fafc; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="h-title">Maitri Ayurvedic Medical College & Hospital</div>
          <div class="h-sub">Pharmacy Prescription Dispensing Queue & Log &nbsp;·&nbsp; Printed: ${new Date().toLocaleString('en-IN')}</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th>Date & Time</th>
              <th>Patient</th>
              <th>Prescribed By</th>
              <th>Medicines</th>
              <th style="text-align:center;">Status</th>
              <th>Verified By</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </body>
      </html>
    `)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 350)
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
      loadMedicines()
    } catch (err) {
      setError(errorMessage(err, 'Failed to dispense'))
    } finally {
      setLoading(false)
    }
  }

  const applyAction = (updated: Prescription) => {
    setList(
      (prev) =>
        prev?.map((r) => (r.id === updated.id ? { ...r, ...updated, items: updated.items ?? r.items } : r)) ?? prev,
    )
  }

  const verify = async (rx: Prescription) => {
    setError('')
    setNotice('')
    setLoading(true)
    try {
      const res = await api.post<{ data: PrescriptionActionResponse }>(`/prescriptions/${rx.id}/verify`)
      applyAction(res.data.data.prescription)
      setNotice(
        res.data.data.duplicate
          ? 'Prescription was already verified.'
          : 'Prescription verified — it can now be dispensed.',
      )
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to verify prescription'))
    } finally {
      setLoading(false)
    }
  }

  const submitCancel = async () => {
    if (!cancelTarget) return
    setError('')
    setNotice('')
    const reason = cancelReason.trim()
    if (reason.length < 3) {
      setError('Enter a cancellation reason of at least 3 characters')
      return
    }
    setLoading(true)
    try {
      const res = await api.post<{ data: PrescriptionActionResponse }>(`/prescriptions/${cancelTarget.id}/cancel`, {
        reason,
      })
      applyAction(res.data.data.prescription)
      setNotice(
        res.data.data.duplicate
          ? 'Prescription was already cancelled.'
          : 'Prescription cancelled. Already dispensed medicines and their bill are unchanged.',
      )
      setCancelTarget(null)
      setCancelReason('')
      setOpenId(null)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to cancel prescription'))
    } finally {
      setLoading(false)
    }
  }

  const canCancel = (s: string) =>
    s === 'PRESCRIBED' || s === 'VERIFIED' || s === 'PARTIALLY_DISPENSED'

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
      loadMedicines()
    } catch (err) {
      setError(errorMessage(err, 'Failed to return dispensing'))
    } finally {
      setLoading(false)
    }
  }

  const medicineOptions = (itemId: string, rxId: string) => {
    const rx = list?.find((r) => r.id === rxId)
    const item = rx?.items.find((i) => i.id === itemId)
    const target = normalizeMedName(item?.medicine ?? '')
    const matches = medicines.filter((m) => {
      const n = normalizeMedName(m.name)
      return target !== '' && (n.includes(target) || target.includes(n))
    })
    return matches.length > 0 ? matches : medicines
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</div>}

      {result && (
        <Card className="mb-6">
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <div>
              <h3 className="flex items-center gap-2 font-semibold text-slate-800">
                {result.status === 'REVERSED' ? (
                  <>Returned <Badge color="slate">REVERSED</Badge></>
                ) : (
                  <>
                    Dispensed {result.duplicate ? '(already recorded)' : ''}
                    {result.bill && <Badge color="purple">PHARMACY BILL</Badge>}
                  </>
                )}
              </h3>
              {result.bill && (
                <p className="font-mono text-xs text-slate-500">
                  {result.bill.bill_no} · separate from hospital billing
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {result.bill && (
                <Can permission="bill.print">
                  <button
                    type="button"
                    onClick={() => openDocPrint(`/bills/${result.bill!.id}/print`).catch(() => { })}
                    className="group inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs transition-all hover:border-emerald-300 hover:bg-emerald-100 hover:shadow-sm active:scale-95 cursor-pointer"
                    title="Print Pharmacy Receipt"
                  >
                    <Printer className="h-4 w-4 text-emerald-600 transition-transform group-hover:scale-110" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBillPdf(result.bill!.id, result.bill!.bill_no).catch(() => { })}
                    className="group inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3.5 py-1.5 text-xs font-semibold text-sky-800 shadow-xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:shadow-sm active:scale-95 cursor-pointer"
                    title="Download PDF Bill"
                  >
                    <Download className="h-4 w-4 text-sky-600 transition-transform group-hover:-translate-y-0.5" />
                    <span>Download PDF</span>
                  </button>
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${status === f.key ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'
                  }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={exportDispensingExcel}
              disabled={!list || list.length === 0}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-2xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Export to Excel (.xls)"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={exportDispensingCsv}
              disabled={!list || list.length === 0}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-sky-600 hover:border-sky-300 dark:hover:border-sky-700 shadow-2xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Export to CSV / Download"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={printDispensingReport}
              disabled={!list || list.length === 0}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-2xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Print Dispensing Queue & Log"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!list ? (
          <Spinner label="Loading prescriptions..." />
        ) : list.length === 0 ? (
          <EmptyState message="No prescriptions match this filter" />
        ) : (
          <div className="overflow-x-auto">
            <Table headers={['Date & Time', 'Patient Name', 'UHID', 'Prescribed By', 'Medicines', 'Status', 'Actions']}>
              {list.map((rx) => (
                <Fragment key={rx.id}>
                  <tr className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-3 sm:px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(rx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })},{' '}
                      {new Date(rx.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => open(rx.id)}
                        className="hover:underline cursor-pointer text-left"
                        title="Click to view prescription details"
                      >
                        {rx.patient_name}
                      </button>
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {rx.patient_uh_id || '—'}
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      Dr. {rx.doctor_name}
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                      {(rx.items || []).length > 0 ? (
                        <span title={(rx.items || []).map((it) => `${it.medicine} (${it.quantity})`).join(', ')}>
                          {(rx.items || []).map((it) => `${it.medicine} (${it.quantity})`).join(', ')}
                        </span>
                      ) : (
                        <span className="text-slate-400">No medicines</span>
                      )}
                    </td>
                    <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-center">
                      {statusBadge(rx.status)}
                    </td>
                    <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => open(rx.id)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium shadow-2xs transition-all cursor-pointer',
                            openId === rx.id
                              ? 'border border-slate-300 bg-slate-100 text-slate-700'
                              : isDispensable(rx.status)
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                              : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          )}
                        >
                          {openId === rx.id ? 'Close' : isDispensable(rx.status) ? 'Dispense' : 'View'}
                        </button>
                        <Can permission="prescription.print">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openPrescriptionPrint(rx.id).catch(() => { })
                            }}
                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 text-slate-600 shadow-2xs transition-all cursor-pointer"
                            title="Print Prescription (Rx)"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                      </div>
                    </td>
                  </tr>

                  {openId === rx.id && (
                    <tr key={`${rx.id}-detail`} className="border-t border-slate-200 bg-slate-50/70">
                      <td colSpan={7} className="px-4 sm:px-6 py-4">
                    <LifecyclePanel
                      rx={rx}
                      loading={loading}
                      onVerify={() => verify(rx)}
                      onCancel={() => {
                        setCancelTarget(rx)
                        setCancelReason('')
                      }}
                      canCancel={canCancel(rx.status)}
                    />
                    {rx.status === 'CANCELLED' ? (
                      <p className="mt-3 text-sm text-red-700">
                        Dispensing is blocked because this prescription was cancelled.
                      </p>
                    ) : rx.status === 'DISPENSED' ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800">
                        <div>
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            This prescription is fully dispensed — all medicines issued.
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Stock deducted automatically via FEFO. You can re-print the prescription or access the pharmacy bill.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openPrescriptionPrint(rx.id).catch(() => { })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition-all cursor-pointer"
                            title="Print Doctor's Prescription Slip"
                          >
                            <Printer className="h-3.5 w-3.5 text-slate-500" />
                            <span>Print Prescription</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              window.location.href = `/admin/pharmacy?tab=billing&search=${encodeURIComponent(rx.patient_uh_id || rx.patient_name)}`
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                            title="View / Print Pharmacy Invoice (PHARM series)"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span>View / Print Bill</span>
                          </button>
                        </div>
                      </div>
                    ) : !isDispensable(rx.status) ? (
                      <p className="mt-3 text-sm text-amber-700">
                        This prescription must be verified before any medicine can be dispensed.
                      </p>
                    ) : rx.items.length === 0 ? (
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
                                      {m.name} ({m.batch_number || 'no batch'} · {m.stock_qty} {m.unit} · ₹
                                      {(m.selling_price ?? 0).toFixed(2)}
                                      {m.expiry_date ? ` · exp ${new Date(m.expiry_date).toLocaleDateString('en-IN')}` : ''})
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
                        <BillEstimate
                          rx={rx}
                          medicines={medicines}
                          selections={medSelections}
                          quantities={quantities}
                          discount={discount}
                          amountPaid={amountPaid}
                        />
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
                            Stock is deducted FEFO automatically. A <strong>separate pharmacy bill</strong> (PHARM
                            series) is generated — it never touches the hospital bill.
                          </p>
                        </div>
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" onClick={() => setOpenId(null)}>
                            Close
                          </Button>
                          <Button onClick={() => dispense(rx)} disabled={loading}>
                            {loading ? 'Dispensing...' : 'Dispense'}
                          </Button>
                        </div>
                      </div>
                    )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </Table>
          </div>
        )}
      </Card>

      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-prescription-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="border-b border-slate-200 p-4">
              <h3 id="cancel-prescription-title" className="font-semibold text-slate-800">
                Cancel prescription
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {cancelTarget.patient_name} · <span className="font-mono text-xs">{cancelTarget.patient_uh_id}</span>
              </p>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-sm text-slate-600">
                {cancelTarget.status === 'PARTIALLY_DISPENSED'
                  ? 'Medicines already dispensed, their stock movements and the pharmacy bill stay intact. Only the remaining quantity is cancelled.'
                  : 'This prescription will stop being dispensable. The change is permanently recorded in the audit history.'}
              </p>
              <div>
                <label htmlFor="cancel-reason" className="mb-1 block text-xs font-medium text-slate-500">
                  Cancellation reason (required)
                </label>
                <Textarea
                  id="cancel-reason"
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Patient refused treatment, duplicate prescription, adverse drug interaction..."
                  autoFocus
                />
                <p className="mt-1 text-xs text-slate-400">Minimum 3 characters.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
              <Button
                variant="secondary"
                onClick={() => {
                  setCancelTarget(null)
                  setCancelReason('')
                }}
                disabled={loading}
              >
                Keep prescription
              </Button>
              <Button variant="danger" onClick={submitCancel} disabled={loading || cancelReason.trim().length < 3}>
                {loading ? 'Cancelling...' : 'Confirm cancellation'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// LifecyclePanel shows verification/cancellation details and the actions that
// are valid for the current status. The backend enforces the same rules.
function LifecyclePanel({
  rx,
  loading,
  onVerify,
  onCancel,
  canCancel,
}: {
  rx: Prescription
  loading: boolean
  onVerify: () => void
  onCancel: () => void
  canCancel: boolean
}) {
  const verified = rx.status === 'VERIFIED' || !!rx.verified_at
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-sm">
          {verified && (
            <p className="text-slate-600">
              <span className="font-medium text-purple-700">Verified</span>
              {rx.verified_by_name ? ` by ${rx.verified_by_name}` : ''}
              {rx.verified_at ? ` on ${new Date(rx.verified_at).toLocaleString()}` : ''}
            </p>
          )}
          {rx.cancelled_at && (
            <div className="text-red-700">
              <p>
                <span className="font-medium">Cancelled</span>
                {rx.cancelled_by_name ? ` by ${rx.cancelled_by_name}` : ''}
                {rx.cancelled_at ? ` on ${new Date(rx.cancelled_at).toLocaleString()}` : ''}
              </p>
              {rx.cancellation_reason && <p className="text-sm">Reason: {rx.cancellation_reason}</p>}
            </div>
          )}
          {!verified && !rx.cancelled_at && <p className="text-slate-500">Awaiting pharmacy verification.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {rx.status === 'PRESCRIBED' && (
            <Can permission="prescription.verify">
              <Button onClick={onVerify} disabled={loading}>
                {loading ? 'Verifying...' : 'Verify Prescription'}
              </Button>
            </Can>
          )}
          {canCancel && (
            <Can permission="prescription.cancel">
              <Button variant="danger" onClick={onCancel} disabled={loading}>
                Cancel Prescription
              </Button>
            </Can>
          )}
        </div>
      </div>
    </div>
  )
}

// BillEstimate shows the pharmacist exactly what the patient will be charged
// before stock is deducted. Prices come from the medicine master (batch prices
// can vary slightly, so the final bill is authoritative).
function BillEstimate({
  rx,
  medicines,
  selections,
  quantities,
  discount,
  amountPaid,
}: {
  rx: Prescription
  medicines: Medicine[]
  selections: Record<string, string>
  quantities: Record<string, string>
  discount: string
  amountPaid: string
}) {
  const lines = rx.items
    .map((it) => {
      const med = medicines.find((m) => m.id === selections[it.id])
      const qty = Number(quantities[it.id]) || 0
      const price = med?.selling_price ?? 0
      const taxRate = med?.tax_rate ?? 0
      const base = round2(qty * price)
      const tax = round2((base * taxRate) / 100)
      return { id: it.id, name: it.medicine, qty, base, tax, linked: !!med }
    })
    .filter((l) => l.qty > 0)

  const subtotal = round2(lines.reduce((s, l) => s + l.base, 0))
  const tax = round2(lines.reduce((s, l) => s + l.tax, 0))
  const disc = Math.min(Math.max(Number(discount) || 0, 0), round2(subtotal + tax))
  const net = round2(Math.max(0, subtotal + tax - disc))
  const paid = amountPaid === '' ? net : Math.min(Math.max(Number(amountPaid) || 0, 0), net)
  const due = round2(net - paid)
  const unlinked = lines.filter((l) => !l.linked).length

  if (lines.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3 text-sm text-slate-500">
        Enter a quantity and pick stock for at least one medicine to see the patient bill.
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estimated patient bill</p>
        <Badge color="purple">PHARMACY ONLY</Badge>
      </div>
      <div className="space-y-1 text-sm">
        {lines.map((l) => (
          <div key={l.id} className="flex items-center justify-between gap-2">
            <span className={l.linked ? 'text-slate-700' : 'text-amber-700'}>
              {l.name} <span className="text-xs text-slate-400">× {l.qty}</span>
            </span>
            <span className="text-slate-700">{inr(l.base + l.tax)}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-sm">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span>{inr(subtotal)}</span>
        </div>
        <div className="flex justify-between text-slate-600">
          <span>Tax</span>
          <span>{inr(tax)}</span>
        </div>
        {disc > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>Discount</span>
            <span>-{inr(disc)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold text-slate-800">
          <span>Net payable</span>
          <span>{inr(net)}</span>
        </div>
        <div className="flex justify-between text-emerald-700">
          <span>Received</span>
          <span>{inr(paid)}</span>
        </div>
        <div className={`flex justify-between font-medium ${due > 0 ? 'text-red-600' : 'text-slate-500'}`}>
          <span>Balance due</span>
          <span>{inr(due)}</span>
        </div>
      </div>
      {unlinked > 0 && (
        <p className="mt-2 text-xs text-amber-700">
          {unlinked} line{unlinked > 1 ? 's' : ''} has no stock link — select a medicine above or the bill will be
          incomplete.
        </p>
      )}
    </div>
  )
}
