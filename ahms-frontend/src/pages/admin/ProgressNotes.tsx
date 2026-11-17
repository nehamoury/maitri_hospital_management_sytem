import { useEffect, useMemo, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, Table, EmptyState, Spinner, PageHeader, Input, Button } from '../../components/ui'
import {
  RefreshCw,
  Search,
  AlertTriangle,
  ClipboardList,
  FilePenLine,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react'

interface ProgressNote {
  session_id: string
  plan_id: string
  plan_no: string
  patient_name: string
  patient_uh_id: string
  procedure_name: string
  procedure_category: string
  therapist_name?: string
  session_number: number
  session_date: string
  status: string
  before_condition?: string
  after_condition?: string
  complications?: string
  observations?: string
  notes?: string
  completed_at?: string
}

const statusColor = (s: string): 'green' | 'blue' | 'red' | 'amber' | 'slate' =>
  s === 'COMPLETED' ? 'green' : s === 'IN_PROGRESS' ? 'blue' : s === 'CANCELLED' ? 'red' : s === 'NO_SHOW' ? 'red' : 'amber'

const PAGE_SIZE = 10

export default function ProgressNotes() {
  const [notes, setNotes] = useState<ProgressNote[] | null>(null)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [error, setError] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search), 250)
    return () => window.clearTimeout(t)
  }, [search])

  // Reset to page 1 on search change
  useEffect(() => {
    setCurrentPage(1)
  }, [debounced])

  const load = () => {
    const params: Record<string, string> = {}
    if (debounced.trim()) params.search = debounced.trim()
    api
      .get<{ data: ProgressNote[] }>('/treatment-sessions/notes', { params })
      .then((res) => setNotes(res.data.data ?? []))
      .catch((err) => setError(errorMessage(err, 'Failed to load progress notes')))
  }

  useEffect(load, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => {
    const list = notes ?? []
    const complications = list.filter((n) => n.complications && n.complications.trim()).length
    const plans = new Set(list.map((n) => n.plan_id)).size
    return { total: list.length, complications, plans }
  }, [notes])

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil((notes?.length ?? 0) / PAGE_SIZE))
  const paginatedNotes = useMemo(() => {
    if (!notes) return []
    const start = (currentPage - 1) * PAGE_SIZE
    return notes.slice(start, start + PAGE_SIZE)
  }, [notes, currentPage])

  // Page range helper — show max 5 page buttons
  const pageNumbers = useMemo(() => {
    const pages: number[] = []
    let start = Math.max(1, currentPage - 2)
    const end = Math.min(totalPages, start + 4)
    if (end - start < 4) start = Math.max(1, end - 4)
    for (let i = start; i <= end; i++) pages.push(i)
    return pages
  }, [currentPage, totalPages])

  const startEntry = notes && notes.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0
  const endEntry = notes ? Math.min(currentPage * PAGE_SIZE, notes.length) : 0

  return (
    <div>
      <PageHeader
        title="Progress Notes"
        subtitle="Therapist notes, before & after condition and complications recorded during physiotherapy and treatment sessions"
        action={
          <Button variant="secondary" onClick={() => load()} title="Refresh progress notes">
            <RefreshCw size={15} className="mr-1" /> Refresh
          </Button>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <FilePenLine size={18} />
          </div>
          <div>
            <div className="text-xl font-bold text-slate-800">{notes === null ? '—' : stats.total}</div>
            <p className="text-xs text-slate-500">Sessions with notes</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <AlertTriangle size={18} />
          </div>
          <div>
            <div className="text-xl font-bold text-slate-800">{notes === null ? '—' : stats.complications}</div>
            <p className="text-xs text-slate-500">Sessions with complications</p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ClipboardList size={18} />
          </div>
          <div>
            <div className="text-xl font-bold text-slate-800">{notes === null ? '—' : stats.plans}</div>
            <p className="text-xs text-slate-500">Treatment plans covered</p>
          </div>
        </Card>
      </div>

      <Card>
        {/* Search bar + count */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="relative max-w-xs flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search patient or UHID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {notes && notes.length > 0 && (
            <span className="text-xs text-slate-400">
              Showing <strong>{startEntry}–{endEntry}</strong> of <strong>{notes.length}</strong> entries
            </span>
          )}
        </div>

        {!notes ? (
          <Spinner label="Loading progress notes..." />
        ) : notes.length === 0 ? (
          <EmptyState message="No progress notes recorded yet. Notes appear here as therapists document sessions." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Date', 'Patient', 'Plan', 'Procedure', 'Sess #', 'Therapist', 'Status', 'Complications']}>
                {paginatedNotes.map((n) => (
                  <tr key={n.session_id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3 text-sm text-slate-600">{n.session_date}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{n.patient_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{n.patient_uh_id}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-emerald-700">{n.plan_no}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{n.procedure_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">#{n.session_number}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{n.therapist_name || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge color={statusColor(n.status)}>{n.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {n.complications && n.complications.trim() ? (
                        <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle size={13} /> Yes</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            </div>

            {/* ── Pagination Bar ── */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 flex-wrap">
                {/* Left: entries info */}
                <span className="text-xs text-slate-500">
                  Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
                  {' · '}
                  {notes.length} total entries
                </span>

                {/* Right: page buttons */}
                <div className="flex items-center gap-1">
                  {/* First */}
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    title="First page"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronsLeft size={14} />
                  </button>
                  {/* Prev */}
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    title="Previous page"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={14} />
                  </button>

                  {/* Page numbers */}
                  {pageNumbers.map((pg) => (
                    <button
                      key={pg}
                      onClick={() => setCurrentPage(pg)}
                      className={`min-w-[32px] h-8 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                        pg === currentPage
                          ? 'bg-primary border-primary text-white shadow-xs'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {pg}
                    </button>
                  ))}

                  {/* Next */}
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    title="Next page"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRightIcon size={14} />
                  </button>
                  {/* Last */}
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages}
                    title="Last page"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronsRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
