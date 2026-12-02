import { useEffect, useState } from 'react'
import { dietApi } from '@/lib/api'
import { Button, Input, Field } from '@/components/ui'
import { toast } from 'sonner'
import { X, Apple, ClipboardList, UtensilsCrossed } from 'lucide-react'
import type { DietTemplate, DietPlan } from '../types'
import { DietMenuBuilder } from './DietMenuBuilder'

interface Props {
  admissionId: string
  patientId: string
  plan?: DietPlan
  onClose: () => void
  onDone: () => void
}

export function PrescribeDietModal({ admissionId, patientId, plan, onClose, onDone }: Props) {
  const [form, setForm] = useState({
    diet_type: plan?.diet_type ?? '',
    pathya: plan?.pathya ?? '',
    apathya: plan?.apathya ?? '',
    special_instructions: plan?.special_instructions ?? '',
    start_date: plan?.start_date
      ? plan.start_date.slice(0, 10)
      : new Date().toISOString().split('T')[0],
    end_date: plan?.end_date
      ? plan.end_date.slice(0, 10)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  })
  const [templates, setTemplates] = useState<DietTemplate[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [workingPlan, setWorkingPlan] = useState<DietPlan | undefined>(plan)
  const [activeTab, setActiveTab] = useState<'details' | 'menu'>('details')
  const [created, setCreated] = useState(false)
  const isEdit = !!plan

  useEffect(() => {
    dietApi.listDietTemplates(true)
      .then(res => { if (res.data.success) setTemplates(res.data.data ?? []) })
      .catch(() => {})
  }, [])

  const applyTemplate = (id: string) => {
    setSelectedTemplate(id)
    const t = templates.find(x => x.id === id)
    if (!t) return
    setForm(f => ({
      ...f,
      diet_type: t.name,
      pathya: t.pathya ?? '',
      apathya: t.apathya ?? '',
      special_instructions: t.special_instructions ?? '',
    }))
  }

  const close = () => {
    // A newly created plan must refresh the parent list even if the nurse
    // closes the modal without configuring the menu.
    if (created) onDone()
    else onClose()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.diet_type.trim()) {
      toast.error('Diet Type is required')
      return
    }
    if (form.end_date < form.start_date) {
      toast.error('End Date cannot be before Start Date')
      return
    }
    setSubmitting(true)
    try {
      if (workingPlan) {
        await dietApi.updateDietPlan(workingPlan.id, {
          admission_id: admissionId,
          patient_id: patientId,
          ...form,
        })
        setWorkingPlan({ ...workingPlan, ...form } as DietPlan)
        toast.success('Diet plan updated successfully')
        if (created) setActiveTab('menu')
        else onDone()
      } else {
        const res = await dietApi.createDietPlan({
          admission_id: admissionId,
          patient_id: patientId,
          ...form,
        })
        if (res.data.success && res.data.data) {
          setWorkingPlan(res.data.data as DietPlan)
          setCreated(true)
          setActiveTab('menu')
          toast.success('Diet plan created. Now select the day-wise menu.')
        } else {
          onDone()
        }
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || (isEdit ? 'Failed to update diet plan' : 'Failed to prescribe diet plan')
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit IPD Diet Plan' : 'Prescribe IPD Diet Plan'} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className={`bg-card rounded-2xl border border-border w-full ${activeTab === 'menu' ? 'max-w-5xl' : 'max-w-md'} shadow-2xl overflow-hidden flex max-h-[92dvh] flex-col`}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-muted/30 via-muted/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-100 dark:border-teal-900/40">
              <Apple size={18} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground tracking-tight">
                {isEdit ? 'Edit IPD Diet Plan' : created ? 'Configure IPD Diet Menu' : 'Prescribe IPD Diet Plan'}
              </h3>
              <p className="text-xs text-muted-foreground">Ayurvedic Pathya-Apathya & daily meal regimen</p>
            </div>
          </div>
          <button onClick={close} aria-label="Close modal" className="h-10 w-10 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"><X size={18} /></button>
        </div>

        {/* Stepper / Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 sm:px-6 pt-3 pb-2 bg-muted/10">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'details'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <ClipboardList size={13} /> 1. Plan Details & Pathya
          </button>
          <span className="text-muted-foreground/40 text-xs">→</span>
          <button
            type="button"
            onClick={() => {
              if (workingPlan) setActiveTab('menu')
              else toast.info('Please save plan details first to configure group-wise meals')
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'menu'
                ? 'bg-teal-600 text-white shadow-sm'
                : workingPlan
                  ? 'text-teal-700 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 dark:text-teal-200'
                  : 'text-muted-foreground/60 cursor-not-allowed'
            }`}
          >
            <UtensilsCrossed size={13} /> 2. Day-Wise Group Meals (Menu Builder)
            {!workingPlan && <span className="text-[10px] opacity-75">(Step 2)</span>}
          </button>
        </div>

        {activeTab === 'details' ? (
          <form onSubmit={submit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {templates.length > 0 && !isEdit && (
              <Field label="Pre-fill from Template">
                <select
                  className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm"
                  value={selectedTemplate}
                  onChange={e => applyTemplate(e.target.value)}
                >
                  <option value="">Select a diet template...</option>
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Diet Type *">
              <Input
                value={form.diet_type}
                onChange={e => setForm(f => ({ ...f, diet_type: e.target.value }))}
                placeholder="e.g., Laghu Ahar, Peyadi, Dashamula Kanjy"
                required
              />
            </Field>
            <Field label="Pathya (Recommended Foods/Do's)">
              <Input
                value={form.pathya}
                onChange={e => setForm(f => ({ ...f, pathya: e.target.value }))}
                placeholder="e.g., Warm water, Mudga Yusha (mung soup)"
              />
            </Field>
            <Field label="Apathya (Restricted Foods/Dont's)">
              <Input
                value={form.apathya}
                onChange={e => setForm(f => ({ ...f, apathya: e.target.value }))}
                placeholder="e.g., Curd, oily food, cold water"
              />
            </Field>
            <Field label="Special Instructions">
              <Input
                value={form.special_instructions}
                onChange={e => setForm(f => ({ ...f, special_instructions: e.target.value }))}
                placeholder="e.g., Serve warm at 8 AM"
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Start Date">
                <Input
                  type="date"
                  value={form.start_date}
                  onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}
                />
              </Field>
              <Field label="End Date">
                <Input
                  type="date"
                  value={form.end_date}
                  onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                />
              </Field>
            </div>
            <div className="rounded-xl border border-teal-200/60 bg-teal-50/50 p-3 text-xs text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/20 dark:text-teal-300">
              <p className="font-semibold flex items-center gap-1.5 mb-0.5">
                <UtensilsCrossed size={14} className="text-teal-600" /> Group-Wise Meals Configuration
              </p>
              <p className="text-[11px] text-teal-700 dark:text-teal-400">
                After saving this regimen, you will configure day-wise meals (Breakfast, Lunch, Dinner) with food items grouped by Group A (Main Meal), Group B (Drinks), Group C (Snacks), and Group D (Supplements).
              </p>
            </div>

            <div className="pt-4 border-t border-border flex justify-end gap-2">
              <Button variant="ghost" type="button" onClick={close}>Cancel</Button>
              <Button variant="primary" type="submit" disabled={submitting}>
                {submitting
                  ? (isEdit ? 'Updating...' : 'Saving...')
                  : (isEdit ? 'Update Details' : 'Save & Configure Group Meals →')}
              </Button>
            </div>
          </form>
        ) : workingPlan ? (
          <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
            <DietMenuBuilder plan={workingPlan} canEdit onSaved={onDone} />
            <div className="mt-3 flex justify-end border-t border-border pt-3">
              <Button variant="ghost" onClick={close}>Close</Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
