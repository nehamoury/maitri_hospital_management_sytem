import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage, openPrescriptionPrint, openDocPrint } from '../../lib/api'
import { Can, useCan } from '../../lib/can'
import { Badge, Spinner, PageHeader, Button, Input, Field } from '../../components/ui'
import {
  Stethoscope,
  FileText,
  ChevronRight,
  ArrowLeftRight,
  Printer,
  Plus,
  Trash2,
  X,
  Pill,
  Clock,
  ClipboardList,
  Sparkles,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'

interface RxItem {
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

interface Prescription {
  id: string
  encounter_id: string
  doctor_name: string
  status: string
  notes: string
  items: RxItem[]
  created_at: string
}

interface Encounter {
  id: string
  patient_id: string
  uhid: string
  patient_name: string
  patient_age: number
  patient_gender: string
  department_name: string
  doctor_name: string
  encounter_type: string
  visit_type: string
  status?: string
}

const emptyItem = (): Omit<RxItem, 'dispensed_qty'> => ({
  medicine: '',
  formulation: '',
  dose: '',
  frequency: '',
  duration: '',
  quantity: 1,
  anupana: '',
  route: '',
  instructions: '',
})

export default function Prescriptions() {
  const { id } = useParams()
  const { can } = useCan()
  const canWrite = can('prescription.create')
  const [prescription, setPrescription] = useState<Prescription | null>(null)
  const navigate = useNavigate()
  const [encounter, setEncounter] = useState<Encounter | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState([emptyItem()])

  const completeConsultation = async () => {
    if (!id) return
    setCompleting(true)
    setError('')
    try {
      await api.patch(`/encounters/${id}/status`, { status: 'COMPLETED' })
      toast.success('Consultation completed! Appointment & Queue updated.')
      navigate('/admin/encounters')
    } catch (err) {
      setError(errorMessage(err, 'Failed to complete consultation'))
    } finally {
      setCompleting(false)
    }
  }

  const load = () => {
    Promise.all([
      api
        .get<{ data: Prescription }>(`/encounters/${id}/prescriptions`)
        .then((res) => {
          setPrescription(res.data.data)
          setError('')
        })
        .catch(() => {
          setPrescription(null)
        }),
      api
        .get<{ data: Encounter }>(`/encounters/${id}`)
        .then((res) => setEncounter(res.data.data))
        .catch(() => setEncounter(null)),
    ]).finally(() => setLoaded(true))
  }

  useEffect(load, [id])

  const setItem = (i: number, key: string, value: string | number) =>
    setItems((arr) => arr.map((it, idx) => (idx === i ? { ...it, [key]: value } : it)))

  const addItem = () => setItems((arr) => [...arr, emptyItem()])
  const removeItem = (i: number) => setItems((arr) => arr.filter((_, idx) => idx !== i))

  const cleanDoctorName = (name?: string) => {
    if (!name) return 'Attending Doctor'
    const trimmed = name.trim()
    return trimmed.toLowerCase().startsWith('dr') ? trimmed : `Dr. ${trimmed}`
  }

  const printPrescription = async () => {
    if (!prescription) {
      toast.error('No prescription to print yet.')
      return
    }
    try {
      await openPrescriptionPrint(prescription.id)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to print prescription'))
    }
  }

  const printCaseSheet = async () => {
    try {
      await openDocPrint(`/consultations/${id}/case-history`)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to open case sheet'))
    }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const clean = items
        .filter((it) => it.medicine.trim())
        .map((it) => ({ ...it, quantity: Number(it.quantity) || 1 }))
      if (clean.length === 0) {
        toast.error('Please add at least one medicine.')
        setLoading(false)
        return
      }
      await api.post(`/encounters/${id}/prescriptions`, { notes, items: clean })
      toast.success('Prescription created successfully!')
      setShowForm(false)
      setNotes('')
      setItems([emptyItem()])
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to create prescription'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-20 px-1 sm:px-3">
      {/* HTML Datalists for quick medical selection */}
      <datalist id="rx-formulations">
        <option value="Churna" />
        <option value="Vati / Gutika" />
        <option value="Kwatha" />
        <option value="Asava" />
        <option value="Arishta" />
        <option value="Taila" />
        <option value="Ghrita" />
        <option value="Bhasma" />
        <option value="Avaleha" />
        <option value="Guggulu" />
        <option value="Syrup" />
        <option value="Capsule" />
        <option value="Tablet" />
      </datalist>

      <datalist id="rx-frequencies">
        <option value="OD (Once daily)" />
        <option value="BD (Twice daily)" />
        <option value="TID (Thrice daily)" />
        <option value="QID (4 times daily)" />
        <option value="HS (At bedtime)" />
        <option value="SOS (As needed)" />
      </datalist>

      <datalist id="rx-anupana">
        <option value="Warm water" />
        <option value="Lukewarm water" />
        <option value="Milk" />
        <option value="Honey" />
        <option value="Ghee" />
        <option value="Takra (Buttermilk)" />
      </datalist>

      {/* Page Header */}
      <PageHeader
        title="Prescriptions (Rx)"
        subtitle={
          encounter ? (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-100">{encounter.patient_name}</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {encounter.uhid}
              </span>
              <span>•</span>
              <span className="font-medium text-indigo-700 dark:text-indigo-400">{encounter.department_name}</span>
              <span>•</span>
              <span className="text-slate-700 dark:text-slate-300">{cleanDoctorName(encounter.doctor_name)}</span>
            </div>
          ) : (
            `Encounter ${id?.slice(0, 8)}`
          )
        }
        action={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Can permission="consultation.view">
              <Link to={`/admin/encounters/${id}/consultation`}>
                <Button variant="secondary" className="!gap-1.5">
                  <Stethoscope className="w-4 h-4 text-teal-600" /> Consultation
                </Button>
              </Link>
            </Can>
            <Can permission="consultation.print">
              <Button variant="secondary" onClick={printCaseSheet} className="!gap-1.5">
                <ClipboardList className="w-4 h-4 text-slate-500" /> Case Sheet
              </Button>
            </Can>
            <Can permission="referral.create">
              <Link to={`/admin/referrals?tab=create&encounter_id=${id}&patient_id=${encounter?.patient_id || ''}`}>
                <Button variant="secondary" className="!gap-1.5">
                  <ArrowLeftRight className="w-4 h-4 text-amber-600" /> Refer
                </Button>
              </Link>
            </Can>
            <Can permission="prescription.create">
              <Button
                variant={showForm ? 'secondary' : 'primary'}
                onClick={() => setShowForm((v) => !v)}
                className={`!gap-1.5 shadow-xs ${!showForm ? 'bg-indigo-700 hover:bg-indigo-800 text-white' : ''}`}
              >
                {showForm ? (
                  <>
                    <X className="w-4 h-4" />
                    <span>Close Form</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Write Prescription</span>
                  </>
                )}
              </Button>
            </Can>
            <Can permission="prescription.print">
              <Button
                variant="secondary"
                disabled={!prescription}
                onClick={printPrescription}
                title={prescription ? 'Print Prescription (Rx)' : 'No prescription to print'}
                aria-label="Print Prescription"
                className="!px-3 !py-2.5 h-10 w-10 shrink-0"
              >
                <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              </Button>
            </Can>
            {!canWrite && (
              <span
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400"
                title="Prescriptions can only be written by authorized doctors"
              >
                Read-only
              </span>
            )}
          </div>
        }
      />

      {/* Clinical Workflow Stepper Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 print:hidden">
        <Can permission="consultation.view">
          <Link
            to={`/admin/encounters/${id}/consultation`}
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-teal-700 hover:bg-white/80 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm font-medium group"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:bg-teal-100 group-hover:text-teal-700 text-xs font-bold shrink-0 transition-colors">1</span>
            <Stethoscope className="w-4 h-4 text-teal-600 shrink-0" />
            <span className="truncate">1. Consultation & Vitals</span>
            <ChevronRight className="w-4 h-4 ml-auto text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </Link>
        </Can>

        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs sm:text-sm font-semibold shadow-2xs border border-indigo-500/20">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold shrink-0">2</span>
          <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="truncate">2. Prescriptions (Rx)</span>
          <span className="ml-auto text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-100/90 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 shrink-0">
            Current
          </span>
        </div>

        <Can permission="referral.create">
          <Link
            to={`/admin/referrals?tab=create&encounter_id=${id}&patient_id=${encounter?.patient_id || ''}`}
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-amber-600 hover:bg-white/80 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm font-medium group"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:bg-amber-100 group-hover:text-amber-700 text-xs font-bold shrink-0 transition-colors">3</span>
            <ArrowLeftRight className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">3. Department Referral</span>
            <ChevronRight className="w-4 h-4 ml-auto text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </Link>
        </Can>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800/50 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* New Prescription Form Card */}
      {showForm && (
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/50 bg-white dark:bg-slate-900 shadow-sm overflow-hidden animate-in fade-in-50 duration-200">
          <div className="flex items-center justify-between border-b border-indigo-100 dark:border-slate-800 px-5 py-4 bg-indigo-50/50 dark:bg-indigo-950/20">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Write New Prescription (Rx)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Add classical Ayurvedic or modern medicinal formulations</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={create} className="space-y-5 p-5 sm:p-6">
            {/* Medicine Items List (Card-based, No horizontal scrolling, Full text visibility) */}
            <div className="space-y-4">
              {items.map((it, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 sm:p-5 space-y-3.5 transition-all shadow-2xs"
                >
                  {/* Item Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold">
                        {i + 1}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                        Medicine #{i + 1}
                      </span>
                    </div>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(i)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  {/* Row 1: Medicine Name & Formulation */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Medicine Name <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        value={it.medicine}
                        onChange={(e) => setItem(i, 'medicine', e.target.value)}
                        placeholder="e.g. Triphala Churna, Ashwagandharishta, Chandraprabha Vati"
                        className="h-10 text-sm font-medium w-full"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Formulation
                      </label>
                      <Input
                        value={it.formulation}
                        onChange={(e) => setItem(i, 'formulation', e.target.value)}
                        placeholder="Churna / Vati / Kwatha"
                        list="rx-formulations"
                        className="h-10 text-sm w-full"
                      />
                    </div>
                  </div>

                  {/* Row 2: Dose, Frequency, Duration, Quantity */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Dose
                      </label>
                      <Input
                        value={it.dose}
                        onChange={(e) => setItem(i, 'dose', e.target.value)}
                        placeholder="e.g. 5g, 2 tabs, 10ml"
                        className="h-10 text-sm w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Frequency
                      </label>
                      <Input
                        value={it.frequency}
                        onChange={(e) => setItem(i, 'frequency', e.target.value)}
                        placeholder="BD (Twice daily)"
                        list="rx-frequencies"
                        className="h-10 text-sm w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Duration
                      </label>
                      <Input
                        value={it.duration}
                        onChange={(e) => setItem(i, 'duration', e.target.value)}
                        placeholder="e.g. 15 days, 1 month"
                        className="h-10 text-sm w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Total Quantity
                      </label>
                      <Input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => setItem(i, 'quantity', e.target.value)}
                        placeholder="1"
                        className="h-10 text-sm w-full"
                      />
                    </div>
                  </div>

                  {/* Row 3: Anupana & Administration Instructions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Anupana (Vehicle / With)
                      </label>
                      <Input
                        value={it.anupana}
                        onChange={(e) => setItem(i, 'anupana', e.target.value)}
                        placeholder="e.g. Warm water, Honey, Milk, Ghee"
                        list="rx-anupana"
                        className="h-10 text-sm w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Administration Instructions
                      </label>
                      <Input
                        value={it.instructions}
                        onChange={(e) => setItem(i, 'instructions', e.target.value)}
                        placeholder="e.g. After meals, Empty stomach, Before sleep"
                        className="h-10 text-sm w-full"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button type="button" variant="secondary" onClick={addItem} className="!gap-1.5">
                <Plus className="h-4 w-4 text-teal-600" /> Add Another Medicine
              </Button>
            </div>

            <Field label="Prescription Notes & General Regimen (Pathya / Instructions)">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Overall dietary advice, precautions, or special administration instructions..."
                rows={3}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 transition-all"
              />
            </Field>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="!gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs">
                <FileText className="h-4 w-4" /> {loading ? 'Creating...' : 'Create & Save Prescription'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Main Prescription Details / Existing State */}
      {!loaded ? (
        <Spinner label="Loading prescription details..." />
      ) : !prescription ? (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-12 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 mb-4">
            <Pill className="h-7 w-7" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
            No Prescription Recorded Yet
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {canWrite
              ? 'This clinical encounter does not have an active prescription yet. Click below to prescribe medicines and dosage.'
              : 'No prescription for this encounter yet. Only the consulting doctor can write prescriptions.'}
          </p>
          {canWrite && !showForm && (
            <div className="mt-5">
              <Button
                onClick={() => setShowForm(true)}
                className="!gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs"
              >
                <Plus className="h-4 w-4" /> Write First Prescription
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          {/* Card Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 sm:px-6 py-4 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold">
                <Pill className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                    Prescribed by {cleanDoctorName(prescription.doctor_name)}
                  </h3>
                  <Badge color={prescription.status === 'DISPENSED' ? 'green' : prescription.status === 'PARTIALLY_DISPENSED' ? 'amber' : prescription.status === 'VERIFIED' ? 'purple' : prescription.status === 'CANCELLED' ? 'red' : 'blue'}>
                    {prescription.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{new Date(prescription.created_at).toLocaleString()}</span>
                  <span>•</span>
                  <span>{prescription.items.length} Medicines</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={printPrescription}
                className="!gap-1.5"
                title="Print Prescription Slip"
              >
                <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <span>Print Rx</span>
              </Button>
            </div>
          </div>

          {/* Medicines Table */}
          <div className="overflow-x-auto p-5 sm:p-6">
            <table className="w-full min-w-[850px] text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="pb-3 pr-4">#</th>
                  <th className="pb-3 pr-4">Medicine & Formulation</th>
                  <th className="pb-3 pr-4">Dose</th>
                  <th className="pb-3 pr-4">Frequency</th>
                  <th className="pb-3 pr-4">Duration</th>
                  <th className="pb-3 pr-4">Anupana (Vehicle)</th>
                  <th className="pb-3 pr-4">Instructions</th>
                  <th className="pb-3 text-right">Dispensed / Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {prescription.items.map((it, i) => (
                  <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 pr-4 text-slate-400 font-mono text-xs">{i + 1}</td>
                    <td className="py-3 pr-4">
                      <span className="font-bold text-slate-800 dark:text-slate-100 block">{it.medicine}</span>
                      {it.formulation && (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">
                          {it.formulation}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-700 dark:text-slate-300">{it.dose || '—'}</td>
                    <td className="py-3 pr-4 text-slate-700 dark:text-slate-300 font-semibold">{it.frequency || '—'}</td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">{it.duration || '—'}</td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">{it.anupana || '—'}</td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-400 italic">{it.instructions || '—'}</td>
                    <td className="py-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {it.dispensed_qty ?? 0} / {it.quantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Notes Box */}
          {prescription.notes && (
            <div className="border-t border-slate-100 dark:border-slate-800 bg-amber-50/30 dark:bg-amber-950/10 p-5 sm:p-6">
              <span className="text-xs font-bold text-amber-900/80 dark:text-amber-300 uppercase tracking-wider block mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Prescription Advice & Dietary Regimen
              </span>
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {prescription.notes}
              </p>
            </div>
          )}
        </div>
      )}

      {encounter?.status !== 'COMPLETED' && (
        <Can permission="consultation.create">
          <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 sm:px-6 py-4 shadow-xs">
            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-100">Finish Encounter:</span>{' '}
              Mark this consultation as completed once prescriptions and advice are finalized.
            </div>
            <Button
              variant="primary"
              disabled={completing}
              onClick={completeConsultation}
              className="w-full sm:w-auto justify-center shrink-0 !gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{completing ? 'Completing...' : 'Complete Consultation'}</span>
            </Button>
          </div>
        </Can>
      )}
    </div>
  )
}
