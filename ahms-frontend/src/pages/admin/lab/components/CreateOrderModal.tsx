import { useState, useEffect } from 'react'
import { labApi, api } from '@/lib/api'
import type { LabCategory, LabTest } from '@/lib/api'
import { Button, Input, Field } from '@/components/ui'
import { printLabRequisitionSlip } from '@/lib/patientPrint'
import { toast } from 'sonner'
import { X, Search, FlaskConical, Printer } from 'lucide-react'

interface AdvisedPrefill {
  encounter_id: string
  patient_id: string
  patient_name: string
  uhid: string
  doctor_name: string
  investigations: string[]
}

interface Props {
  onClose: () => void
  onCreated: () => void
  initialTest?: LabTest | null
  initialAdvised?: AdvisedPrefill | null
}

interface SelectedTest {
  id: string
  name: string
  code: string
  sample_type: string
  cost?: number
}

interface PatientSearchItem {
  id: string
  full_name: string
  uhid: string
  mobile?: string
  gender?: string
  age?: number
}

export function CreateOrderModal({ onClose, onCreated, initialTest, initialAdvised }: Props) {
  const [categories, setCategories] = useState<LabCategory[]>([])
  const [tests, setTests] = useState<LabTest[]>([])
  const [selectedTests, setSelectedTests] = useState<SelectedTest[]>([])
  const [testSearch, setTestSearch] = useState('')
  const [selectedCat, setSelectedCat] = useState('')
  const [form, setForm] = useState({
    patient_id: initialAdvised?.patient_id || '',
    encounter_id: initialAdvised?.encounter_id || '',
    admission_id: '',
    priority: 'ROUTINE',
    clinical_notes: initialAdvised
      ? `Advised by ${initialAdvised.doctor_name}: ${initialAdvised.investigations.join(', ')}`
      : '',
  })
  const [patientSearch, setPatientSearch] = useState('')
  const [patients, setPatients] = useState<PatientSearchItem[]>([])
  const [selectedPatient, setSelectedPatient] = useState<PatientSearchItem | null>(
    initialAdvised
      ? {
          id: initialAdvised.patient_id,
          full_name: initialAdvised.patient_name,
          uhid: initialAdvised.uhid,
        }
      : null,
  )
  const [submitting, setSubmitting] = useState(false)
  const [autoPrintSlip, setAutoPrintSlip] = useState(true)

  useEffect(() => {
    if (initialAdvised?.patient_id) {
      api.get<{ data: PatientSearchItem }>(`/patients/${initialAdvised.patient_id}`)
        .then((r) => {
          if (r.data?.data) {
            setSelectedPatient(r.data.data)
          }
        })
        .catch(() => { })
    }
  }, [initialAdvised?.patient_id])

  useEffect(() => {
    labApi.listCategories(true).then((r) => {
      if (r.data.success) setCategories(r.data.data)
    })
    labApi.listTests(undefined, true).then((r) => {
      if (r.data.success) {
        setTests(r.data.data)
        if (initialTest) {
          setSelectedTests([
            {
              id: initialTest.id,
              name: initialTest.name,
              code: initialTest.code,
              sample_type: initialTest.sample_type,
              cost: initialTest.cost,
            },
          ])
        } else if (initialAdvised?.investigations?.length) {
          const stopWords = new Set(['test', 'profile', 'routine', 'panel', 'scan', 'check'])
          const normalize = (s: string) => s.toLowerCase().replace(/\burin\b/g, 'urine').trim()
          const advisedPhrases = initialAdvised.investigations.map(normalize)
          const advisedTokens = advisedPhrases.flatMap((p) =>
            p.split(/[\s,/()-]+/).filter((w) => w.length >= 4 && !stopWords.has(w)),
          )
          const matched = (r.data.data || [])
            .filter((t) => {
              const nameL = t.name.toLowerCase()
              const codeL = (t.code || '').toLowerCase()
              return (
                advisedPhrases.some(
                  (adv) => nameL.includes(adv) || adv.includes(nameL) || (codeL && adv.includes(codeL)),
                ) || advisedTokens.some((tok) => nameL.includes(tok) || (codeL && codeL.includes(tok)))
              )
            })
            .map((t) => ({
              id: t.id,
              name: t.name,
              code: t.code,
              sample_type: t.sample_type,
              cost: t.cost,
            }))
          if (matched.length > 0) {
            setSelectedTests(matched)
          }
        }
      }
    })
  }, [initialTest, initialAdvised])

  // Search patients from /patients or /search
  const searchPatients = async (q: string) => {
    if (q.length < 2) {
      setPatients([])
      return
    }
    try {
      const res = await api.get<{ data: any[] }>('/patients', { params: { search: q } })
      const list = res.data.data || []
      setPatients(
        list.slice(0, 8).map((p) => ({
          id: p.id,
          full_name: p.full_name,
          uhid: p.uhid,
          mobile: p.mobile,
          gender: p.gender,
          age: p.age,
        }))
      )
    } catch {
      // Fallback to /search if needed
      try {
        const res = await api.get<{ data: { patients: any[] } }>(`/search?q=${encodeURIComponent(q)}`)
        setPatients(res.data.data?.patients || [])
      } catch {
        /* ignore */
      }
    }
  }

  const filteredTests = tests
    .filter(
      (t) =>
        (!selectedCat || t.category_id === selectedCat) &&
        (!testSearch ||
          t.name.toLowerCase().includes(testSearch.toLowerCase()) ||
          t.code.toLowerCase().includes(testSearch.toLowerCase())),
    )
    .sort((a, b) => {
      const aSel = selectedTests.some((s) => s.id === a.id) ? 0 : 1
      const bSel = selectedTests.some((s) => s.id === b.id) ? 0 : 1
      return aSel - bSel
    })

  const toggleTest = (test: LabTest) => {
    setSelectedTests((prev) =>
      prev.find((t) => t.id === test.id)
        ? prev.filter((t) => t.id !== test.id)
        : [
            ...prev,
            {
              id: test.id,
              name: test.name,
              code: test.code,
              sample_type: test.sample_type,
              cost: test.cost,
            },
          ]
    )
  }

  const totalAmount = selectedTests.reduce((sum, t) => sum + (t.cost || 0), 0)

  const submit = async () => {
    if (!form.patient_id) {
      toast.error('Please select a registered patient')
      return
    }
    if (selectedTests.length === 0) {
      toast.error('Please select at least one lab investigation test')
      return
    }

    setSubmitting(true)
    try {
      const res = await labApi.createOrder({
        ...form,
        items: selectedTests.map((t) => ({ test_id: t.id })),
      })

      const created = res.data.data
      toast.success(`Lab Test Order ${created?.order_no || ''} booked successfully!`)

      // Automatically generate and open patient's booking / requisition slip if toggled
      if (autoPrintSlip && created) {
        printLabRequisitionSlip({
          order_no: created.order_no,
          patient_name: created.patient_name || selectedPatient?.full_name || 'Patient',
          patient_uhid: created.patient_uhid || selectedPatient?.uhid || '—',
          patient_age: selectedPatient?.age,
          patient_gender: selectedPatient?.gender,
          patient_mobile: selectedPatient?.mobile,
          ordered_by: created.ordered_by || 'OPD Diagnostic Desk',
          priority: form.priority,
          clinical_notes: form.clinical_notes,
          created_at: created.created_at ? String(created.created_at) : new Date().toISOString(),
          items: selectedTests.map((t) => ({
            test_name: t.name,
            test_code: t.code,
            sample_type: t.sample_type,
            cost: t.cost,
          })),
          total_amount: totalAmount,
        })
      }

      onCreated()
    } catch {
      toast.error('Failed to create lab test order')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-[#0F172A] rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FlaskConical size={20} className="text-teal-600 dark:text-teal-400" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Book Patient Lab Investigation</h2>
              <p className="text-xs text-slate-500">Generate laboratory test requisition slip and queue order</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Patient Selection */}
          <div className="relative">
            <Field label="Search Patient (by Name, UHID, or Mobile) *">
              <Input
                placeholder="Type patient name, UHID (e.g. 2026000001...), or 10-digit mobile..."
                value={patientSearch}
                onChange={(e) => {
                  setPatientSearch(e.target.value)
                  searchPatients(e.target.value)
                }}
              />
            </Field>

            {patients.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#111C44] shadow-xl max-h-56 overflow-y-auto">
                {patients.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 last:border-0 flex items-center justify-between ${
                      form.patient_id === p.id ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 font-bold' : ''
                    }`}
                    onClick={() => {
                      setForm((f) => ({ ...f, patient_id: p.id }))
                      setSelectedPatient(p)
                      setPatientSearch(`${p.full_name} (${p.uhid})`)
                      setPatients([])
                    }}
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{p.full_name}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                        {p.uhid}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">{p.mobile || 'No Mobile'}</span>
                  </button>
                ))}
              </div>
            )}

            {selectedPatient && (
              <div className="mt-2 p-2.5 bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-900/50 rounded-xl flex items-center justify-between text-xs">
                <span className="text-teal-900 dark:text-teal-200 font-medium">
                  <strong>Selected Patient:</strong> {selectedPatient.full_name} ({selectedPatient.uhid})
                  {selectedPatient.gender ? ` · ${selectedPatient.gender}` : ''}
                  {selectedPatient.age ? ` · ${selectedPatient.age} yrs` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatient(null)
                    setForm((f) => ({ ...f, patient_id: '' }))
                    setPatientSearch('')
                  }}
                  className="text-teal-700 hover:text-teal-900 font-bold underline"
                >
                  Change
                </button>
              </div>
            )}
          </div>

          {/* Priority & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Priority Level">
              <select
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
              >
                <option value="ROUTINE">Routine (Standard)</option>
                <option value="URGENT">Urgent (Priority)</option>
                <option value="STAT">STAT (Immediate Emergency)</option>
              </select>
            </Field>

            <div className="sm:col-span-2">
              <Field label="Clinical Notes / Diagnosis Remarks">
                <Input
                  value={form.clinical_notes}
                  onChange={(e) => setForm((f) => ({ ...f, clinical_notes: e.target.value }))}
                  placeholder="e.g. Suspected Amavata, High fever, Pre-Panchakarma screening"
                />
              </Field>
            </div>
          </div>

          {/* Test selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Select Investigations & Diagnostic Tests *
              </label>
              <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                {selectedTests.length} test(s) chosen
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  className="pl-8 py-2 text-xs"
                  placeholder="Filter tests by name or code..."
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                />
              </div>
              <select
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none"
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Test Checkbox list */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTests.map((test) => {
                const isSelected = selectedTests.some((t) => t.id === test.id)
                return (
                  <label
                    key={test.id}
                    className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                      isSelected ? 'bg-teal-50/70 dark:bg-teal-950/40' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleTest(test)}
                      className="rounded accent-teal-600 h-4 w-4"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{test.name}</span>
                      <span className="ml-2 font-mono text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded">
                        {test.code}
                      </span>
                      <span className="ml-2 text-xs text-slate-400">· {test.sample_type || 'Blood'}</span>
                    </div>
                    <span className="font-bold text-sm text-slate-900 dark:text-white">₹{test.cost}</span>
                  </label>
                )
              })}
              {filteredTests.length === 0 && (
                <div className="px-4 py-8 text-center text-slate-400 text-xs">No matching tests found</div>
              )}
            </div>

            {/* Selected Pills */}
            {selectedTests.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedTests.map((t) => (
                  <span
                    key={t.id}
                    className="inline-flex items-center gap-1.5 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 rounded-lg px-2.5 py-1 text-xs font-semibold"
                  >
                    <span>{t.name}</span>
                    <span className="text-[10px] text-teal-600 font-mono">(₹{t.cost || 0})</span>
                    <button
                      type="button"
                      onClick={() => setSelectedTests((prev) => prev.filter((x) => x.id !== t.id))}
                      className="text-teal-600 hover:text-teal-800 ml-0.5"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Auto Print Checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="autoPrintSlip"
              checked={autoPrintSlip}
              onChange={(e) => setAutoPrintSlip(e.target.checked)}
              className="rounded accent-teal-600 h-4 w-4 cursor-pointer"
            />
            <label htmlFor="autoPrintSlip" className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer flex items-center gap-1.5">
              <Printer className="h-3.5 w-3.5 text-teal-600" />
              Automatically print Lab Test Requisition & Booking Slip for patient upon creation
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/40">
          <div>
            <span className="text-xs text-slate-500 font-semibold">{selectedTests.length} test(s)</span>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Total Amount: <span className="text-teal-700 dark:text-teal-400">₹{totalAmount}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit} disabled={submitting}>
              {submitting ? 'Generating Slip...' : 'Confirm & Print Slip'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
