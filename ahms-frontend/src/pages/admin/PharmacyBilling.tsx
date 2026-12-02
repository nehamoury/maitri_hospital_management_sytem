import { Fragment, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errorMessage, downloadBillPdf, openDocPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, Button, Input, Select, Field } from '../../components/ui'
import { Printer, Download, FileSpreadsheet } from 'lucide-react'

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
  { key: 'all', label: 'All time' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 days' },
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
  const [searchParams] = useSearchParams()
  const initialSearch = searchParams.get('search') || ''

  const [bills, setBills] = useState<PharmacyBill[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState(initialSearch)
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState<Period>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [detail, setDetail] = useState<PharmacyBill | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [loading, setLoading] = useState(false)

  const [payAmt, setPayAmt] = useState('')
  const [payMethod, setPayMethod] = useState('CASH')
  const [payRef, setPayRef] = useState('')

  // Sync search state if URL search query changes
  useEffect(() => {
    const q = searchParams.get('search')
    if (q !== null && q !== search) {
      setSearch(q)
      setPeriod('all')
    }
  }, [searchParams])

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
    if (period === 'all' || search.trim()) return bills
    const from = period === 'today' ? startOfToday() : new Date(Date.now() - 6 * 86400000)
    if (period === 'week') from.setHours(0, 0, 0, 0)
    return bills.filter((b) => new Date(b.created_at).getTime() >= from.getTime())
  }, [bills, period, search])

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

  const printBill = (id: string) => openDocPrint(`/bills/${id}/print`).catch(() => { })

  const exportExcel = () => {
    if (!visible || visible.length === 0) return
    const headers = ['Sr No', 'Bill No', 'Date & Time', 'Patient Name', 'Patient UHID', 'Billed By', 'Total Amount (₹)', 'Discount (₹)', 'Net Amount (₹)', 'Paid (₹)', 'Due (₹)', 'Payment Status']
    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Pharmacy Bills</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1">`
    html += `<tr style="background:#0f766e;color:#ffffff;font-weight:bold;">${headers.map(h => `<th style="padding:6px 10px;">${h}</th>`).join('')}</tr>`
    visible.forEach((b, idx) => {
      html += `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><b>${b.bill_no}</b></td>
        <td>${new Date(b.created_at).toLocaleString('en-IN')}</td>
        <td>${b.patient_name || ''}</td>
        <td>${b.patient_uhid || ''}</td>
        <td>${b.billed_by || ''}</td>
        <td style="text-align:right;">${(b.total_amount ?? 0).toFixed(2)}</td>
        <td style="text-align:right;">${(b.discount ?? 0).toFixed(2)}</td>
        <td style="text-align:right;font-weight:bold;">${(b.net_amount ?? 0).toFixed(2)}</td>
        <td style="text-align:right;color:#059669;">${(b.paid_amount ?? 0).toFixed(2)}</td>
        <td style="text-align:right;color:#dc2626;">${(b.due_amount ?? 0).toFixed(2)}</td>
        <td style="text-align:center;">${b.payment_status}</td>
      </tr>`
    })
    html += `</table></body></html>`
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-bills-${new Date().toISOString().slice(0, 10)}.xls`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportCsv = () => {
    if (!visible || visible.length === 0) return
    const headers = ['Sr No', 'Bill No', 'Date', 'Patient Name', 'Patient UHID', 'Billed By', 'Total', 'Discount', 'Net Amount', 'Paid Amount', 'Due Amount', 'Status']
    const rows = visible.map((b, idx) => [
      idx + 1,
      b.bill_no,
      new Date(b.created_at).toISOString().slice(0, 10),
      `"${(b.patient_name || '').replace(/"/g, '""')}"`,
      b.patient_uhid || '',
      `"${(b.billed_by || '').replace(/"/g, '""')}"`,
      b.total_amount ?? 0,
      b.discount ?? 0,
      b.net_amount ?? 0,
      b.paid_amount ?? 0,
      b.due_amount ?? 0,
      b.payment_status,
    ])
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-bills-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const printSalesReport = () => {
    if (!visible || visible.length === 0) return
    const win = window.open('', '_blank')
    if (!win) return
    const rowsHtml = visible.map((b, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${b.bill_no}</strong></td>
        <td>${new Date(b.created_at).toLocaleString('en-IN')}</td>
        <td>${b.patient_name || ''} <small style="color:#64748b">(${b.patient_uhid || ''})</small></td>
        <td style="text-align:right;">${inr(b.net_amount)}</td>
        <td style="text-align:right;color:#059669;">${inr(b.paid_amount)}</td>
        <td style="text-align:right;color:#dc2626;">${inr(b.due_amount)}</td>
        <td style="text-align:center;">${b.payment_status}</td>
      </tr>
    `).join('')

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Pharmacy Sales Register</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #1e293b; }
          .header { text-align: center; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
          .h-title { font-size: 18px; font-weight: 800; color: #0f766e; margin: 0; text-transform: uppercase; }
          .h-sub { font-size: 11px; color: #64748b; margin-top: 4px; }
          .summary { display: flex; justify-content: space-around; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px; margin: 12px 0; border-radius: 6px; font-size: 12px; }
          .summary div { text-align: center; }
          .summary span { display: block; font-size: 14px; font-weight: bold; color: #0f766e; }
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
          <div class="h-sub">Pharmacy Sales & Billing Register &nbsp;·&nbsp; Printed: ${new Date().toLocaleString('en-IN')}</div>
        </div>
        <div class="summary">
          <div>Bills: <span>${totals.bills}</span></div>
          <div>Total Sales: <span>${inr(totals.net)}</span></div>
          <div>Collected: <span style="color:#059669;">${inr(totals.paid)}</span></div>
          <div>Outstanding Due: <span style="color:#dc2626;">${inr(totals.due)}</span></div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th>Bill No</th>
              <th>Date & Time</th>
              <th>Patient</th>
              <th style="text-align:right;">Net (₹)</th>
              <th style="text-align:right;">Paid (₹)</th>
              <th style="text-align:right;">Due (₹)</th>
              <th style="text-align:center;">Status</th>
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${status === f.key ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'
                  }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={exportExcel}
              disabled={!visible || visible.length === 0}
              className="inline-flex items-center gap-1.5"
              title="Export Sales Register to Excel (.xls)"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>Export Excel</span>
            </Button>
            <Button
              variant="secondary"
              onClick={exportCsv}
              disabled={!visible || visible.length === 0}
              className="inline-flex items-center gap-1.5"
              title="Export to CSV"
            >
              <Download className="h-4 w-4 text-slate-600" />
              <span>CSV</span>
            </Button>
            <Button
              variant="secondary"
              onClick={printSalesReport}
              disabled={!visible || visible.length === 0}
              className="inline-flex items-center gap-1.5"
              title="Print Sales & Billing Register"
            >
              <Printer className="h-4 w-4 text-indigo-600" />
              <span>Print Register</span>
            </Button>
          </div>
        </div>

        {!bills ? (
          <Spinner label="Loading pharmacy bills..." />
        ) : visible.length === 0 ? (
          <EmptyState message="No pharmacy bills in this period" />
        ) : (
          <div className="overflow-x-auto">
            <Table headers={['Bill No', 'Date & Time', 'Patient Name', 'UHID', 'Billed By', 'Total', 'Paid', 'Due', 'Status', 'Actions']}>
              {visible.map((b) => (
                <Fragment key={b.id}>
                  <tr className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-3 sm:px-4 py-3 font-mono text-xs font-semibold text-emerald-700 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetails(b.id)}
                        className="hover:underline cursor-pointer text-left"
                        title="Click to view bill items"
                      >
                        {b.bill_no}
                      </button>
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(b.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })},{' '}
                      {new Date(b.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                      {b.patient_name}
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {b.patient_uhid || '—'}
                    </td>
                    <td className="px-3 sm:px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {b.billed_by || '—'}
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-medium text-slate-800 whitespace-nowrap text-right">
                      {inr(b.net_amount)}
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-medium text-emerald-700 whitespace-nowrap text-right">
                      {inr(b.paid_amount)}
                    </td>
                    <td className={`px-3 sm:px-4 py-3 font-medium whitespace-nowrap text-right ${b.due_amount > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                      {b.due_amount > 0 ? inr(b.due_amount) : '₹0.00'}
                    </td>
                    <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-center">
                      <Badge color={statusColor(b.payment_status)}>{b.payment_status}</Badge>
                    </td>
                    <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition-all cursor-pointer"
                        >
                          {openId === b.id ? 'Close' : 'Items'}
                        </button>
                        <Can permission="bill.print">
                          <button
                            type="button"
                            onClick={() => printBill(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 shadow-2xs transition-all cursor-pointer"
                            title="Print Pharmacy Bill"
                          >
                            <Printer className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Print</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadBillPdf(b.id, b.bill_no).catch((err) => setError(errorMessage(err, 'Failed to download PDF')))}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 shadow-2xs transition-all cursor-pointer"
                            title="Download PDF"
                          >
                            <Download className="h-3.5 w-3.5 text-sky-600" />
                            <span>PDF</span>
                          </button>
                        </Can>
                      </div>
                    </td>
                  </tr>

                  {openId === b.id && (
                    <tr key={`${b.id}-detail`} className="border-t border-slate-200 bg-slate-50/70">
                      <td colSpan={10} className="p-4 sm:p-6">
                        {detailLoading || !detail ? (
                          <Spinner label="Loading bill..." />
                        ) : (
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
                              <div>
                                <h4 className="text-sm font-semibold text-slate-800">Bill Breakdown & Items</h4>
                                <p className="text-xs text-slate-500">Itemized list of dispensed medicines and payment record</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Can permission="bill.print">
                                  <button
                                    type="button"
                                    onClick={() => printBill(detail.id)}
                                    className="group inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs transition-all hover:border-emerald-300 hover:bg-emerald-100 hover:shadow-xs active:scale-95 cursor-pointer"
                                    title="Print Pharmacy Invoice / Receipt"
                                  >
                                    <Printer className="h-4 w-4 text-emerald-600 transition-transform group-hover:scale-110" />
                                    <span>Print / Receipt</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadBillPdf(detail.id, detail.bill_no).catch(() => { })}
                                    className="group inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/90 px-3.5 py-1.5 text-xs font-semibold text-sky-800 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:shadow-xs active:scale-95 cursor-pointer"
                                    title="Download PDF Bill"
                                  >
                                    <Download className="h-4 w-4 text-sky-600 transition-transform group-hover:-translate-y-0.5" />
                                    <span>Download PDF</span>
                                  </button>
                                </Can>
                              </div>
                            </div>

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
                                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                                    No outstanding balance on this invoice.
                                  </div>
                                )}
                              </div>
                            </div>

                            {(detail.payments ?? []).length > 0 && (
                              <div className="rounded-lg border border-slate-200 bg-white p-4">
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Payment Transactions ({detail.payments?.length})
                                </p>
                                <Table headers={['Time', 'Method', 'Reference', 'Amount']}>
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
