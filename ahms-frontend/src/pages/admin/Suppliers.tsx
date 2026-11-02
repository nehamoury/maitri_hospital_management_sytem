import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner, Button, Input, Field } from '../../components/ui'

export interface Supplier {
  id: string
  name: string
  contact_person: string
  phone: string
  email: string
  address: string
  gstin: string
  payment_terms_days: number
  is_active: boolean
  notes: string
}

const blank = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
  payment_terms_days: '',
}

export default function Suppliers() {
  const [list, setList] = useState<Supplier[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState(blank)

  const load = () => {
    api
      .get<{ data: Supplier[] }>('/suppliers')
      .then((res) => setList(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load suppliers')))
  }
  useEffect(load, [])

  const openNew = () => {
    setEditing(null)
    setForm(blank)
    setShowForm(true)
  }

  const openEdit = (s: Supplier) => {
    setEditing(s)
    setForm({
      name: s.name,
      contact_person: s.contact_person || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      gstin: s.gstin || '',
      payment_terms_days: String(s.payment_terms_days ?? 0),
    })
    setShowForm(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    const payload = { ...form, payment_terms_days: Number(form.payment_terms_days) || 0 }
    try {
      if (editing) await api.put(`/suppliers/${editing.id}`, payload)
      else await api.post('/suppliers', payload)
      setShowForm(false)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save supplier'))
    } finally {
      setLoading(false)
    }
  }

  const toggleActive = async (s: Supplier) => {
    setError('')
    try {
      await api.put(`/suppliers/${s.id}`, { ...form, name: s.name, is_active: !s.is_active })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update supplier'))
    }
  }

  return (
    <div>
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="mb-4 flex justify-end">
        <Can permission="pharmacy.purchase">
          <Button onClick={() => (showForm ? setShowForm(false) : openNew())}>{showForm ? 'Close' : '+ Add Supplier'}</Button>
        </Can>
      </div>

      {showForm && (
        <Card className="mb-6 max-w-2xl">
          <CardHeader title={editing ? `Edit Supplier: ${editing.name}` : 'Add Supplier'} />
          <form onSubmit={save} className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Name *">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label="Contact Person">
              <Input value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="GSTIN">
              <Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
            </Field>
            <Field label="Payment Terms (days)">
              <Input type="number" min={0} value={form.payment_terms_days} onChange={(e) => setForm({ ...form, payment_terms_days: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address">
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={loading}>{loading ? 'Saving...' : editing ? 'Update Supplier' : 'Add Supplier'}</Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {!list ? (
          <Spinner label="Loading suppliers..." />
        ) : list.length === 0 ? (
          <EmptyState message="No suppliers yet" />
        ) : (
          <div className="overflow-x-auto">
            <Table headers={['Name', 'Contact', 'Phone', 'GSTIN', 'Terms', 'Status', 'Actions']}>
              {list.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-800">{s.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.contact_person || '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{s.phone || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{s.gstin || '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{s.payment_terms_days ? `${s.payment_terms_days}d` : '—'}</td>
                  <td className="px-4 py-3"><Badge color={s.is_active ? 'green' : 'red'}>{s.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge></td>
                  <td className="px-4 py-3">
                    <Can permission="pharmacy.purchase">
                      <div className="flex gap-3">
                        <button onClick={() => openEdit(s)} className="text-sm text-emerald-700 hover:underline">Edit</button>
                        <button onClick={() => toggleActive(s)} className="text-sm text-slate-500 hover:underline">
                          {s.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </Can>
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </Card>
    </div>
  )
}
