import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, openPrescriptionPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, EmptyState, Spinner, PageHeader, Button, Input, Badge, Table } from '../../components/ui'
import { Eye, EyeOff, FileText, Printer, RefreshCw, Search, Pill } from 'lucide-react'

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

interface PrescriptionListItem {
  id: string
  encounter_id: string
  doctor_name: string
  status: string
  notes: string
  patient_name: string
  patient_uh_id: string
  patient_id: string
  items: RxItem[]
  created_at: string
  verified_at?: string
  verified_by_name?: string
  cancelled_at?: string
  cancelled_by_name?: string
  cancellation_reason?: string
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

export default function PrescriptionsList() {
  const [list, setList] = useState<PrescriptionListItem[] | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [printingId, setPrintingId] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    const params: Record<string, string> = {}
    if (search.trim()) params.search = search.trim()
    if (status) params.status = status
    api
      .get<{ data: PrescriptionListItem[] }>('/prescriptions', { params })
      .then((res) => {
        setList(res.data.data ?? [])
        setError('')
      })
      .catch((err) => {
        setList([])
        setError(errorMessage(err, 'Failed to load prescriptions'))
      })
      .finally(() => setLoading(false))
  }

  useEffect(load, [search, status])

  const print = async (rx: PrescriptionListItem) => {
    setError('')
    setPrintingId(rx.id)
    try {
      await openPrescriptionPrint(rx.id)
    } catch (err) {
      setError(errorMessage(err, 'Failed to open print view'))
    } finally {
      setPrintingId(null)
    }
  }

  const medicineSummary = (items: RxItem[]) => {
    if (!items || items.length === 0) return <span className="italic text-slate-400">No medicines</span>
    const names = items.map((it) => it.medicine).filter(Boolean)
    const shown = names.slice(0, 2).join(', ')
    return (
      <span className="text-slate-700 dark:text-slate-200">
        {shown}
        {names.length > 2 && <span className="text-slate-400"> +{names.length - 2} more</span>}
      </span>
    )
  }

  return (
    <div>
      <PageHeader
        title="Prescriptions"
        subtitle="All prescriptions written across the hospital — view details and print."
        action={
          <Button variant="secondary" onClick={load} disabled={loading} className="inline-flex items-center gap-1.5">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        }
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 w-4 h-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by patient name or UHID..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key || 'all'}
                type="button"
                onClick={() => setStatus(f.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all border ${
                  status === f.key
                    ? 'bg-indigo-700 text-white border-indigo-700 shadow-2xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <Card>
        {!list || (loading && list.length === 0) ? (
          <Spinner label="Loading prescriptions..." />
        ) : list.length === 0 ? (
          <EmptyState
            message={
              search || status
                ? 'No prescriptions match this search or filter'
                : 'No prescriptions have been written yet'
            }
          />
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Pill className="w-3.5 h-3.5 text-indigo-600" />
                {list.length} prescription{list.length === 1 ? '' : 's'}
              </span>
              <span className="text-[11px] text-slate-400">Newest first</span>
            </div>
            <Table headers={['Date', 'Patient', 'Doctor', 'Medicines', 'Status', 'Actions']}>
              {list.map((rx) => {
                const expanded = openId === rx.id
                return [
                  <tr
                    key={rx.id}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                      expanded ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : ''
                    }`}
                  >
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {new Date(rx.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                      <div className="text-[10px] text-slate-400">
                        {new Date(rx.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        {rx.patient_id ? (
                          <Link
                            to={`/admin/patients/${rx.patient_id}`}
                            className="font-medium text-slate-800 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                          >
                            {rx.patient_name?.trim() ? rx.patient_name : <span className="italic text-slate-400">Unnamed Patient</span>}
                          </Link>
                        ) : (
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {rx.patient_name || '—'}
                          </span>
                        )}
                        {rx.patient_uh_id && (
                          <span className="font-mono text-[10px] text-slate-400">{rx.patient_uh_id}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-200">
                      {rx.doctor_name?.trim() ? rx.doctor_name : <span className="italic text-slate-400">Not assigned</span>}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-[10px] text-slate-400">{rx.items?.length ?? 0} item{(rx.items?.length ?? 0) === 1 ? '' : 's'}</span>
                        {medicineSummary(rx.items)}
                      </div>
                    </td>
                    <td className="px-4 py-3">{statusBadge(rx.status)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="inline-flex items-center justify-start gap-1.5">
                        <button
                          type="button"
                          onClick={() => setOpenId(expanded ? null : rx.id)}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-all border cursor-pointer ${
                            expanded
                              ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-indigo-600 border-slate-200 dark:border-slate-700'
                          }`}
                          title={expanded ? 'Hide prescription details' : 'View prescription details'}
                          aria-label={expanded ? 'Hide prescription details' : 'View prescription details'}
                        >
                          {expanded ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <Can permission="prescription.print">
                          <button
                            type="button"
                            onClick={() => print(rx)}
                            disabled={printingId === rx.id}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-all border border-emerald-200/80 dark:border-emerald-800 cursor-pointer disabled:opacity-60"
                            title={printingId === rx.id ? 'Opening print...' : 'Print prescription'}
                            aria-label="Print prescription"
                          >
                            <Printer className={`w-4 h-4 ${printingId === rx.id ? 'animate-pulse' : ''}`} />
                          </button>
                        </Can>
                      </div>
                    </td>
                  </tr>,
                  expanded ? (
                    <tr key={`${rx.id}-detail`} className="bg-indigo-50/30 dark:bg-indigo-950/10">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="rounded-xl border border-indigo-100 dark:border-indigo-900/50 bg-white dark:bg-slate-900 p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                              <FileText className="w-3.5 h-3.5" /> Prescription details
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">#{rx.id.slice(0, 8)}</span>
                          </div>
                          {rx.items && rx.items.length > 0 ? (
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs whitespace-nowrap">
                                <thead>
                                  <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-[11px] uppercase tracking-wide text-slate-400">
                                    <th className="py-1.5 pr-4">Medicine</th>
                                    <th className="py-1.5 pr-4">Formulation</th>
                                    <th className="py-1.5 pr-4">Dose</th>
                                    <th className="py-1.5 pr-4">Frequency</th>
                                    <th className="py-1.5 pr-4">Duration</th>
                                    <th className="py-1.5 pr-4">Anupana</th>
                                    <th className="py-1.5 pr-4">Instructions</th>
                                    <th className="py-1.5 pr-4">Qty</th>
                                    <th className="py-1.5">Dispensed</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rx.items.map((it) => (
                                    <tr key={it.id} className="border-t border-slate-100 dark:border-slate-800">
                                      <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-100">{it.medicine}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.formulation || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.dose || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.frequency || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.duration || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.anupana || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.instructions || '-'}</td>
                                      <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{it.quantity}</td>
                                      <td className="py-2 text-slate-600 dark:text-slate-300">{it.dispensed_qty}/{it.quantity}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">No medicine lines recorded.</p>
                          )}
                          {rx.verified_at && (
                            <div className="mt-3 rounded-lg bg-purple-50 dark:bg-purple-950/30 p-3 text-xs text-purple-800 dark:text-purple-200">
                              <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-purple-500">
                                Pharmacy verification
                              </span>
                              {rx.verified_by_name ? `Verified by ${rx.verified_by_name} · ` : 'Verified · '}
                              {new Date(rx.verified_at).toLocaleString()}
                            </div>
                          )}
                          {rx.cancelled_at && (
                            <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-200">
                              <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-red-500">
                                Cancellation
                              </span>
                              <p>
                                {rx.cancelled_by_name ? `Cancelled by ${rx.cancelled_by_name} · ` : 'Cancelled · '}
                                {new Date(rx.cancelled_at).toLocaleString()}
                              </p>
                              {rx.cancellation_reason && <p className="mt-1">Reason: {rx.cancellation_reason}</p>}
                            </div>
                          )}
                          {rx.notes && (
                            <div className="mt-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3">
                              <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Notes / Description
                              </span>
                              <p className="whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200">{rx.notes}</p>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : null,
                ]
              })}
            </Table>
          </>
        )}
      </Card>
    </div>
  )
}
