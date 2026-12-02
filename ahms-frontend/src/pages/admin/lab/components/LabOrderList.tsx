import { useState, useEffect, useCallback, useMemo } from 'react'
import { api, labApi } from '@/lib/api'
import type { LabOrderListItem, LabOrder } from '@/lib/api'
import { LabStatusBadge } from './LabStatusBadge'
import { printLabRequisitionSlip } from '@/lib/patientPrint'
import { toast } from 'sonner'
import {
  Search,
  Printer,
  Eye,
  RefreshCw,
  TestTube,
  ClipboardList,
  Stethoscope,
  FlaskConical,
  Clock,
  CheckCircle2,
  CalendarPlus,
  FileText
} from 'lucide-react'

export interface AdvisedLabItem {
  encounter_id: string
  patient_id: string
  patient_name: string
  uhid: string
  doctor_name: string
  visit_date: string
  investigations: string[]
}

interface Props {
  tabFilter?: 'requests' | 'collection' | 'assignment' | 'results' | 'reports'
  onSelect: (id: string) => void
  onOpenCreate?: (advised?: AdvisedLabItem) => void
  onOpenCollect?: (id: string) => void
  onOpenResult?: (order: LabOrder) => void
  onOpenReview?: (id: string) => void
  canOrder?: boolean
  canCollect?: boolean
  canResult?: boolean
  canReview?: boolean
}

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'ORDERED', label: 'Ordered / Awaiting Sample' },
  { value: 'SAMPLE_COLLECTED', label: 'Sample Collected' },
  { value: 'PROCESSING', label: 'Processing in Lab' },
  { value: 'RESULT_AVAILABLE', label: 'Result Available' },
  { value: 'DOCTOR_REVIEWED', label: 'Doctor Reviewed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

export function LabOrderList({
  tabFilter = 'requests',
  onSelect,
  onOpenCreate,
  onOpenCollect,
  onOpenResult,
  onOpenReview,
  canOrder = true,
  canCollect = true,
  canResult = true,
  canReview = true,
}: Props) {
  const [orders, setOrders] = useState<LabOrderListItem[]>([])
  const [advisedLabs, setAdvisedLabs] = useState<AdvisedLabItem[]>([])
  const [selectedAdvised, setSelectedAdvised] = useState<AdvisedLabItem | null>(null)
  const [loading, setLoading] = useState(false)
  const [printingId, setPrintingId] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 15

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = { page: 1, page_size: 100 }
      if (tabFilter === 'requests' && status) params.status = status
      const res = await labApi.listOrders(params)
      if (res.data.success) {
        setOrders(res.data.data.data ?? [])
      }
    } catch {
      toast.error('Failed to load lab orders')
    } finally {
      setLoading(false)
    }
  }, [tabFilter, status])

  useEffect(() => {
    load()
  }, [load])

  // Discover doctor-advised Lab & Diagnostic Investigations from OPD consultations
  useEffect(() => {
    if (tabFilter !== 'requests') {
      setAdvisedLabs([])
      return
    }
    let cancelled = false
    api.get<{ data: any[] }>('/encounters')
      .then(async (res) => {
        if (cancelled) return
        const orderedPatientIds = new Set(orders.map((o: any) => o.patient_id).filter(Boolean))
        const orderedUhids = new Set(orders.map((o: any) => o.patient_uhid).filter(Boolean))
        const orderedEncounterIds = new Set(orders.map((o: any) => o.encounter_id).filter(Boolean))
        const recentEncs = (res.data?.data || [])
          .filter(
            (e) =>
              e.status !== 'CANCELLED' &&
              !orderedPatientIds.has(e.patient_id) &&
              !orderedUhids.has(e.uhid) &&
              !orderedEncounterIds.has(e.id),
          )
          .slice(0, 15)
        const results = await Promise.allSettled(
          recentEncs.map((e) => api.get<{ data: any }>(`/encounters/${e.id}/consultation`)),
        )
        if (cancelled) return
        const items: AdvisedLabItem[] = []
        results.forEach((r, idx) => {
          if (r.status !== 'fulfilled' || !r.value.data?.data) return
          const con = r.value.data.data
          const enc = recentEncs[idx]
          const invs: string[] = Array.isArray(con.investigations) ? con.investigations.filter(Boolean) : []
          if (invs.length === 0) return
          items.push({
            encounter_id: enc.id,
            patient_id: enc.patient_id,
            patient_name: enc.patient_name,
            uhid: enc.uhid,
            doctor_name: enc.doctor_name,
            visit_date: enc.visit_date,
            investigations: invs,
          })
        })
        setAdvisedLabs(items)
      })
      .catch(() => { })
    return () => { cancelled = true }
  }, [tabFilter, orders])

  const filteredAdvised = useMemo(() => {
    if (tabFilter !== 'requests' || status) return []
    if (!search.trim()) return advisedLabs
    const q = search.trim().toLowerCase()
    return advisedLabs.filter(
      (a) =>
        a.patient_name.toLowerCase().includes(q) ||
        a.uhid.toLowerCase().includes(q) ||
        a.doctor_name.toLowerCase().includes(q) ||
        a.investigations.some((t) => t.toLowerCase().includes(q)),
    )
  }, [advisedLabs, tabFilter, status, search])

  // Filtered orders according to tab and search
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Tab specific filter
      if (tabFilter === 'collection' && o.status !== 'ORDERED') return false
      if (tabFilter === 'assignment' && o.status !== 'SAMPLE_COLLECTED') return false
      if (tabFilter === 'results' && o.status !== 'PROCESSING' && o.status !== 'SAMPLE_COLLECTED') return false
      if (tabFilter === 'reports' && o.status !== 'RESULT_AVAILABLE' && o.status !== 'DOCTOR_REVIEWED') return false

      // Status dropdown filter
      if (status && o.status !== status) return false

      // Priority filter
      if (priority && o.priority !== priority) return false

      // Search
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchName = o.patient_name?.toLowerCase().includes(q)
        const matchUHID = o.patient_uhid?.toLowerCase().includes(q)
        const matchOrderNo = o.order_no?.toLowerCase().includes(q)
        const matchDoctor = o.ordered_by?.toLowerCase().includes(q)
        if (!matchName && !matchUHID && !matchOrderNo && !matchDoctor) return false
      }

      return true
    })
  }, [orders, tabFilter, status, priority, search])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredOrders.slice(start, start + pageSize)
  }, [filteredOrders, page, pageSize])

  // KPI Metrics Calculation
  const metrics = useMemo(() => {
    return {
      total: orders.length,
      ordered: orders.filter((o) => o.status === 'ORDERED').length,
      processing: orders.filter((o) => o.status === 'PROCESSING' || o.status === 'SAMPLE_COLLECTED').length,
      completed: orders.filter((o) => o.status === 'RESULT_AVAILABLE' || o.status === 'DOCTOR_REVIEWED').length,
    }
  }, [orders])

  // Print Patient Booking Slip
  const handlePrintBookingSlip = async (orderItem: LabOrderListItem) => {
    setPrintingId(orderItem.id)
    try {
      const res = await labApi.getOrder(orderItem.id)
      if (res.data.success && res.data.data) {
        const full = res.data.data
        printLabRequisitionSlip({
          order_no: full.order_no,
          patient_name: full.patient_name,
          patient_uhid: full.patient_uhid,
          patient_age: full.patient_age,
          patient_gender: full.patient_gender,
          patient_mobile: full.patient_mobile,
          ordered_by: full.ordered_by,
          priority: full.priority,
          clinical_notes: full.clinical_notes,
          created_at: String(full.created_at),
          items: full.items.map((i) => ({
            test_name: i.test_name,
            test_code: i.test_code,
            sample_type: i.sample_type,
            cost: i.cost,
          })),
          total_amount: full.total_amount,
        })
      }
    } catch {
      toast.error('Failed to generate booking slip')
    } finally {
      setPrintingId(null)
    }
  }

  // Print Final Diagnostic Report
  const handlePrintReport = async (orderId: string) => {
    try {
      await labApi.printReport(orderId)
    } catch {
      toast.error('Failed to open lab report')
    }
  }

  // Handle Mark Processing
  const handleMarkProcessing = async (orderId: string) => {
    try {
      await labApi.markProcessing(orderId)
      toast.success('Sample marked as processing in lab')
      load()
    } catch {
      toast.error('Failed to mark processing')
    }
  }

  // Open Result Entry modal
  const handleOpenResultEntry = async (orderId: string) => {
    if (!onOpenResult) {
      onSelect(orderId)
      return
    }
    try {
      const res = await labApi.getOrder(orderId)
      if (res.data.success && res.data.data) {
        onOpenResult(res.data.data)
      }
    } catch {
      toast.error('Failed to fetch order details for result entry')
    }
  }

  return (
    <div className="space-y-5">
      {/* ─── Top Executive Summary Cards ────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-4 sm:p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Requisitions</p>
            <h3 className="text-2xl font-semibold text-slate-900 dark:text-white mt-1">{metrics.total}</h3>
            <span className="text-[11px] font-medium text-slate-500">All patient orders</span>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600">
            <FlaskConical className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-4 sm:p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Awaiting Sample</p>
            <h3 className="text-2xl font-semibold text-blue-600 dark:text-blue-400 mt-1">{metrics.ordered}</h3>
            <span className="text-[11px] font-medium text-blue-600">Phlebotomy pending</span>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600">
            <TestTube className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-4 sm:p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">In Testing / Analyzer</p>
            <h3 className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1">{metrics.processing}</h3>
            <span className="text-[11px] font-medium text-amber-600">Results entry queue</span>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600">
            <Clock className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-4 sm:p-5 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Reports Ready</p>
            <h3 className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">{metrics.completed}</h3>
            <span className="text-[11px] font-medium text-emerald-600">Available to print</span>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* ─── Filter Bar ──────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40">
          {/* Search Input */}
          <div className="flex flex-1 items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, UHID, order no, doctor..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] pl-9 pr-4 py-2 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
              />
            </div>
          </div>

          {/* Filter Dropdowns and Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {tabFilter === 'requests' && (
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="">All Priorities</option>
              <option value="ROUTINE">Routine</option>
              <option value="URGENT">Urgent</option>
              <option value="STAT">STAT (Emergency)</option>
            </select>

            <button
              onClick={load}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Refresh Orders"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {(tabFilter === 'requests' || tabFilter === 'collection') && canOrder && onOpenCreate && (
              <button
                onClick={() => onOpenCreate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Book Lab Test</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── Orders Table ─────────────────────────────────────────────────── */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4">Order No</th>
                <th className="py-3.5 px-4">Patient</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Tests Count</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Ordered By</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin text-[#25388c]" />
                      <span className="text-xs font-semibold">Loading Investigation Orders...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedOrders.length === 0 && filteredAdvised.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FlaskConical className="h-8 w-8 text-slate-400" />
                      <p className="text-sm font-semibold text-slate-800 dark:text-white">No Lab Orders Found</p>
                      <p className="text-xs text-slate-400">
                        {tabFilter === 'collection'
                          ? "No samples currently pending collection. Book a lab test or wait for a doctor's test request."
                          : tabFilter === 'assignment'
                          ? 'No collected samples awaiting technician or analyzer assignment.'
                          : tabFilter === 'results'
                          ? 'No orders awaiting result entry.'
                          : tabFilter === 'reports'
                          ? 'No completed reports in this view.'
                          : 'No test requests found matching the search criteria.'}
                      </p>
                      {(tabFilter === 'requests' || tabFilter === 'collection') && onOpenCreate && canOrder && (
                        <button
                          onClick={() => onOpenCreate()}
                          className="mt-3 px-4 py-2 text-xs font-bold rounded-xl bg-[#25388c] text-white cursor-pointer"
                        >
                          + Book New Lab Test
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                <>
                  {filteredAdvised.map((adv) => (
                    <tr
                      key={`adv-${adv.encounter_id}`}
                      onClick={() => setSelectedAdvised(adv)}
                      className="cursor-pointer bg-amber-50/30 hover:bg-amber-50/70 dark:bg-amber-950/10 dark:hover:bg-amber-950/30 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                          ADVISED
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-white">{adv.patient_name}</div>
                        <div className="font-mono text-xs text-slate-400">{adv.uhid}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">ROUTINE</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{adv.investigations.length}</span>
                        <span className="ml-1.5 text-xs text-slate-500">({adv.investigations.slice(0, 2).join(', ')}{adv.investigations.length > 2 ? '…' : ''})</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          Doctor Advised
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">{adv.doctor_name}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedAdvised(adv)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#25388c] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1e2d70]"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedOrders.map((o) => {
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      {/* Order No */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          onClick={() => onSelect(o.id)}
                          className="font-mono text-xs font-bold text-[#25388c] dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {o.order_no}
                        </span>
                      </td>

                      {/* Patient */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span
                            onClick={() => onSelect(o.id)}
                            className="font-bold text-sm text-slate-900 dark:text-white hover:text-[#25388c] cursor-pointer"
                          >
                            {o.patient_name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">{o.patient_uhid}</span>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                            o.priority === 'STAT'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : o.priority === 'URGENT'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {o.priority}
                        </span>
                      </td>

                      {/* Tests */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {o.test_count} Investigation(s)
                        {o.pending_count > 0 && (
                          <span className="ml-1.5 text-[10px] text-amber-600 font-bold">
                            ({o.pending_count} pending)
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <LabStatusBadge status={o.status} size="sm" />
                      </td>

                      {/* Ordered By */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500">
                        {o.ordered_by || 'OPD Doctor'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* 1. Print Booking Requisition Slip (Always Available) */}
                          <button
                            onClick={() => handlePrintBookingSlip(o)}
                            disabled={printingId === o.id}
                            className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Print Patient Test Booking Slip"
                          >
                            <Printer className={`h-4 w-4 ${printingId === o.id ? 'animate-spin' : ''}`} />
                          </button>

                          {/* 2. Collect Sample action (if ORDERED) */}
                          {canCollect && o.status === 'ORDERED' && onOpenCollect && (
                            <button
                              onClick={() => onOpenCollect(o.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white dark:bg-teal-950/50 dark:text-teal-300"
                              title="Collect Sample"
                            >
                              <TestTube className="h-3.5 w-3.5" /> Collect
                            </button>
                          )}

                          {/* 3. Mark Processing (if SAMPLE_COLLECTED) */}
                          {canCollect && o.status === 'SAMPLE_COLLECTED' && (
                            <button
                              onClick={() => handleMarkProcessing(o.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-600 hover:text-white dark:bg-orange-950/50 dark:text-orange-300"
                              title="Mark Processing in Lab"
                            >
                              <FlaskConical className="h-3.5 w-3.5" /> Process
                            </button>
                          )}

                          {/* 4. Enter Results (if PROCESSING or SAMPLE_COLLECTED) */}
                          {canResult && (o.status === 'PROCESSING' || o.status === 'SAMPLE_COLLECTED') && (
                            <button
                              onClick={() => handleOpenResultEntry(o.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white dark:bg-blue-950/50 dark:text-blue-300"
                              title="Enter Test Results"
                            >
                              <ClipboardList className="h-3.5 w-3.5" /> Results
                            </button>
                          )}

                          {/* 5. Doctor Review (if RESULT_AVAILABLE) */}
                          {canReview && o.status === 'RESULT_AVAILABLE' && onOpenReview && (
                            <button
                              onClick={() => onOpenReview(o.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white"
                              title="Doctor Review & Sign-off"
                            >
                              <Stethoscope className="h-3.5 w-3.5" /> Review
                            </button>
                          )}

                          {/* 6. Print Official Report (if RESULT_AVAILABLE or DOCTOR_REVIEWED) */}
                          {(o.status === 'RESULT_AVAILABLE' || o.status === 'DOCTOR_REVIEWED') && (
                            <button
                              onClick={() => handlePrintReport(o.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:text-emerald-300"
                              title="Print Official Diagnostic Lab Report"
                            >
                              <FileText className="h-3.5 w-3.5" /> Lab Report
                            </button>
                          )}

                          {/* 7. View Details */}
                          <button
                            onClick={() => onSelect(o.id)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100"
                            title="View Full Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                </>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
            <span className="text-xs text-slate-500 font-medium">
              Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, filteredOrders.length)} of {filteredOrders.length} orders
            </span>
            <div className="flex gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedAdvised && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedAdvised(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{selectedAdvised.patient_name}</h3>
                <p className="text-xs text-slate-500">
                  {selectedAdvised.uhid} • Advised by {selectedAdvised.doctor_name}
                </p>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Doctor Advised
              </span>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Advised Lab & Diagnostic Tests
              </p>
              <ul className="space-y-1.5">
                {selectedAdvised.investigations.map((testName) => (
                  <li
                    key={testName}
                    className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-100"
                  >
                    <FlaskConical className="h-4 w-4 text-[#25388c] dark:text-teal-400" />
                    {testName}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedAdvised(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Close
              </button>
              {onOpenCreate && canOrder && (
                <button
                  type="button"
                  onClick={() => {
                    const item = selectedAdvised
                    setSelectedAdvised(null)
                    onOpenCreate(item)
                  }}
                  className="rounded-xl bg-[#25388c] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e2d70]"
                >
                  + Book Lab Test
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
