import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'
import Dispensing from './Dispensing'
import Purchasing from './Purchasing'
import Suppliers from './Suppliers'
import PharmacyAlerts from './PharmacyAlerts'

interface Medicine {
  id: string
  name: string
  generic_name: string
  brand_name: string
  category: string
  manufacturer: string
  medicine_type: string
  strength: string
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

interface Batch {
  id: string
  batch_number: string
  expiry_date: string
  purchase_price: number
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

export default function Pharmacy() {
  const [tab, setTab] = useState<'inventory' | 'dispensing' | 'purchasing' | 'suppliers' | 'alerts'>('inventory')
  const [medicines, setMedicines] = useState<Medicine[] | null>(null)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'low' | 'near' | 'expired'>('all')
  const [form, setForm] = useState(emptyForm)
  const [stockFor, setStockFor] = useState<Medicine | null>(null)
  const [stockForm, setStockForm] = useState({ quantity: '', batch_number: '', notes: '' })
  const [batchesFor, setBatchesFor] = useState<Medicine | null>(null)
  const [batches, setBatches] = useState<Batch[] | null>(null)
  const [adjustFor, setAdjustFor] = useState<Batch | null>(null)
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

  const openBatches = (m: Medicine) => {
    setBatchesFor(m)
    setBatches(null)
    api.get<{ data: Batch[] }>(`/medicines/${m.id}/batches`)
      .then((res) => setBatches(res.data.data))
      .catch((err) => { setError(errorMessage(err, 'Failed to load batches')); setBatches([]) })
  }

  const openAdjust = (b: Batch) => {
    setError('')
    setAdjustForm({ quantity: '', reason: '', kind: b.is_expired ? 'EXPIRED' : 'WRITE_OFF' })
    setAdjustFor(b)
  }

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adjustFor) return
    setLoading(true)
    setError('')
    try {
      const entered = Number(adjustForm.quantity)
      // Write-off / expiry remove stock, so send them as a negative delta.
      // An approved recount is signed and passed through as entered.
      const quantity = adjustForm.kind === 'ADJUSTMENT' ? entered : -Math.abs(entered)
      await api.post(`/batches/${adjustFor.id}/adjust`, {
        quantity,
        reason: adjustForm.reason,
        kind: adjustForm.kind,
      })
      setAdjustFor(null)
      openBatches(batchesFor!)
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
      setShowForm(false)
      setForm(emptyForm)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to create medicine'))
    } finally {
      setLoading(false)
    }
  }

  const adjustStock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stockFor) return
    setLoading(true)
    setError('')
    try {
      await api.post(`/medicines/${stockFor.id}/stock`, {
        quantity: Number(stockForm.quantity),
        batch_number: stockForm.batch_number,
        notes: stockForm.notes,
      })
      setStockFor(null)
      setStockForm({ quantity: '', batch_number: '', notes: '' })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to adjust stock'))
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

  const tabs: { key: typeof tab; label: string; perm?: string }[] = [
    { key: 'inventory', label: 'Inventory' },
    { key: 'alerts', label: 'Alerts', perm: 'pharmacy.view' },
    { key: 'dispensing', label: 'Dispensing', perm: 'pharmacy.dispense' },
    { key: 'purchasing', label: 'Purchasing', perm: 'pharmacy.view' },
    { key: 'suppliers', label: 'Suppliers', perm: 'pharmacy.view' },
  ]

  return (
    <div>
      <PageHeader
        title="Pharmacy"
        subtitle="Medicine master, purchasing, batch-wise stock and dispensing"
        action={
          <div className="flex gap-2">
            {tab === 'inventory' && (
              <Can permission="pharmacy.stock">
                <Button onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : '+ Add Medicine'}</Button>
              </Can>
            )}
          </div>
        }
      />

      <div className="mb-4 flex gap-1 border-b border-slate-200">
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

      {tab === 'dispensing' && <Dispensing />}
      {tab === 'purchasing' && <Purchasing />}
      {tab === 'suppliers' && <Suppliers />}
      {tab === 'alerts' && <PharmacyAlerts />}

      {tab === 'inventory' && (
        <>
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

          {stockFor && (
            <Card className="mb-6 max-w-2xl">
              <CardHeader title={`Adjust Stock: ${stockFor.name}`} action={<Badge color={stockFor.low_stock ? 'red' : 'green'}>Current: {stockFor.stock_qty}</Badge>} />
              <form onSubmit={adjustStock} className="grid gap-4 p-5 sm:grid-cols-3">
                <Field label="Quantity *" hint="+add / -remove">
                  <Input type="number" value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })} required placeholder="+100 or -10" />
                </Field>
                <Field label="Batch Number"><Input value={stockForm.batch_number} onChange={(e) => setStockForm({ ...stockForm, batch_number: e.target.value })} placeholder="Optional" /></Field>
                <Field label="Reason / Notes"><Input value={stockForm.notes} onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })} /></Field>
                <div className="flex gap-2 sm:col-span-3">
                  <Button type="submit" disabled={loading}>{loading ? 'Adjusting...' : 'Adjust Stock'}</Button>
                  <Button type="button" variant="secondary" onClick={() => setStockFor(null)}>Cancel</Button>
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
                              <button onClick={() => openAdjust(b)} className="text-sm text-red-700 hover:underline">Write off</button>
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

          {adjustFor && (
            <Card className="mb-6 max-w-2xl">
              <CardHeader
                title={`Write off / Adjust batch ${adjustFor.batch_number}`}
                action={<Badge color="amber">Remaining: {adjustFor.remaining_qty}</Badge>}
              />
              <form onSubmit={submitAdjust} className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Reason *" hint="Required — keeps the ledger auditable">
                  <Input value={adjustForm.reason} onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })} required placeholder="e.g. damaged in transit, expired disposal" />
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
                    max={adjustForm.kind === 'ADJUSTMENT' ? undefined : adjustFor.remaining_qty}
                    placeholder="0"
                  />
                </Field>
                <div className="sm:col-span-2 flex gap-2">
                  <Button type="submit" variant="danger" disabled={loading}>{loading ? 'Applying...' : 'Apply adjustment'}</Button>
                  <Button type="button" variant="secondary" onClick={() => setAdjustFor(null)}>Cancel</Button>
                </div>
              </form>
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
                        <div className="flex gap-3">
                          <button onClick={() => openBatches(m)} className="text-sm text-emerald-700 hover:underline">Batches</button>
                          <Can permission="pharmacy.stock">
                            <button onClick={() => setStockFor(m)} className="text-sm text-slate-500 hover:underline">Adjust Stock</button>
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

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
        active ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-700'
      }`}
    >
      {label}
    </button>
  )
}
