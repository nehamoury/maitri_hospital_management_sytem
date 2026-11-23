import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can, useCan } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'
import { FileSpreadsheet, Download, Printer } from 'lucide-react'
import Dispensing from './Dispensing'
import Purchasing from './Purchasing'
import Suppliers from './Suppliers'
import PharmacyAlerts from './PharmacyAlerts'
import PharmacyIPDOrdersPanel from './pharmacy/PharmacyIPDOrdersPanel'
import PharmacyBilling from './PharmacyBilling'

interface Medicine {
  id: string
  name: string
  generic_name: string
  brand_name: string
  category: string
  manufacturer: string
  medicine_type: string
  strength: string
  dosage_form: string
  formulation: string
  unit: string
  purchase_unit: string
  pack_size: number
  selling_price: number
  purchase_price: number
  tax_rate: number
  stock_qty: number
  low_stock_threshold: number
  reorder_level: number
  is_active: boolean
  low_stock: boolean
  out_of_stock: boolean
  is_expired: boolean
  near_expiry: boolean
}

interface Supplier {
  id: string
  name: string
}

interface Batch {
  id: string
  batch_number: string
  expiry_date: string
  purchase_price: number
  selling_price?: number
  supplier_id?: string
  notes?: string
  received_qty: number
  remaining_qty: number
  status: string
  is_expired: boolean
  near_expiry: boolean
  dispensable: boolean
}

const emptyForm = {
  name: '', generic_name: '', brand_name: '', category: '', manufacturer: '', medicine_type: '',
  strength: '', formulation: '', unit: '', purchase_unit: '', pack_size: '', selling_price: '',
  tax_rate: '', low_stock_threshold: '', reorder_level: '', batch_number: '', expiry_date: '', stock_qty: '',
}

const emptyReceive = {
  medicine_id: '', batch_number: '', expiry_date: '', quantity: '', purchase_price: '',
  selling_price: '', supplier_id: '', reference: '', notes: '',
}

type PharmacyTab = 'inventory' | 'dispensing' | 'billing' | 'purchasing' | 'suppliers' | 'alerts' | 'ipd'

// Dashboard quick-links and the sidebar use friendly names (?tab=dispense,
// ?tab=purchases …); normalize them onto the real tab keys.
const TAB_ALIASES: Record<string, PharmacyTab> = {
  inventory: 'inventory', stock: 'inventory', medicines: 'inventory', medicine: 'inventory', batches: 'inventory',
  dispensing: 'dispensing', dispense: 'dispensing', queue: 'dispensing', prescriptions: 'dispensing',
  billing: 'billing', bills: 'billing', sales: 'billing',
  purchasing: 'purchasing', purchases: 'purchasing', purchase: 'purchasing',
  suppliers: 'suppliers',
  alerts: 'alerts', expiry: 'alerts',
  ipd: 'ipd',
}

function normalizeTab(value: string | null): PharmacyTab | null {
  if (!value) return null
  return TAB_ALIASES[value.toLowerCase()] ?? null
}

export default function Pharmacy() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { can } = useCan()
  const requestedTab: PharmacyTab = normalizeTab(searchParams.get('tab')) ?? 'inventory'
  // A deep link cannot bypass a tab permission the user does not hold.
  const TAB_PERMS: Partial<Record<PharmacyTab, string>> = {
    alerts: 'pharmacy.view',
    dispensing: 'pharmacy.dispense',
    billing: 'billing.view',
    purchasing: 'pharmacy.view',
    suppliers: 'pharmacy.view',
    ipd: 'ipd.medication.view',
  }
  const tab: PharmacyTab =
    TAB_PERMS[requestedTab] && !can(TAB_PERMS[requestedTab]!) ? 'inventory' : requestedTab
  // Tab changes are written back to the URL so deep links and refreshes keep
  // the user on the same tab.
  const setTab = (next: PharmacyTab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'inventory') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }
  const [medicines, setMedicines] = useState<Medicine[] | null>(null)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'low' | 'near' | 'expired'>('all')
  const [form, setForm] = useState(emptyForm)

  // Edit medicine (name, price, thresholds, unit, status).
  const [editFor, setEditFor] = useState<Medicine | null>(null)
  const [editForm, setEditForm] = useState({ name: '', selling_price: '', low_stock_threshold: '', reorder_level: '', unit: '', is_active: true })

  // Manual stock receipt: always books into a batch.
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [receiveForm, setReceiveForm] = useState(emptyReceive)

  const [batchesFor, setBatchesFor] = useState<Medicine | null>(null)
  const [batches, setBatches] = useState<Batch[] | null>(null)
  const [adjustPick, setAdjustPick] = useState<{ medicine: Medicine; batches: Batch[] } | null>(null)
  const [adjustBatchId, setAdjustBatchId] = useState('')
  const [adjustForm, setAdjustForm] = useState({ quantity: '', reason: '', kind: 'WRITE_OFF' })

  const load = () => {
    const params: Record<string, string> = {}
    if (search) params.search = search
    if (filter === 'low') params.low_stock = 'true'
    if (filter === 'near') params.near_expiry = 'true'
    if (filter === 'expired') params.expired = 'true'
    api
      .get<{ data: Medicine[] }>('/medicines', { params })
      .then((res) => setMedicines(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load medicines')))
  }

  useEffect(load, [search, filter])

  useEffect(() => {
    api.get<{ data: Supplier[] }>('/suppliers')
      .then((res) => setSuppliers(res.data.data))
      .catch(() => {})
  }, [])

  const openBatches = (m: Medicine) => {
    setBatchesFor(m)
    setBatches(null)
    api.get<{ data: Batch[] }>(`/medicines/${m.id}/batches`)
      .then((res) => setBatches(res.data.data))
      .catch((err) => { setError(errorMessage(err, 'Failed to load batches')); setBatches([]) })
  }

  const openEdit = (m: Medicine) => {
    setError('')
    setNotice('')
    setEditFor(m)
    setEditForm({
      name: m.name,
      selling_price: String(m.selling_price ?? 0),
      low_stock_threshold: String(m.low_stock_threshold ?? 0),
      reorder_level: String(m.reorder_level ?? 0),
      unit: m.unit ?? '',
      is_active: m.is_active,
    })
  }

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editFor) return
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/medicines/${editFor.id}`, {
        name: editForm.name.trim(),
        generic_name: editFor.generic_name,
        brand_name: editFor.brand_name,
        category: editFor.category,
        manufacturer: editFor.manufacturer,
        medicine_type: editFor.medicine_type,
        strength: editFor.strength,
        dosage_form: editFor.dosage_form,
        formulation: editFor.formulation,
        unit: editForm.unit,
        purchase_unit: editFor.purchase_unit,
        pack_size: editFor.pack_size,
        selling_price: Number(editForm.selling_price) || 0,
        tax_rate: editFor.tax_rate,
        low_stock_threshold: Number(editForm.low_stock_threshold) || 0,
        reorder_level: Number(editForm.reorder_level) || 0,
        is_active: editForm.is_active,
      })
      setNotice(`Medicine "${editForm.name}" updated`)
      setEditFor(null)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update medicine'))
    } finally {
      setLoading(false)
    }
  }

  const openReceive = (m?: Medicine) => {
    setError('')
    setNotice('')
    setShowForm(false)
    setReceiveOpen(true)
    setReceiveForm({
      ...emptyReceive,
      medicine_id: m?.id ?? medicines?.[0]?.id ?? '',
      purchase_price: m ? String(m.purchase_price ?? 0) : '',
      selling_price: m ? String(m.selling_price ?? 0) : '',
    })
  }

  // Open "Add Stock" for a medicine coming from the Alerts tab, where the row
  // may not be part of the currently filtered inventory list.
  const receiveById = (medicineId: string) => {
    const m = medicines?.find((x) => x.id === medicineId)
    setTab('inventory')
    setError('')
    setNotice('')
    setShowForm(false)
    setReceiveOpen(true)
    setReceiveForm({
      ...emptyReceive,
      medicine_id: medicineId,
      purchase_price: m ? String(m.purchase_price ?? 0) : '',
      selling_price: m ? String(m.selling_price ?? 0) : '',
    })
  }

  const submitReceive = async (e: React.FormEvent) => {
    e.preventDefault()
    const med = medicines?.find((m) => m.id === receiveForm.medicine_id)
    if (!med) {
      setError('Select a medicine')
      return
    }
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/medicines/${med.id}/receive`, {
        quantity: Number(receiveForm.quantity),
        batch_number: receiveForm.batch_number.trim(),
        expiry_date: receiveForm.expiry_date || undefined,
        purchase_price: Number(receiveForm.purchase_price) || 0,
        selling_price: receiveForm.selling_price === '' ? undefined : Number(receiveForm.selling_price),
        supplier_id: receiveForm.supplier_id || undefined,
        reference: receiveForm.reference.trim() || undefined,
        notes: receiveForm.notes.trim() || undefined,
      })
      setNotice(`${receiveForm.quantity} ${med.unit} received into batch ${receiveForm.batch_number}`)
      setReceiveOpen(false)
      setReceiveForm(emptyReceive)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to receive stock'))
    } finally {
      setLoading(false)
    }
  }

  const openAdjustPicker = (m: Medicine, preselectBatchId?: string) => {
    setError('')
    setNotice('')
    setAdjustPick({ medicine: m, batches: [] })
    setAdjustForm({ quantity: '', reason: '', kind: 'WRITE_OFF' })
    setAdjustBatchId(preselectBatchId ?? '')
    api.get<{ data: Batch[] }>(`/medicines/${m.id}/batches`)
      .then((res) => {
        const list = res.data.data
        setAdjustPick({ medicine: m, batches: list })
        if (!preselectBatchId) {
          const first = list.find((b) => b.remaining_qty > 0) ?? list[0]
          setAdjustBatchId(first?.id ?? '')
        }
      })
      .catch((err) => { setError(errorMessage(err, 'Failed to load batches')); setAdjustPick({ medicine: m, batches: [] }) })
  }

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adjustPick) return
    const batch = adjustPick.batches.find((b) => b.id === adjustBatchId)
    if (!batch) {
      setError('Select a batch to adjust')
      return
    }
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const entered = Number(adjustForm.quantity)
      // Write-off / expiry remove stock, so send them as a negative delta.
      // An approved recount is signed and passed through as entered.
      const quantity = adjustForm.kind === 'ADJUSTMENT' ? entered : -Math.abs(entered)
      await api.post(`/batches/${batch.id}/adjust`, {
        quantity,
        reason: adjustForm.reason,
        kind: adjustForm.kind,
      })
      openAdjustPicker(adjustPick.medicine, batch.id)
      setNotice(`Batch ${batch.batch_number} adjusted by ${quantity} ${adjustPick.medicine.unit}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to adjust batch'))
    } finally {
      setLoading(false)
    }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setNotice('')
    try {
      await api.post('/medicines', {
        name: form.name,
        generic_name: form.generic_name,
        brand_name: form.brand_name,
        category: form.category,
        manufacturer: form.manufacturer,
        medicine_type: form.medicine_type,
        strength: form.strength,
        formulation: form.formulation,
        unit: form.unit,
        purchase_unit: form.purchase_unit,
        pack_size: Number(form.pack_size) || 1,
        selling_price: Number(form.selling_price) || 0,
        tax_rate: Number(form.tax_rate) || 0,
        low_stock_threshold: Number(form.low_stock_threshold) || 0,
        reorder_level: Number(form.reorder_level) || 0,
        batch_number: form.batch_number,
        expiry_date: form.expiry_date || undefined,
        stock_qty: Number(form.stock_qty) || 0,
      })
      setNotice(`Medicine "${form.name}" added`)
      setShowForm(false)
      setForm(emptyForm)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to create medicine'))
    } finally {
      setLoading(false)
    }
  }

  const filters = [
    { key: 'all' as const, label: 'All' },
    { key: 'low' as const, label: 'Low Stock' },
    { key: 'near' as const, label: 'Near Expiry' },
    { key: 'expired' as const, label: 'Expired' },
  ]

  const summary = useMemo(() => {
    const list = medicines ?? []
    const value = list.reduce((s, m) => s + (m.purchase_price ?? 0) * (m.stock_qty ?? 0), 0)
    const retail = list.reduce((s, m) => s + (m.selling_price ?? 0) * (m.stock_qty ?? 0), 0)
    return {
      total: list.length,
      value,
      retail,
      low: list.filter((m) => m.low_stock && !m.out_of_stock).length,
      out: list.filter((m) => m.out_of_stock).length,
      expiring: list.filter((m) => m.near_expiry || m.is_expired).length,
    }
  }, [medicines])

  // Export the currently loaded inventory so the store can reorder offline or
  // hand a stock sheet to the auditor.
  const exportCsv = () => {
    const rows = [
      ['Name', 'Generic', 'Type', 'Strength', 'Unit', 'Selling Price', 'Stock', 'Min Stock', 'Reorder Level', 'Status'],
      ...(medicines ?? []).map((m) => [
        m.name,
        m.generic_name,
        m.medicine_type,
        m.strength,
        m.unit,
        String(m.selling_price ?? 0),
        String(m.stock_qty ?? 0),
        String(m.low_stock_threshold ?? 0),
        String(m.reorder_level ?? 0),
        m.out_of_stock ? 'OUT OF STOCK' : m.low_stock ? 'LOW' : m.is_active ? 'ACTIVE' : 'INACTIVE',
      ]),
    ]
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-stock-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportExcel = () => {
    if (!medicines || medicines.length === 0) return
    const headers = ['Sr No', 'Medicine Name', 'Generic Name', 'Type', 'Strength', 'Formulation', 'Unit', 'Selling Price (₹)', 'Current Stock', 'Min Threshold', 'Reorder Level', 'Status']
    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Pharmacy Stock</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1">`
    html += `<tr style="background:#0f766e;color:#ffffff;font-weight:bold;">${headers.map(h => `<th style="padding:6px 10px;">${h}</th>`).join('')}</tr>`
    medicines.forEach((m, idx) => {
      const status = m.out_of_stock ? 'OUT OF STOCK' : m.low_stock ? 'LOW STOCK' : m.is_active ? 'ACTIVE' : 'INACTIVE'
      html += `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><b>${m.name || ''}</b></td>
        <td>${m.generic_name || ''}</td>
        <td>${m.medicine_type || ''}</td>
        <td>${m.strength || ''}</td>
        <td>${m.formulation || ''}</td>
        <td>${m.unit || ''}</td>
        <td style="text-align:right;">${(m.selling_price ?? 0).toFixed(2)}</td>
        <td style="text-align:center;font-weight:bold;">${m.stock_qty ?? 0}</td>
        <td style="text-align:center;">${m.low_stock_threshold ?? 0}</td>
        <td style="text-align:center;">${m.reorder_level ?? 0}</td>
        <td style="text-align:center;">${status}</td>
      </tr>`
    })
    html += `</table></body></html>`
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `pharmacy-stock-${new Date().toISOString().slice(0, 10)}.xls`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const printStockReport = () => {
    if (!medicines || medicines.length === 0) return
    const win = window.open('', '_blank')
    if (!win) return
    const rowsHtml = medicines.map((m, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${m.name}</strong>${m.generic_name ? `<br><small style="color:#64748b">${m.generic_name}</small>` : ''}</td>
        <td>${m.formulation || m.medicine_type || '—'}</td>
        <td style="text-align:center;">${m.unit || 'unit'}</td>
        <td style="text-align:right;">₹${(m.selling_price || 0).toFixed(2)}</td>
        <td style="text-align:center;font-weight:bold;color:${m.out_of_stock ? '#dc2626' : m.low_stock ? '#d97706' : '#059669'};">${m.stock_qty || 0}</td>
        <td style="text-align:center;">${m.low_stock_threshold || 0}</td>
        <td style="text-align:center;">${m.out_of_stock ? 'OUT OF STOCK' : m.low_stock ? 'LOW STOCK' : 'AVAILABLE'}</td>
      </tr>
    `).join('')

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Pharmacy Stock Report</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; color: #1e293b; }
          .header { text-align: center; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
          .h-title { font-size: 18px; font-weight: 800; color: #0f766e; margin: 0; text-transform: uppercase; }
          .h-sub { font-size: 11px; color: #64748b; margin-top: 4px; }
          .h-badge { font-size: 13px; font-weight: bold; margin-top: 8px; color: #334155; }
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
          <div class="h-sub">Pharmacy Stock & Inventory Status Report &nbsp;·&nbsp; Printed: ${new Date().toLocaleString('en-IN')}</div>
          <div class="h-badge">CURRENT STOCK AUDIT REGISTER (${medicines.length} ITEMS)</div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:30px;text-align:center;">#</th>
              <th>Medicine Name</th>
              <th>Formulation</th>
              <th style="text-align:center;">Unit</th>
              <th style="text-align:right;">Rate (₹)</th>
              <th style="text-align:center;">Current Stock</th>
              <th style="text-align:center;">Threshold</th>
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

  const tabs: { key: typeof tab; label: string; perm?: string }[] = [
    { key: 'inventory', label: 'Inventory' },
    { key: 'alerts', label: 'Alerts', perm: 'pharmacy.view' },
    { key: 'dispensing', label: 'Dispensing', perm: 'pharmacy.dispense' },
    { key: 'billing', label: 'Billing', perm: 'billing.view' },
    { key: 'purchasing', label: 'Purchasing', perm: 'pharmacy.view' },
    { key: 'suppliers', label: 'Suppliers', perm: 'pharmacy.view' },
    { key: 'ipd', label: 'IPD Medication Orders', perm: 'ipd.medication.view' },
  ]

  return (
    <div>
      <PageHeader
        title="Pharmacy"
        subtitle="Medicine master, batch-wise stock, dispensing and separate pharmacy billing"
        action={
          <div className="flex gap-2">
            {tab === 'inventory' && (
              <Can permission="pharmacy.stock">
                <Button variant="secondary" onClick={() => openReceive()}>{receiveOpen ? 'Close' : '+ Add Stock'}</Button>
                <Button onClick={() => { setReceiveOpen(false); setShowForm((v) => !v) }}>{showForm ? 'Close' : '+ Add Medicine'}</Button>
              </Can>
            )}
          </div>
        }
      />

      <div className="mb-4 flex gap-1 border-b border-slate-200 overflow-x-auto pb-1 scrollbar-none whitespace-nowrap">
        {tabs.filter((t) => !t.perm).map((t) => (
          <TabButton key={t.key} active={tab === t.key} onClick={() => setTab(t.key)} label={t.label} />
        ))}
        {tabs.filter((t) => t.perm).map((t) => (
          <Can key={t.key} permission={t.perm!}>
            <TabButton active={tab === t.key} onClick={() => setTab(t.key)} label={t.label} />
          </Can>
        ))}
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      {tab === 'dispensing' && <Dispensing />}
      {tab === 'billing' && <PharmacyBilling />}
      {tab === 'purchasing' && <Purchasing />}
      {tab === 'suppliers' && <Suppliers />}
      {tab === 'alerts' && <PharmacyAlerts onReceive={receiveById} />}
      {tab === 'ipd' && <PharmacyIPDOrdersPanel />}

      {tab === 'inventory' && (
        <>
          <div className="mb-4 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard label="Medicines" value={String(summary.total)} hint={filter === 'all' && !search ? 'full catalogue' : 'current view'} />
            <StatCard label="Stock Value (cost)" value={`₹${summary.value.toFixed(2)}`} hint="purchase price × on-hand" />
            <StatCard label="Retail Value" value={`₹${summary.retail.toFixed(2)}`} hint="selling price × on-hand" />
            <StatCard label="Low / Out" value={`${summary.low} / ${summary.out}`} tone={summary.out > 0 ? 'red' : summary.low > 0 ? 'amber' : 'slate'} hint="below minimum stock" />
            <StatCard label="Expired / Near" value={String(summary.expiring)} tone={summary.expiring > 0 ? 'amber' : 'slate'} hint="needs attention" />
          </div>
          {showForm && (
            <Card className="mb-6 max-w-4xl">
              <CardHeader title="Add Medicine" />
              <form onSubmit={create} className="grid gap-4 p-5 sm:grid-cols-3">
                <Field label="Name *"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
                <Field label="Generic Name"><Input value={form.generic_name} onChange={(e) => setForm({ ...form, generic_name: e.target.value })} /></Field>
                <Field label="Brand Name"><Input value={form.brand_name} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} /></Field>
                <Field label="Category"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
                <Field label="Manufacturer"><Input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} /></Field>
                <Field label="Type"><Input value={form.medicine_type} onChange={(e) => setForm({ ...form, medicine_type: e.target.value })} placeholder="tablet/syrup" /></Field>
                <Field label="Strength"><Input value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} placeholder="500 mg" /></Field>
                <Field label="Formulation"><Input value={form.formulation} onChange={(e) => setForm({ ...form, formulation: e.target.value })} placeholder="Churna/Vati" /></Field>
                <Field label="Unit (dispense)"><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="tablet/ml/g" /></Field>
                <Field label="Purchase Unit"><Input value={form.purchase_unit} onChange={(e) => setForm({ ...form, purchase_unit: e.target.value })} placeholder="strip/bottle" /></Field>
                <Field label="Pack Size" hint="base units per purchase unit"><Input type="number" min={1} value={form.pack_size} onChange={(e) => setForm({ ...form, pack_size: e.target.value })} placeholder="10" /></Field>
                <Field label="Selling Price / unit"><Input type="number" step="0.01" min={0} value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} /></Field>
                <Field label="Tax Rate %"><Input type="number" step="0.01" min={0} value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} /></Field>
                <Field label="Min Stock"><Input type="number" min={0} value={form.low_stock_threshold} onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })} /></Field>
                <Field label="Reorder Level"><Input type="number" min={0} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} /></Field>
                <div className="sm:col-span-3 mt-2 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-medium uppercase text-slate-400">Opening stock (optional — recorded as a batch)</p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Batch Number"><Input value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} /></Field>
                    <Field label="Expiry"><Input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></Field>
                    <Field label="Quantity (base units)"><Input type="number" min={0} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} /></Field>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={loading}>{loading ? 'Saving...' : 'Add Medicine'}</Button>
                </div>
              </form>
            </Card>
          )}

          {editFor && (
            <Card className="mb-6 max-w-3xl">
              <CardHeader title={`Edit Medicine: ${editFor.name}`} action={<Button type="button" variant="secondary" onClick={() => setEditFor(null)}>Close</Button>} />
              <form onSubmit={submitEdit} className="grid gap-4 p-5 sm:grid-cols-3">
                <Field label="Medicine Name *"><Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required minLength={2} /></Field>
                <Field label="Selling Price / unit"><Input type="number" step="0.01" min={0} value={editForm.selling_price} onChange={(e) => setEditForm({ ...editForm, selling_price: e.target.value })} /></Field>
                <Field label="Unit (dispense)"><Input value={editForm.unit} onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })} placeholder="tablet/ml/g" /></Field>
                <Field label="Minimum Stock"><Input type="number" min={0} value={editForm.low_stock_threshold} onChange={(e) => setEditForm({ ...editForm, low_stock_threshold: e.target.value })} /></Field>
                <Field label="Reorder Level"><Input type="number" min={0} value={editForm.reorder_level} onChange={(e) => setEditForm({ ...editForm, reorder_level: e.target.value })} /></Field>
                <Field label="Status">
                  <Select value={editForm.is_active ? 'active' : 'inactive'} onChange={(e) => setEditForm({ ...editForm, is_active: e.target.value === 'active' })}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </Select>
                </Field>
                <div className="flex gap-2 sm:col-span-3">
                  <Button type="submit" disabled={loading}>{loading ? 'Saving...' : 'Save changes'}</Button>
                  <Button type="button" variant="secondary" onClick={() => setEditFor(null)}>Cancel</Button>
                </div>
              </form>
            </Card>
          )}

          {receiveOpen && (
            <Card className="mb-6 max-w-4xl">
              <CardHeader title="Add Stock (receipt into a batch)" subtitle="Books stock into an existing or new batch and keeps the medicine balance in sync." />
              <form onSubmit={submitReceive} className="grid gap-4 p-5 sm:grid-cols-3">
                <Field label="Medicine *">
                  <Select value={receiveForm.medicine_id} onChange={(e) => setReceiveForm({ ...receiveForm, medicine_id: e.target.value })} required>
                    <option value="">Select medicine</option>
                    {(medicines ?? []).map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Batch Number *" hint="Existing number tops up that batch"><Input value={receiveForm.batch_number} onChange={(e) => setReceiveForm({ ...receiveForm, batch_number: e.target.value })} required /></Field>
                <Field label="Expiry Date"><Input type="date" value={receiveForm.expiry_date} onChange={(e) => setReceiveForm({ ...receiveForm, expiry_date: e.target.value })} /></Field>
                <Field label="Quantity (base units) *"><Input type="number" min={0.0001} step="any" value={receiveForm.quantity} onChange={(e) => setReceiveForm({ ...receiveForm, quantity: e.target.value })} required /></Field>
                <Field label="Purchase Price / unit"><Input type="number" min={0} step="0.01" value={receiveForm.purchase_price} onChange={(e) => setReceiveForm({ ...receiveForm, purchase_price: e.target.value })} /></Field>
                <Field label="Selling Price / unit" hint="Optional — updates the medicine price"><Input type="number" min={0} step="0.01" value={receiveForm.selling_price} onChange={(e) => setReceiveForm({ ...receiveForm, selling_price: e.target.value })} /></Field>
                <Field label="Supplier">
                  <Select value={receiveForm.supplier_id} onChange={(e) => setReceiveForm({ ...receiveForm, supplier_id: e.target.value })}>
                    <option value="">No supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Purchase Reference" hint="Invoice / GRN number"><Input value={receiveForm.reference} onChange={(e) => setReceiveForm({ ...receiveForm, reference: e.target.value })} placeholder="INV-1024" /></Field>
                <Field label="Notes"><Input value={receiveForm.notes} onChange={(e) => setReceiveForm({ ...receiveForm, notes: e.target.value })} /></Field>
                <div className="flex gap-2 sm:col-span-3">
                  <Button type="submit" disabled={loading}>{loading ? 'Saving...' : 'Receive stock'}</Button>
                  <Button type="button" variant="secondary" onClick={() => { setReceiveOpen(false); setReceiveForm(emptyReceive) }}>Cancel</Button>
                </div>
              </form>
            </Card>
          )}

          {adjustPick && (
            <Card className="mb-6 max-w-3xl">
              <CardHeader title={`Adjust Stock: ${adjustPick.medicine.name}`} action={<Button type="button" variant="secondary" onClick={() => setAdjustPick(null)}>Close</Button>} />
              <form onSubmit={submitAdjust} className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Batch *" hint="Corrections always apply to one batch">
                  <Select value={adjustBatchId} onChange={(e) => setAdjustBatchId(e.target.value)} required>
                    <option value="">Select batch</option>
                    {adjustPick.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_number} · exp {b.expiry_date || '—'} · remaining {b.remaining_qty}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Type">
                  <Select value={adjustForm.kind} onChange={(e) => setAdjustForm({ ...adjustForm, kind: e.target.value })}>
                    <option value="WRITE_OFF">Write-off (damage/loss)</option>
                    <option value="EXPIRED">Expired disposal</option>
                    <option value="ADJUSTMENT">Approved recount (±)</option>
                  </Select>
                </Field>
                <Field label={adjustForm.kind === 'ADJUSTMENT' ? 'Quantity (± base units) *' : 'Quantity to remove *'} hint={adjustForm.kind === 'ADJUSTMENT' ? '+add / -remove' : 'Enter a positive number'}>
                  <Input
                    type="number"
                    step="any"
                    value={adjustForm.quantity}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
                    required
                    min={adjustForm.kind === 'ADJUSTMENT' ? undefined : 0}
                    placeholder="0"
                  />
                </Field>
                <Field label="Reason *" hint="Required — keeps the ledger auditable">
                  <Input value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} required placeholder="e.g. damaged in transit, recount" />
                </Field>
                <div className="sm:col-span-2 flex gap-2">
                  <Button type="submit" variant="danger" disabled={loading}>{loading ? 'Applying...' : 'Apply adjustment'}</Button>
                  <Button type="button" variant="secondary" onClick={() => setAdjustPick(null)}>Cancel</Button>
                </div>
              </form>
            </Card>
          )}

          {batchesFor && (
            <Card className="mb-6 max-w-3xl">
              <CardHeader title={`Batches: ${batchesFor.name}`} action={<Button type="button" variant="secondary" onClick={() => setBatchesFor(null)}>Close</Button>} />
              <div className="p-5">
                {!batches ? (
                  <Spinner label="Loading batches..." />
                ) : batches.length === 0 ? (
                  <EmptyState message="No batches recorded for this medicine" />
                ) : (
                  <Table headers={['Batch', 'Expiry', 'Purchased', 'Remaining', 'Cost/unit', 'Status', 'Actions']}>
                    {batches.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs">{b.batch_number}</td>
                        <td className="px-4 py-3 text-sm"><span className={b.is_expired ? 'text-red-600' : b.near_expiry ? 'text-amber-600' : 'text-slate-600'}>{b.expiry_date || '—'}</span></td>
                        <td className="px-4 py-3">{b.received_qty}</td>
                        <td className="px-4 py-3 font-medium">{b.remaining_qty}</td>
                        <td className="px-4 py-3">₹{b.purchase_price.toFixed(2)}</td>
                        <td className="px-4 py-3">
                          {b.is_expired ? <Badge color="red">EXPIRED</Badge> : b.status !== 'ACTIVE' ? <Badge color="slate">{b.status}</Badge> : b.dispensable ? <Badge color="green">AVAILABLE</Badge> : <Badge color="amber">DEPLETED</Badge>}
                        </td>
                        <td className="px-4 py-3">
                          <Can permission="pharmacy.stock">
                            {b.remaining_qty > 0 ? (
                              <button onClick={() => openAdjustPicker(batchesFor!, b.id)} className="text-sm text-red-700 hover:underline">Adjust</button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </Can>
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </div>
            </Card>
          )}

          <Card>
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
              <Input placeholder="Search medicines..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
              <div className="flex gap-1">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    onClick={() => setFilter(f.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      filter === f.key ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'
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
                  disabled={!medicines || medicines.length === 0}
                  className="inline-flex items-center gap-1.5"
                  title="Export Stock to Excel (.xls)"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  <span>Export Excel</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={exportCsv}
                  disabled={!medicines || medicines.length === 0}
                  className="inline-flex items-center gap-1.5"
                  title="Export Stock to CSV"
                >
                  <Download className="h-4 w-4 text-slate-600" />
                  <span>CSV</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={printStockReport}
                  disabled={!medicines || medicines.length === 0}
                  className="inline-flex items-center gap-1.5"
                  title="Print Stock Report"
                >
                  <Printer className="h-4 w-4 text-indigo-600" />
                  <span>Print Stock</span>
                </Button>
              </div>
            </div>
            {!medicines ? (
              <Spinner label="Loading medicines..." />
            ) : medicines.length === 0 ? (
              <EmptyState message="No medicines found" />
            ) : (
              <div className="overflow-x-auto">
                <Table headers={['Name', 'Type/Strength', 'Pack', 'Sell ₹', 'Stock', 'Status', 'Actions']}>
                  {medicines.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{m.name}</div>
                        {m.generic_name && <div className="text-xs text-slate-400">{m.generic_name}</div>}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">{[m.medicine_type, m.strength].filter(Boolean).join(' ') || '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{m.pack_size > 1 ? `${m.pack_size}/${m.purchase_unit || 'unit'}` : '—'}</td>
                      <td className="px-4 py-3 text-sm">₹{(m.selling_price || 0).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <span className={m.low_stock ? 'font-medium text-red-600' : 'text-slate-700'}>{m.stock_qty} {m.unit}</span>
                        {m.out_of_stock && <span className="ml-2 text-xs text-red-600">OUT</span>}
                        {m.low_stock && !m.out_of_stock && <span className="ml-2 text-xs text-amber-500">LOW</span>}
                      </td>
                      <td className="px-4 py-3"><Badge color={m.is_active ? 'green' : 'red'}>{m.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge></td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-3">
                          <Can permission="pharmacy.stock">
                            <button onClick={() => openEdit(m)} className="text-sm text-slate-600 hover:underline">Edit</button>
                          </Can>
                          <Can permission="pharmacy.stock">
                            <button onClick={() => openReceive(m)} className="text-sm font-medium text-emerald-700 hover:underline">Add Stock</button>
                          </Can>
                          <button onClick={() => openBatches(m)} className="text-sm text-emerald-700 hover:underline">Batches</button>
                          <Can permission="pharmacy.stock">
                            <button onClick={() => openAdjustPicker(m)} className="text-sm text-amber-700 hover:underline">Adjust</button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  hint,
  tone = 'slate',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'slate' | 'amber' | 'red'
}) {
  const tones: Record<string, string> = {
    slate: 'text-slate-800 dark:text-slate-100',
    amber: 'text-amber-600 dark:text-amber-400',
    red: 'text-red-600 dark:text-red-400',
  }
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 min-w-0 shadow-xs">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">{label}</p>
      <p className={`mt-1 text-base sm:text-lg font-bold truncate ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500 truncate">{hint}</p>}
    </div>
  )
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {  return (
    <button
      onClick={onClick}
      className={`-mb-px shrink-0 whitespace-nowrap rounded-t-lg border-b-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
        active ? 'border-emerald-600 text-emerald-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-700'
      }`}
    >
      {label}
    </button>
  )
}
