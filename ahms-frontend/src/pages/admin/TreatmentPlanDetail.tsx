import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errorMessage, openDocPrint } from '../../lib/api'
import { ArrowLeft, Printer, User, Calendar, Clock, Activity } from 'lucide-react'
import { Can } from '../../lib/can'
import { Badge, EmptyState, Spinner, Button, Input, Select, Field } from '../../components/ui'

interface Therapist {
  id: string
  full_name: string
}

interface Session {
  id: string
  session_number: number
  session_date: string
  therapist_user_id?: string
  therapist_name?: string
  therapist_overridden?: boolean
  status: string
  duration_minutes?: number
  materials_used?: string
  before_condition?: string
  after_condition?: string
  complications?: string
  observations?: string
  notes?: string
  started_at?: string
  completed_at?: string
}

interface Plan {
  id: string
  plan_no: string
  patient_id: string
  patient_name: string
  patient_uh_id: string
  procedure_name: string
  procedure_category: string
  doctor_name: string
  indication: string
  planned_sessions: number
  frequency: string
  start_date: string
  end_date?: string
  therapist_name?: string
  status: string
  notes?: string
  approved_by?: string
  final_assessment?: string
  completed_by?: string
  created_at: string
  sessions: Session[]
}

const planStatusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'APPROVED' || s === 'IN_PROGRESS' ? 'blue' : 'amber'

const sessionStatusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'CANCELLED' || s === 'NO_SHOW' ? 'red' : s === 'IN_PROGRESS' ? 'blue' : s === 'RESCHEDULED' ? 'amber' : 'slate'

export default function TreatmentPlanDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [plan, setPlan] = useState<Plan | null>(null)
  const [therapists, setTherapists] = useState<Therapist[]>([])
  const [error, setError] = useState('')
  const [assessment, setAssessment] = useState('')
  const [expandedSession, setExpandedSession] = useState<string | null>(null)

  const [activeSession, setActiveSession] = useState<Session | null>(null)
  const [sessionMode, setSessionMode] = useState<'start' | 'complete' | 'skip' | 'reschedule' | null>(null)
  const [sessionForm, setSessionForm] = useState({ duration_minutes: '', materials_used: '', before_condition: '', after_condition: '', complications: '', observations: '', notes: '', reason: '', reschedule_date: '', reschedule_start_time: '10:00' })

  const [reassignMode, setReassignMode] = useState<'plan' | 'session' | null>(null)
  const [reassignSessionId, setReassignSessionId] = useState<string | null>(null)
  const [reassignTherapistId, setReassignTherapistId] = useState<string>('')
  const [reassignReason, setReassignReason] = useState<string>('')
  const [reassignPreview, setReassignPreview] = useState<any>(null)

  const load = () => {
    if (!id) return
    api
      .get<{ data: Plan }>(`/treatment-plans/${id}`)
      .then((res) => {
        setPlan(res.data.data)
        setAssessment(res.data.data.final_assessment || '')
        setError('')
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load treatment plan')))
  }

  useEffect(() => {
    load()
    api.get<{ data: Therapist[] }>('/therapists').then((res) => setTherapists(res.data.data)).catch(() => { })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (reassignMode === 'plan' && plan && reassignTherapistId) {
      api.get(`/treatment-plans/${plan.id}/reassign-therapist/preview`, { params: { therapist_user_id: reassignTherapistId } })
        .then((res) => setReassignPreview(res.data.data))
        .catch(() => setReassignPreview(null))
    } else {
      setReassignPreview(null)
    }
  }, [reassignMode, plan, reassignTherapistId])

  const approve = async () => {
    if (!plan) return
    try {
      await api.post(`/treatment-plans/${plan.id}/approve`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to approve plan'))
    }
  }

  const cancel = async () => {
    if (!plan) return
    if (!confirm('Are you sure you want to cancel this plan?')) return
    try {
      await api.post(`/treatment-plans/${plan.id}/cancel`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to cancel plan'))
    }
  }

  const complete = async () => {
    if (!plan) return
    if (!assessment.trim()) {
      alert('Final assessment is required to complete the plan')
      return
    }
    if (!confirm('Mark this plan as complete?')) return
    try {
      await api.post(`/treatment-plans/${plan.id}/complete`, { final_assessment: assessment })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to complete plan'))
    }
  }

  const openSessionModal = (session: Session, mode: 'start' | 'complete' | 'skip' | 'reschedule') => {
    setActiveSession(session)
    setSessionMode(mode)
    setSessionForm({
      duration_minutes: session.duration_minutes?.toString() || '',
      materials_used: session.materials_used || '',
      before_condition: session.before_condition || '',
      after_condition: session.after_condition || '',
      complications: session.complications || '',
      observations: session.observations || '',
      notes: session.notes || '',
      reason: '',
      reschedule_date: new Date().toISOString().slice(0, 10),
      reschedule_start_time: '10:00',
    })
  }

  const closeSessionModal = () => {
    setActiveSession(null)
    setSessionMode(null)
  }

  const startSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession) return
    try {
      await api.post(`/treatment-sessions/${activeSession.id}/start`, { before_condition: sessionForm.before_condition })
      closeSessionModal()
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to start session'))
    }
  }

  const completeSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession) return
    try {
      await api.post(`/treatment-sessions/${activeSession.id}/complete`, {
        duration_minutes: parseInt(sessionForm.duration_minutes || '0', 10),
        materials_used: sessionForm.materials_used,
        after_condition: sessionForm.after_condition,
        complications: sessionForm.complications,
        observations: sessionForm.observations,
        notes: sessionForm.notes,
      })
      closeSessionModal()
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to complete session'))
    }
  }

  const noShowSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession) return
    try {
      await api.post(`/treatment-sessions/${activeSession.id}/no-show`, { reason: sessionForm.reason || 'Patient absent' })
      closeSessionModal()
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to mark absent'))
    }
  }

  const rescheduleSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSession) return
    try {
      await api.post(`/treatment-sessions/${activeSession.id}/reschedule`, {
        date: sessionForm.reschedule_date,
        start_time: sessionForm.reschedule_start_time,
        reason: sessionForm.reason || 'Rescheduled after patient absence',
      })
      closeSessionModal()
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to reschedule session'))
    }
  }

  const handleReassignPlan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!plan) return
    try {
      await api.post(`/treatment-plans/${plan.id}/reassign-therapist`, { therapist_user_id: reassignTherapistId, reason: reassignReason })
      setReassignMode(null)
      setReassignReason('')
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to reassign plan therapist'))
    }
  }

  const handleReassignSession = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reassignSessionId || !plan) return
    try {
      await api.patch(`/treatment-sessions/${reassignSessionId}/therapist`, { therapist_user_id: reassignTherapistId, reason: reassignReason })
      setReassignMode(null)
      setReassignSessionId(null)
      setReassignReason('')
      load()
    } catch (err) {
      alert(errorMessage(err, 'Failed to reassign session therapist'))
    }
  }

  if (!plan && !error) {
    return (
      <div>
        <Spinner label="Loading treatment plan..." />
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        <EmptyState message="Treatment plan could not be loaded" />
        <Button variant="secondary" onClick={() => navigate('/admin/treatment-plans')}>
          <ArrowLeft size={14} className="mr-1" /> Back to Treatment Plans
        </Button>
      </div>
    )
  }

  const activeSessions = plan.sessions.filter((s) => s.status !== 'RESCHEDULED')
  const totalSessions = activeSessions.length
  const completedSessions = plan.sessions.filter((s) => s.status === 'COMPLETED').length
  const progressPercent = totalSessions > 0 ? (completedSessions / totalSessions) * 100 : 0
  const isOpen = plan.status === 'PLANNED' || plan.status === 'APPROVED' || plan.status === 'IN_PROGRESS'

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {/* Plan header */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/treatment-plans"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft size={14} /> Back to Treatment Plans
            </Link>
            <span className="rounded-md bg-slate-200/70 px-2.5 py-1 font-mono text-xs font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
              {plan.plan_no}
            </span>
            <Badge color={planStatusColor(plan.status)}>{plan.status}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/admin/patients/${plan.patient_id}`}>
              <Button variant="secondary" className="h-8 px-3 py-1.5 text-xs">
                <User size={14} className="mr-1" /> View Patient
              </Button>
            </Link>
            <Button
              variant="secondary"
              className="h-8 px-3 py-1.5 text-xs"
              onClick={() => openDocPrint(`/treatment-plans/${plan.id}/print`).catch(() => {})}
            >
              <Printer size={14} className="mr-1" /> Print
            </Button>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-800 dark:text-slate-100" style={{ fontFamily: "'Poppins', sans-serif" }}>
              {plan.procedure_name}
            </h1>
            {plan.procedure_category && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                {plan.procedure_category}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">{plan.patient_name}</span> ({plan.patient_uh_id}) · Prescribed by{' '}
            <span className="font-medium">{plan.doctor_name}</span>
          </p>

          <div className="mt-5 mb-2 flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5"><Activity size={14} /> Treatment Progress</span>
            <span>{completedSessions} of {totalSessions} Sessions</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${progressPercent === 100 ? 'bg-emerald-500' : 'bg-blue-500'}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Plan info */}
      <div className="grid gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Frequency</p>
          <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{plan.frequency}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Schedule</p>
          <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-slate-800 dark:text-slate-100">
            <Calendar size={13} /> {plan.start_date} → {plan.end_date || '—'}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Session Duration</p>
          <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-slate-800 dark:text-slate-100">
            <Clock size={13} /> {plan.sessions[0]?.duration_minutes ? `${plan.sessions[0].duration_minutes} mins` : '—'}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Assigned Therapist</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{plan.therapist_name || 'Unassigned'}</p>
            <Can permission="treatment.update">
              {isOpen && (
                <button
                  onClick={() => setReassignMode('plan')}
                  className="text-xs font-medium text-blue-600 underline underline-offset-2 hover:text-blue-800"
                >
                  Change
                </button>
              )}
            </Can>
          </div>
        </div>
        {plan.indication && (
          <div className="sm:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Indication / Notes</p>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              {plan.indication} {plan.notes ? `— ${plan.notes}` : ''}
            </p>
          </div>
        )}
      </div>

      {/* Sessions */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-4 text-base font-semibold text-slate-800 dark:text-slate-100">Execution Schedule</h3>
        <div className="space-y-3">
          {plan.sessions.map((s) => (
            <div key={s.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
              <div
                className="flex cursor-pointer flex-wrap items-center justify-between gap-4 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                onClick={() => setExpandedSession(expandedSession === s.id ? null : s.id)}
              >
                <div className="flex items-center gap-4">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full font-bold ${s.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-700' : s.status === 'SKIPPED' ? 'bg-red-100 text-red-700' : s.status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                    {s.session_number}
                  </div>
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{s.session_date}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {s.therapist_name || plan.therapist_name || 'Unassigned Therapist'}
                      {s.therapist_overridden && <span className="ml-1 font-medium text-amber-600">(Override)</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge color={sessionStatusColor(s.status)}>{s.status}</Badge>
                  <span className="text-xs text-slate-400">{expandedSession === s.id ? '▲' : '▼'}</span>
                </div>
              </div>

              {expandedSession === s.id && (
                <div className="border-t border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  {(s.before_condition || s.after_condition || s.observations || s.complications || s.materials_used) ? (
                    <div className="mb-4 grid gap-4 rounded-lg border border-slate-100 bg-white p-4 text-sm text-slate-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 sm:grid-cols-2">
                      {s.before_condition && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Before Session</p><p>{s.before_condition}</p></div>}
                      {s.after_condition && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">After Session</p><p>{s.after_condition}</p></div>}
                      {s.materials_used && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Materials Used</p><p>{s.materials_used}</p></div>}
                      {s.duration_minutes && <div><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Duration</p><p>{s.duration_minutes} mins</p></div>}
                      {s.observations && <div className="sm:col-span-2"><p className="mb-1 text-xs font-semibold uppercase text-slate-500">Observations</p><p>{s.observations}</p></div>}
                      {s.complications && <div className="sm:col-span-2"><p className="mb-1 text-xs font-semibold uppercase text-red-400">Complications</p><p className="text-red-700">{s.complications}</p></div>}
                    </div>
                  ) : (
                    <div className="mb-4 text-sm italic text-slate-500 dark:text-slate-400">No clinical notes recorded yet.</div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Can permission="treatment.session">
                      {(s.status === 'SCHEDULED' || s.status === 'CONFIRMED') && (
                        <>
                          <Button onClick={() => openSessionModal(s, 'start')}>Start Session</Button>
                          <Button variant="danger" onClick={() => openSessionModal(s, 'skip')}>Mark Absent</Button>
                          <Can permission="treatment.update">
                            <Button variant="secondary" onClick={() => { setReassignMode('session'); setReassignSessionId(s.id) }}>Reassign Therapist</Button>
                          </Can>
                        </>
                      )}
                      {s.status === 'IN_PROGRESS' && (
                        <Button onClick={() => openSessionModal(s, 'complete')} className="bg-emerald-600 hover:bg-emerald-700">Complete Session</Button>
                      )}
                    </Can>
                    {s.status === 'NO_SHOW' && (
                      <Can permission="treatment.reschedule">
                        <Button onClick={() => openSessionModal(s, 'reschedule')}>Reschedule Session</Button>
                      </Can>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Plan actions */}
      {isOpen && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-end gap-3">
            <Can permission="treatment.complete">
              <div className="min-w-[240px] flex-1">
                <Field label="Final Clinical Assessment">
                  <Input value={assessment} onChange={(e) => setAssessment(e.target.value)} placeholder="Final treatment outcome summary..." />
                </Field>
              </div>
            </Can>
            <div className="flex items-center gap-2">
              {plan.status === 'PLANNED' && (
                <Can permission="treatment.approve">
                  <Button onClick={approve}>Approve Plan</Button>
                </Can>
              )}
              <Can permission="treatment.update">
                <Button variant="danger" onClick={cancel}>Cancel Plan</Button>
              </Can>
              <Can permission="treatment.complete">
                <Button onClick={complete} disabled={!assessment.trim()}>Complete Plan</Button>
              </Can>
            </div>
          </div>
        </div>
      )}

      {!isOpen && plan.final_assessment && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Final Clinical Assessment</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{plan.final_assessment}</p>
        </div>
      )}

      {/* Session Action Modal (Start / Complete / Skip) */}
      {activeSession && sessionMode && (
        <div role="dialog" aria-modal="true" aria-label="Session Action" className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" onClick={closeSessionModal}>
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
              <h3 className="text-lg font-semibold text-slate-800">
                {sessionMode === 'start' && `Start Session ${activeSession.session_number}`}
                {sessionMode === 'complete' && `Complete Session ${activeSession.session_number}`}
                {sessionMode === 'skip' && `Mark Absent ${activeSession.session_number}`}
                {sessionMode === 'reschedule' && `Reschedule Session ${activeSession.session_number}`}
              </h3>
            </div>
            <form onSubmit={sessionMode === 'start' ? startSession : sessionMode === 'complete' ? completeSession : sessionMode === 'reschedule' ? rescheduleSession : noShowSession} className="grid gap-4 p-6">
              {sessionMode === 'start' && (
                <Field label="Before Condition (Optional)">
                  <Input value={sessionForm.before_condition} onChange={(e) => setSessionForm({ ...sessionForm, before_condition: e.target.value })} placeholder="Patient's condition before starting..." />
                </Field>
              )}

              {sessionMode === 'complete' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Duration (minutes)">
                      <Input type="number" min={1} value={sessionForm.duration_minutes} onChange={(e) => setSessionForm({ ...sessionForm, duration_minutes: e.target.value })} required />
                    </Field>
                    <Field label="Materials Used">
                      <Input value={sessionForm.materials_used} onChange={(e) => setSessionForm({ ...sessionForm, materials_used: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="After Condition">
                    <Input value={sessionForm.after_condition} onChange={(e) => setSessionForm({ ...sessionForm, after_condition: e.target.value })} placeholder="Patient's condition after session..." />
                  </Field>
                  <Field label="Observations">
                    <Input value={sessionForm.observations} onChange={(e) => setSessionForm({ ...sessionForm, observations: e.target.value })} />
                  </Field>
                  <Field label="Complications">
                    <Input value={sessionForm.complications} onChange={(e) => setSessionForm({ ...sessionForm, complications: e.target.value })} placeholder="Any complications (if none, write 'none')" />
                  </Field>
                  <Field label="Notes">
                    <Input value={sessionForm.notes} onChange={(e) => setSessionForm({ ...sessionForm, notes: e.target.value })} placeholder="Any notes..." />
                  </Field>
                </>
              )}

              {sessionMode === 'skip' && (
                <Field label="Reason for Skipping *">
                  <Input value={sessionForm.reason} onChange={(e) => setSessionForm({ ...sessionForm, reason: e.target.value })} required placeholder="E.g., Patient felt unwell, missed appointment..." />
                </Field>
              )}

              {sessionMode === 'reschedule' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="New Date *">
                      <Input
                        type="date"
                        min={new Date().toISOString().slice(0, 10)}
                        value={sessionForm.reschedule_date}
                        onChange={(e) => setSessionForm({ ...sessionForm, reschedule_date: e.target.value })}
                        required
                      />
                    </Field>
                    <Field label="Start Time *">
                      <Input
                        type="time"
                        value={sessionForm.reschedule_start_time}
                        onChange={(e) => setSessionForm({ ...sessionForm, reschedule_start_time: e.target.value })}
                        required
                      />
                    </Field>
                  </div>
                  <Field label="Reschedule Reason *">
                    <Input
                      value={sessionForm.reason}
                      onChange={(e) => setSessionForm({ ...sessionForm, reason: e.target.value })}
                      required
                      placeholder="E.g., Patient absent on original date, rescheduled..."
                    />
                  </Field>
                </>
              )}

              <div className="mt-2 flex justify-end gap-3">
                <Button variant="secondary" type="button" onClick={closeSessionModal}>Cancel</Button>
                <Button type="submit" variant={sessionMode === 'skip' ? 'danger' : 'primary'}>
                  {sessionMode === 'start' && 'Start Session'}
                  {sessionMode === 'complete' && 'Complete Session'}
                  {sessionMode === 'skip' && 'Mark Absent'}
                  {sessionMode === 'reschedule' && 'Confirm Reschedule'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Therapist Reassignment Modal */}
      {reassignMode && (
        <div role="dialog" aria-modal="true" aria-label={reassignMode === 'plan' ? 'Reassign Plan Therapist' : 'Reassign Session Therapist'} className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" onClick={() => setReassignMode(null)}>
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
              <h3 className="text-lg font-semibold text-slate-800">
                {reassignMode === 'plan' ? 'Reassign Plan Therapist' : 'Reassign Session Therapist'}
              </h3>
            </div>
            <form onSubmit={reassignMode === 'plan' ? handleReassignPlan : handleReassignSession} className="p-6">
              <div className="mb-4 text-sm text-slate-600">
                {reassignMode === 'plan'
                  ? "Select a new default therapist. This will update eligible future pending sessions that haven't been individually reassigned."
                  : 'Override the therapist for this specific session only.'}
              </div>
              {reassignMode === 'plan' && (
                <div className="mb-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <p><span className="font-semibold">Patient:</span> {plan.patient_name}</p>
                  <p><span className="font-semibold">Treatment:</span> {plan.procedure_name}</p>
                  <p><span className="font-semibold">Current therapist:</span> {plan.therapist_name || 'Unassigned'}</p>
                  {reassignPreview && (
                    <>
                      <p><span className="font-semibold">Eligible pending sessions:</span> {reassignPreview.eligible_pending_sessions}</p>
                      <p><span className="font-semibold">Candidate eligible:</span> {reassignPreview.candidate_eligible ? 'Yes' : reassignPreview.candidate_reason}</p>
                      <p><span className="font-semibold">Available sessions:</span> {reassignPreview.available_sessions}</p>
                    </>
                  )}
                </div>
              )}
              <Field label="Select New Therapist *">
                <Select value={reassignTherapistId} onChange={(e) => setReassignTherapistId(e.target.value)} required>
                  <option value="">Select a therapist</option>
                  {therapists.map((t) => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                </Select>
              </Field>
              <div className="mt-4">
                <Field label="Reason *">
                  <Input value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} required placeholder="Reason for reassignment" />
                </Field>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <Button variant="secondary" type="button" onClick={() => { setReassignMode(null); setReassignReason(''); setReassignPreview(null) }}>Cancel</Button>
                <Button type="submit">Reassign</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
