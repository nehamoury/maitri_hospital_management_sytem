import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../../lib/api'
import { Can } from '../../../lib/can'
import {
  Search, Plus, RotateCw, Download, Filter, Eye, Edit2, Trash2,
  Printer, ChevronLeft, ChevronRight, Phone, Home,
  AlertCircle, X
} from 'lucide-react'
import { toast } from 'sonner'

export interface DeathRecord {
  id: string
  case_number: string
  patient_id?: string
  patient_uhid?: string
  patient_name: string
  gender: string
  age: number
  admission_id?: string
  admission_no?: string
  death_date: string
  death_time: string
  place_of_death: string
  cause_of_death_primary: string
  cause_of_death_secondary?: string
  is_autopsy_requested: boolean
  doctor_id?: string
  doctor_name: string
  guardian_name: string
  guardian_relation: string
  contact_mobile: string
  address?: string
  notes?: string
  status: string
  created_at: string
}

export default function DeathRecords() {
  const navigate = useNavigate()
  const [records, setRecords] = useState<DeathRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [genderFilter, setGenderFilter] = useState('')
  const [placeFilter, setPlaceFilter] = useState('')
  const [showFilterDrawer, setShowFilterDrawer] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [limit] = useState(15)

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({})

  // Quick edit modal state
  const [editingRecord, setEditingRecord] = useState<DeathRecord | null>(null)
  const [editForm, setEditForm] = useState({
    cause_of_death_primary: '',
    cause_of_death_secondary: '',
    guardian_name: '',
    guardian_relation: '',
    contact_mobile: '',
    address: '',
    notes: '',
  })
  const [savingEdit, setSavingEdit] = useState(false)

  // Delete modal state
  const [deletingRecord, setDeletingRecord] = useState<DeathRecord | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const fetchRecords = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(page))
      params.set('limit', String(limit))
      if (search.trim()) params.set('search', search.trim())
      if (genderFilter) params.set('gender', genderFilter)
      if (placeFilter) params.set('place_of_death', placeFilter)

      const res = await api.get(`/records/death?${params.toString()}`)
      if (res.data.success) {
        setRecords(res.data.data.records || [])
        setTotal(res.data.data.total || 0)
      }
    } catch (err: any) {
      toast.error('Failed to load death records: ' + (err.response?.data?.error || err.message))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchRecords()
  }, [page, genderFilter, placeFilter])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    fetchRecords()
  }

  const handleSelectAll = (checked: boolean) => {
    const updated: Record<string, boolean> = {}
    if (checked) {
      records.forEach((r) => {
        updated[r.id] = true
      })
    }
    setSelectedIds(updated)
  }

  const handleSelectRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => ({ ...prev, [id]: checked }))
  }

  const allSelected = records.length > 0 && records.every((r) => selectedIds[r.id])

  const openEditModal = (rec: DeathRecord) => {
    setEditingRecord(rec)
    setEditForm({
      cause_of_death_primary: rec.cause_of_death_primary || '',
      cause_of_death_secondary: rec.cause_of_death_secondary || '',
      guardian_name: rec.guardian_name || '',
      guardian_relation: rec.guardian_relation || '',
      contact_mobile: rec.contact_mobile || '',
      address: rec.address || '',
      notes: rec.notes || '',
    })
  }

  const handleSaveEdit = async () => {
    if (!editingRecord) return
    setSavingEdit(true)
    try {
      const res = await api.put(`/records/death/${editingRecord.id}`, editForm)
      if (res.data.success) {
        toast.success('Death record updated successfully')
        setEditingRecord(null)
        fetchRecords()
      }
    } catch (err: any) {
      toast.error('Update failed: ' + (err.response?.data?.error || err.message))
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deletingRecord) return
    setIsDeleting(true)
    try {
      const res = await api.delete(`/records/death/${deletingRecord.id}`)
      if (res.data.success) {
        toast.success(`Death record #${deletingRecord.case_number} deleted`)
        setDeletingRecord(null)
        fetchRecords()
      }
    } catch (err: any) {
      toast.error('Delete failed: ' + (err.response?.data?.error || err.message))
    } finally {
      setIsDeleting(false)
    }
  }

  const exportCSV = () => {
    if (records.length === 0) {
      toast.info('No records to export')
      return
    }
    const headers = ['Case Number', 'Patient Name', 'UHID', 'Gender', 'Age', 'Death Date', 'Death Time', 'Place of Death', 'Primary Cause', 'Certifying Doctor', 'Informant Name', 'Relation', 'Mobile', 'Address']
    const rows = records.map((r) => [
      `"${r.case_number}"`,
      `"${r.patient_name}"`,
      `"${r.patient_uhid || ''}"`,
      `"${r.gender}"`,
      r.age || '',
      `"${r.death_date ? new Date(r.death_date).toLocaleDateString() : ''}"`,
      `"${r.death_time || ''}"`,
      `"${r.place_of_death || ''}"`,
      `"${(r.cause_of_death_primary || '').replace(/"/g, '""')}"`,
      `"${r.doctor_name || ''}"`,
      `"${r.guardian_name || ''}"`,
      `"${r.guardian_relation || ''}"`,
      `"${r.contact_mobile || ''}"`,
      `"${(r.address || '').replace(/"/g, '""')}"`,
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `death_records_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success('Death records exported to CSV')
  }

  const totalPages = Math.ceil(total / limit) || 1

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-5">
      {/* ── Top Breadcrumbs & Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors flex items-center gap-1">
              <Home className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>
            <span>/</span>
            <span className="text-muted-foreground">Clinical</span>
            <span>/</span>
            <span className="text-foreground font-semibold">Death Records</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span>Death Records</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inpatient mortality registry & official death intimation certificates for admitted patients.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Can permission="record.create">
            <Link
              to="/admin/records/death/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition shadow-xs cursor-pointer active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Record Death</span>
            </Link>
          </Can>
        </div>
      </div>

      {/* ── Cliniva-Style Main Card ── */}
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs overflow-hidden">
        {/* Card Header & Controls */}
        <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="px-3.5 py-1.5 rounded-lg bg-primary/10 text-primary font-semibold text-sm">
              Death Records
            </div>
            <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by case no, patient name, UHID, phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 self-end lg:self-auto">
            <button
              type="button"
              onClick={() => setShowFilterDrawer(!showFilterDrawer)}
              title="Filter Records"
              className={`p-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                showFilterDrawer || genderFilter || placeFilter
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background hover:bg-muted text-muted-foreground border-input'
              }`}
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">Filter</span>
            </button>

            <Can permission="record.create">
              <Link
                to="/admin/records/death/new"
                title="Add New Death Record"
                className="w-8 h-8 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center transition shadow-xs cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </Link>
            </Can>

            <button
              type="button"
              onClick={fetchRecords}
              title="Refresh Records"
              className="w-8 h-8 rounded-xl bg-background hover:bg-muted text-muted-foreground border border-input flex items-center justify-center transition cursor-pointer"
            >
              <RotateCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={exportCSV}
              title="Export CSV"
              className="w-8 h-8 rounded-xl bg-background hover:bg-muted text-muted-foreground border border-input flex items-center justify-center transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ── Filter Drawer (Collapsible) ── */}
        {showFilterDrawer && (
          <div className="p-4 border-b border-border bg-muted/30 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Gender</label>
              <select
                value={genderFilter}
                onChange={(e) => {
                  setGenderFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">All Genders</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Place of Death</label>
              <select
                value={placeFilter}
                onChange={(e) => {
                  setPlaceFilter(e.target.value)
                  setPage(1)
                }}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">All Places</option>
                <option value="IPD_WARD">IPD Ward</option>
                <option value="ICU">ICU</option>
                <option value="EMERGENCY">Emergency / Casualty</option>
                <option value="BROUGHT_DEAD">Brought Dead</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setGenderFilter('')
                  setPlaceFilter('')
                  setSearch('')
                  setPage(1)
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-xl border border-input hover:bg-muted transition text-muted-foreground"
              >
                Reset Filters
              </button>
            </div>
          </div>
        )}

        {/* ── Table Layout (Cliniva Aesthetic) ── */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground tracking-wider uppercase">
                <th className="px-4 py-3.5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3.5">Case Number</th>
                <th className="px-4 py-3.5">Patient Details</th>
                <th className="px-4 py-3.5">Gender / Age</th>
                <th className="px-4 py-3.5">Date & Time</th>
                <th className="px-4 py-3.5">Place of Death</th>
                <th className="px-4 py-3.5">Primary Cause</th>
                <th className="px-4 py-3.5">Certifying Doctor</th>
                <th className="px-4 py-3.5">Informant / Relative</th>
                <th className="px-4 py-3.5">Contact</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-muted-foreground">
                    <div className="inline-flex items-center gap-2">
                      <div className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                      <span>Loading death records...</span>
                    </div>
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertCircle className="h-8 w-8 text-muted-foreground/50" />
                      <p className="font-medium">No death records found</p>
                      <p className="text-[11px] text-muted-foreground">No mortality entries match your criteria.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const isChecked = !!selectedIds[r.id]
                  return (
                    <tr
                      key={r.id}
                      onClick={() => navigate(`/admin/records/death/${r.id}`)}
                      className={`hover:bg-muted/40 transition-colors cursor-pointer ${
                        isChecked ? 'bg-primary/5' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => handleSelectRow(r.id, e.target.checked)}
                          className="rounded border-input text-primary focus:ring-primary h-3.5 w-3.5 cursor-pointer"
                        />
                      </td>

                      {/* Case Number */}
                      <td className="px-4 py-3 font-semibold text-foreground">
                        <span className="font-mono text-primary hover:underline">{r.case_number}</span>
                      </td>

                      {/* Patient Name & UHID */}
                      <td className="px-4 py-3 font-medium text-foreground">
                        <div>{r.patient_name}</div>
                        {r.patient_uhid && (
                          <div className="text-[10px] text-muted-foreground font-mono">{r.patient_uhid}</div>
                        )}
                      </td>

                      {/* Gender / Age */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-muted-foreground">
                          {r.gender}, {r.age ? `${r.age} yrs` : '—'}
                        </span>
                      </td>

                      {/* Date & Time */}
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        <div>{r.death_date ? new Date(r.death_date).toLocaleDateString() : '—'}</div>
                        <div className="text-[10px] text-muted-foreground">{r.death_time}</div>
                      </td>

                      {/* Place of Death */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {r.place_of_death?.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Primary Cause */}
                      <td className="px-4 py-3 max-w-[200px] truncate font-medium text-foreground">
                        <span title={r.cause_of_death_primary}>{r.cause_of_death_primary}</span>
                      </td>

                      {/* Doctor */}
                      <td className="px-4 py-3 text-muted-foreground">
                        {r.doctor_name}
                      </td>

                      {/* Informant / Relative */}
                      <td className="px-4 py-3 text-muted-foreground">
                        <div>{r.guardian_name}</div>
                        <div className="text-[10px] text-muted-foreground">({r.guardian_relation})</div>
                      </td>

                      {/* Contact */}
                      <td className="px-4 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {r.contact_mobile ? (
                          <a
                            href={`tel:${r.contact_mobile}`}
                            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-emerald-600 transition"
                          >
                            <Phone className="h-3 w-3 text-emerald-500 shrink-0" />
                            <span className="font-mono text-[11px]">{r.contact_mobile}</span>
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Detail */}
                          <Link
                            to={`/admin/records/death/${r.id}`}
                            title="View Death Details"
                            className="w-8 h-8 rounded-lg bg-blue-100/90 hover:bg-blue-200 text-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-400 flex items-center justify-center transition-colors cursor-pointer border border-blue-200/70 dark:border-blue-800/50 shadow-xs active:scale-95"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>

                          {/* Print Intimation Slip */}
                          <Link
                            to={`/admin/records/death/${r.id}?print=true`}
                            title="Print Death Intimation Slip"
                            className="w-8 h-8 rounded-lg bg-amber-100/90 hover:bg-amber-200 text-amber-700 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 dark:text-amber-400 flex items-center justify-center transition-colors cursor-pointer border border-amber-200/70 dark:border-amber-800/50 shadow-xs active:scale-95"
                          >
                            <Printer className="h-4 w-4" />
                          </Link>

                          {/* Edit Record */}
                          <Can permission="record.update">
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              title="Edit Record"
                              className="w-8 h-8 rounded-lg bg-emerald-100/90 hover:bg-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50 shadow-xs active:scale-95"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          </Can>

                          {/* Delete Record */}
                          <Can permission="record.delete">
                            <button
                              type="button"
                              onClick={() => setDeletingRecord(r)}
                              title="Delete Record"
                              className="w-8 h-8 rounded-lg bg-rose-100/90 hover:bg-rose-200 text-rose-600 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-400 flex items-center justify-center transition-colors cursor-pointer border border-rose-200/70 dark:border-rose-800/50 shadow-xs active:scale-95"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── Table Footer & Pagination ── */}
        <div className="p-4 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted-foreground bg-muted/10">
          <div>
            Showing {records.length > 0 ? (page - 1) * limit + 1 : 0} to{' '}
            {Math.min(page * limit, total)} of {total} entries
          </div>

          <div className="flex items-center gap-1 self-center sm:self-auto">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="px-3 py-1 text-xs font-medium text-foreground">
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Quick Edit Modal ── */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-semibold text-slate-700 dark:text-slate-200">
                Edit Death Record #{editingRecord.case_number}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-foreground mb-1">Primary Cause of Death</label>
                <textarea
                  rows={2}
                  value={editForm.cause_of_death_primary}
                  onChange={(e) => setEditForm({ ...editForm, cause_of_death_primary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
                />
              </div>

              <div>
                <label className="block font-medium text-muted-foreground mb-1">Secondary / Antecedent Cause</label>
                <textarea
                  rows={2}
                  value={editForm.cause_of_death_secondary}
                  onChange={(e) => setEditForm({ ...editForm, cause_of_death_secondary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-muted-foreground mb-1">Informant / Relative Name</label>
                  <input
                    type="text"
                    value={editForm.guardian_name}
                    onChange={(e) => setEditForm({ ...editForm, guardian_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-medium text-muted-foreground mb-1">Relation</label>
                  <input
                    type="text"
                    value={editForm.guardian_relation}
                    onChange={(e) => setEditForm({ ...editForm, guardian_relation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-muted-foreground mb-1">Contact Mobile</label>
                <input
                  type="tel"
                  value={editForm.contact_mobile}
                  onChange={(e) => setEditForm({ ...editForm, contact_mobile: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-muted-foreground mb-1">Address</label>
                <input
                  type="text"
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
                />
              </div>

              <div>
                <label className="block font-medium text-muted-foreground mb-1">Notes / Remarks</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-xs disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ── */}
      {deletingRecord && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center shrink-0">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-700 dark:text-slate-200">Delete Death Record</h3>
                <p className="text-xs text-muted-foreground">This action will soft-delete the record.</p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Are you sure you want to delete death record <strong>#{deletingRecord.case_number}</strong> for patient{' '}
              <strong>{deletingRecord.patient_name}</strong>?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shadow-xs disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
