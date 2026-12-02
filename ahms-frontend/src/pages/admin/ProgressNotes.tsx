import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
  Eye,
  X,
  Calendar,
  User,
  ChevronDown,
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

interface PatientProgressGroup {
  key: string
  patient_name: string
  patient_uh_id: string
  latest_date: string
  plans: string[]
  procedures: string[]
  completed_count: number
  complications_count: number
  items: ProgressNote[]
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
  const [selectedPatient, setSelectedPatient] = useState<PatientProgressGroup | null>(null)
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null)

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

  const groupedPatients = useMemo<PatientProgressGroup[]>(() => {
    if (!notes) return []
    const map = new Map<string, PatientProgressGroup>()
    for (const n of notes) {
      const key = `${n.patient_uh_id || ''}::${n.patient_name || ''}`
      let grp = map.get(key)
      if (!grp) {
        grp = {
          key,
          patient_name: n.patient_name,
          patient_uh_id: n.patient_uh_id,
          latest_date: n.session_date,
          plans: [],
          procedures: [],
          completed_count: 0,
          complications_count: 0,
          items: [],
        }
        map.set(key, grp)
      }
      grp.items.push(n)
      if (n.session_date > grp.latest_date) grp.latest_date = n.session_date
      if (n.plan_no && !grp.plans.includes(n.plan_no)) grp.plans.push(n.plan_no)
      if (n.procedure_name && !grp.procedures.includes(n.procedure_name)) grp.procedures.push(n.procedure_name)
      if (n.status === 'COMPLETED') grp.completed_count += 1
      if (n.complications && n.complications.trim()) grp.complications_count += 1
    }
    return Array.from(map.values())
  }, [notes])

  // Pagination calculations (grouped by patient)
  const totalPages = Math.max(1, Math.ceil(groupedPatients.length / PAGE_SIZE))
  const paginatedPatients = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return groupedPatients.slice(start, start + PAGE_SIZE)
  }, [groupedPatients, currentPage])

  // Page range helper — show max 5 page buttons
  const pageNumbers = useMemo(() => {
    const pages: number[] = []
    let start = Math.max(1, currentPage - 2)
    const end = Math.min(totalPages, start + 4)
    if (end - start < 4) start = Math.max(1, end - 4)
    for (let i = start; i <= end; i++) pages.push(i)
    return pages
  }, [currentPage, totalPages])

  const startEntry = groupedPatients.length > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0
  const endEntry = Math.min(currentPage * PAGE_SIZE, groupedPatients.length)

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
          {groupedPatients.length > 0 && (
            <span className="text-xs text-slate-400">
              Showing <strong>{startEntry}–{endEntry}</strong> of <strong>{groupedPatients.length}</strong> patients ({notes?.length ?? 0} sessions)
            </span>
          )}
        </div>

        {!notes ? (
          <Spinner label="Loading progress notes..." />
        ) : groupedPatients.length === 0 ? (
          <EmptyState message="No progress notes recorded yet. Notes appear here as therapists document sessions." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table headers={['Patient', 'Plans & Procedures', 'Sessions', 'Latest Date', 'Complications', 'Action']}>
                {paginatedPatients.map((g) => (
                  <tr
                    key={g.key}
                    onClick={() => {
                      setSelectedPatient(g)
                      setExpandedSessionId(g.items[0]?.session_id ?? null)
                    }}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{g.patient_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">{g.patient_uh_id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        {g.procedures.join(', ') || '—'}
                      </div>
                      <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {g.plans.join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{g.items.length}</span> sessions
                      <span className="text-slate-400"> · {g.completed_count} completed</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {g.latest_date}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {g.complications_count > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/40 px-2.5 py-0.5 text-rose-600 dark:text-rose-400 font-semibold">
                          <AlertTriangle size={12} /> {g.complications_count} flagged
                        </span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedPatient(g)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Eye size={13} /> View Profile &amp; Notes
                      </button>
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
                  {groupedPatients.length} patients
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

      {/* Patient Progress Profile Popup Modal */}
      {selectedPatient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setSelectedPatient(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-700 to-teal-500 text-white font-bold text-sm">
                  {selectedPatient.patient_name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('')}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-foreground truncate">
                    {selectedPatient.patient_name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
                    <span className="font-mono font-semibold text-foreground">UHID: {selectedPatient.patient_uh_id}</span>
                    <span>·</span>
                    <span>{selectedPatient.items.length} Sessions</span>
                    <span>·</span>
                    <span>{selectedPatient.completed_count} Completed</span>
                    {selectedPatient.complications_count > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-rose-600 font-semibold">{selectedPatient.complications_count} Complications</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Session Notes Grouped by Plan & Sorted by Session # */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {(() => {
                const planMap = new Map<string, { plan_id: string; plan_no: string; procedure_name: string; sessions: ProgressNote[] }>()
                for (const item of selectedPatient.items) {
                  const pKey = item.plan_id || item.plan_no
                  let pGrp = planMap.get(pKey)
                  if (!pGrp) {
                    pGrp = {
                      plan_id: item.plan_id,
                      plan_no: item.plan_no,
                      procedure_name: item.procedure_name,
                      sessions: [],
                    }
                    planMap.set(pKey, pGrp)
                  }
                  pGrp.sessions.push(item)
                }

                return Array.from(planMap.values()).map((planGrp) => {
                  const sortedSessions = [...planGrp.sessions].sort(
                    (a, b) => a.session_number - b.session_number || a.session_date.localeCompare(b.session_date)
                  )
                  return (
                    <div key={planGrp.plan_id || planGrp.plan_no} className="rounded-xl border border-border overflow-hidden">
                      {/* Plan Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-4 py-2.5 border-b border-border">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {planGrp.plan_no}
                          </span>
                          <span className="text-muted-foreground">•</span>
                          <span className="font-semibold text-foreground">{planGrp.procedure_name}</span>
                          <span className="rounded-full bg-background border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            {sortedSessions.length} {sortedSessions.length === 1 ? 'Session' : 'Sessions'}
                          </span>
                        </div>
                        <Link
                          to={`/admin/treatment-plans/${planGrp.plan_id}`}
                          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Open Plan →
                        </Link>
                      </div>

                      {/* Ordered Sessions List */}
                      <div className="divide-y divide-border/70">
                        {sortedSessions.map((n) => {
                          const isOpen = expandedSessionId === n.session_id
                          const hasComp = Boolean(n.complications && n.complications.trim())
                          return (
                            <div key={n.session_id} className="bg-card">
                              <button
                                type="button"
                                onClick={() => setExpandedSessionId(isOpen ? null : n.session_id)}
                                className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-muted/25 transition-colors cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                  <span className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded-md">
                                    Session #{n.session_number}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                                    <Calendar size={12} className="text-teal-600" /> {n.session_date}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-muted-foreground">
                                    <User size={12} /> {n.therapist_name || '—'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {hasComp && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                                      <AlertTriangle size={11} /> Complication
                                    </span>
                                  )}
                                  <Badge color={statusColor(n.status)}>{n.status}</Badge>
                                  <ChevronDown
                                    size={14}
                                    className={`text-muted-foreground transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                                  />
                                </div>
                              </button>

                              {isOpen && (
                                <div className="px-4 pb-3.5 pt-1 space-y-2.5 text-xs bg-muted/10 border-t border-border/40">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div className="rounded-lg bg-card border border-border/70 p-2.5">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Before Condition</div>
                                      <div className="mt-0.5 text-foreground">{n.before_condition || '—'}</div>
                                    </div>
                                    <div className="rounded-lg bg-card border border-border/70 p-2.5">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">After Condition</div>
                                      <div className="mt-0.5 text-foreground">{n.after_condition || '—'}</div>
                                    </div>
                                  </div>

                                  {(n.observations || n.notes) && (
                                    <div className="rounded-lg bg-card border border-border/70 p-2.5">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Observations &amp; Notes</div>
                                      <div className="mt-0.5 text-foreground">{n.observations || n.notes}</div>
                                    </div>
                                  )}

                                  {hasComp && (
                                    <div className="rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 p-2.5 text-rose-700 dark:text-rose-300">
                                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider">
                                        <AlertTriangle size={12} /> Complications Reported
                                      </div>
                                      <div className="mt-0.5 font-medium">{n.complications}</div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })
              })()}
            </div>

            {/* Footer */}
            <div className="flex justify-end border-t border-border bg-muted/20 px-5 py-3 shrink-0">
              <Button type="button" variant="secondary" onClick={() => setSelectedPatient(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
