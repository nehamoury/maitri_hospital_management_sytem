import { useMemo, type ReactNode } from 'react'
import { Textarea } from '../ui'

// Structured data contract for Ashtavidha / Dashavidha examinations. The
// backend stores this under consultation.ayurveda_fields.{ashtavidha,dashavidha}.
export type ExaminationField = {
  selectedValues: string[]
  otherValue?: string
  notes?: string
  legacyValue?: string
}

export type PramanaField = {
  height?: string
  weight?: string
  additional?: string
  notes?: string
  legacyValue?: string
}

export type AharaShaktiField = {
  abhyarana?: string
  jarana?: string
  notes?: string
  legacyValue?: string
}

export type VayaField = {
  age?: string
  classification?: string
  notes?: string
  legacyValue?: string
}

export type AshtavidhaData = Record<string, ExaminationField>
export type DashavidhaData = {
  prakriti: ExaminationField
  vikriti: ExaminationField
  sara: ExaminationField
  samhanana: ExaminationField
  pramana: PramanaField
  satmya: ExaminationField
  satva: ExaminationField
  ahara_shakti: AharaShaktiField
  vyayama_shakti: ExaminationField
  vaya: VayaField
}

export const ASHTAVIDHA_LABELS: Record<string, string> = {
  nadi: 'Nadi (Pulse)',
  mutra: 'Mutra (Urine)',
  mala: 'Mala (Stool)',
  jihva: 'Jihva (Tongue)',
  shabda: 'Shabda (Voice)',
  sparsha: 'Sparsha (Touch)',
  drik: 'Drik (Eyes)',
  aakruti: 'Aakriti (Appearance)',
}

export const DASHAVIDHA_LABELS: Record<string, string> = {
  prakriti: 'Prakriti (Constitution)',
  vikriti: 'Vikriti (Current State)',
  sara: 'Sara (Vitality)',
  samhanana: 'Samhanana (Build)',
  pramana: 'Pramana (Measurement)',
  satmya: 'Satmya (Adaptability)',
  satva: 'Satva (Mental Strength)',
  ahara_shakti: 'Ahara Shakti (Digestive Power)',
  vyayama_shakti: 'Vyayama Shakti (Exercise Capacity)',
  vaya: 'Vaya (Age)',
}

// Doctor-validated defaults. These are selectable observations, never
// automatic diagnostic conclusions. Nothing is preselected.
export const ASHTAVIDHA_OPTIONS: Record<string, string[]> = {
  nadi: ['Vata', 'Pitta', 'Kapha', 'Mixed', 'Other'],
  mutra: ['Normal', 'Frequency', 'Burning', 'Cloudy', 'Dark', 'Other'],
  mala: ['Normal', 'Hard', 'Loose', 'Irregular', 'Constipation', 'Mucus', 'Other'],
  jihva: ['Normal', 'Coated', 'Dry', 'Pale', 'Red', 'Other'],
  shabda: ['Normal', 'Hoarse', 'Weak', 'Clear', 'Other'],
  sparsha: ['Normal', 'Warm', 'Cold', 'Dry', 'Moist', 'Tenderness', 'Other'],
  drik: ['Normal', 'Pale', 'Redness', 'Yellowish', 'Other'],
  aakruti: ['Normal', 'Lean', 'Weak', 'Obese', 'Distressed', 'Other'],
}

const DOSHA = ['Vata', 'Pitta', 'Kapha']
const GRADES = ['Pravara', 'Madhyama', 'Avara']
export const DASHAVIDHA_OPTIONS: Record<string, string[]> = {
  prakriti: DOSHA,
  vikriti: DOSHA,
  sara: GRADES,
  samhanana: GRADES,
  satmya: GRADES,
  satva: GRADES,
  vyayama_shakti: GRADES,
}
export const VAYA_CLASSIFICATIONS = ['Bala', 'Madhya', 'Vriddha']

const emptyField = (): ExaminationField => ({ selectedValues: [] })

export const DEFAULT_ASHTAVIDHA: AshtavidhaData = Object.keys(ASHTAVIDHA_LABELS).reduce(
  (acc, key) => ({ ...acc, [key]: emptyField() }),
  {} as AshtavidhaData,
)

export const DEFAULT_DASHAVIDHA: DashavidhaData = {
  prakriti: emptyField(),
  vikriti: emptyField(),
  sara: emptyField(),
  samhanana: emptyField(),
  pramana: {},
  satmya: emptyField(),
  satva: emptyField(),
  ahara_shakti: {},
  vyayama_shakti: emptyField(),
  vaya: {},
}

// ---- deserialization (handles legacy string values safely) ----------------

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function normalizeField(raw: unknown): ExaminationField {
  if (typeof raw === 'string') {
    return raw.trim() ? { selectedValues: [], legacyValue: raw.trim() } : emptyField()
  }
  const obj = asObject(raw)
  const values = Array.isArray(obj.selectedValues)
    ? obj.selectedValues.filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    : []
  return {
    selectedValues: [...new Set(values.map((v) => v.trim()))],
    otherValue: asString(obj.otherValue),
    notes: asString(obj.notes),
    ...(asString(obj.legacyValue) ? { legacyValue: asString(obj.legacyValue) } : {}),
  }
}

export function normalizeAshtavidha(raw: unknown): AshtavidhaData {
  const obj = asObject(raw)
  const result = { ...DEFAULT_ASHTAVIDHA }
  for (const key of Object.keys(ASHTAVIDHA_LABELS)) {
    if (key in obj) result[key] = normalizeField(obj[key])
  }
  // Preserve unrecognized legacy keys instead of dropping them.
  for (const [key, value] of Object.entries(obj)) {
    if (!(key in result)) (result as Record<string, ExaminationField>)[key] = normalizeField(value)
  }
  return result
}

export function normalizeDashavidha(raw: unknown): DashavidhaData {
  const obj = asObject(raw)
  const result: DashavidhaData = {
    prakriti: normalizeField(obj.prakriti),
    vikriti: normalizeField(obj.vikriti),
    sara: normalizeField(obj.sara),
    samhanana: normalizeField(obj.samhanana),
    pramana: normalizePramana(obj.pramana),
    satmya: normalizeField(obj.satmya),
    satva: normalizeField(obj.satva),
    ahara_shakti: normalizeAhara(obj.ahara_shakti),
    vyayama_shakti: normalizeField(obj.vyayama_shakti),
    vaya: normalizeVaya(obj.vaya),
  }
  return result
}

function normalizePramana(raw: unknown): PramanaField {
  if (typeof raw === 'string') return raw.trim() ? { legacyValue: raw.trim() } : {}
  const obj = asObject(raw)
  return {
    height: asString(obj.height),
    weight: asString(obj.weight),
    additional: asString(obj.additional),
    notes: asString(obj.notes),
    ...(asString(obj.legacyValue) ? { legacyValue: asString(obj.legacyValue) } : {}),
  }
}

function normalizeAhara(raw: unknown): AharaShaktiField {
  if (typeof raw === 'string') return raw.trim() ? { legacyValue: raw.trim() } : {}
  const obj = asObject(raw)
  return {
    abhyarana: asString(obj.abhyarana),
    jarana: asString(obj.jarana),
    notes: asString(obj.notes),
    ...(asString(obj.legacyValue) ? { legacyValue: asString(obj.legacyValue) } : {}),
  }
}

function normalizeVaya(raw: unknown): VayaField {
  if (typeof raw === 'string') return raw.trim() ? { legacyValue: raw.trim() } : {}
  const obj = asObject(raw)
  return {
    age: asString(obj.age),
    classification: asString(obj.classification),
    notes: asString(obj.notes),
    ...(asString(obj.legacyValue) ? { legacyValue: asString(obj.legacyValue) } : {}),
  }
}

function fieldHasContent(field?: ExaminationField): boolean {
  if (!field) return false
  return Boolean(field.selectedValues?.length || field.otherValue || field.notes || field.legacyValue)
}

export function ashtavidhaCompletion(data: AshtavidhaData): number {
  return Object.values(data).filter(fieldHasContent).length
}

export function dashavidhaCompletion(data: DashavidhaData): number {
  const values = Object.values(data) as (ExaminationField | PramanaField | AharaShaktiField | VayaField)[]
  return values.filter((v) => Boolean(v && Object.values(v).some((x) => (Array.isArray(x) ? x.length > 0 : Boolean(x))))).length
}

// ---- reusable input components --------------------------------------------

const chipBase =
  'inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500/40'
const chipOn = 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-600'
const chipOff =
  'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'

function Chips({
  options,
  selected,
  onToggle,
  multiple,
}: {
  options: string[]
  selected: string[]
  onToggle: (value: string) => void
  multiple: boolean
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group">
      {options.map((option) => {
        const active = selected.includes(option)
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(option)}
            className={`${chipBase} ${active ? chipOn : chipOff}`}
          >
            {option}
          </button>
        )
      })}
      {!multiple && selected.length > 0 && !options.includes(selected[0]) && (
        <span className={`${chipBase} ${chipOff}`}>{selected[0]}</span>
      )}
    </div>
  )
}

export function ClinicalNotesField({
  value,
  onChange,
  placeholder = 'Additional observations...',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <Textarea
      value={value}
      maxLength={500}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="mt-auto pt-2 min-h-[58px] text-xs"
    />
  )
}

export function FieldShell({
  label,
  optional = true,
  children,
  legacyValue,
}: {
  label: string
  optional?: boolean
  children: ReactNode
  legacyValue?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-slate-200/70 bg-slate-50/40 p-3 dark:border-slate-800 dark:bg-slate-900/30">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</span>
        {optional && <span className="text-[10px] uppercase tracking-wide text-slate-400">Optional</span>}
      </div>
      {legacyValue && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Legacy value preserved: {legacyValue}
        </p>
      )}
      {children}
    </div>
  )
}

function ExaminationFieldEditor({
  label,
  field,
  options,
  multiple = true,
  onChange,
}: {
  label: string
  field: ExaminationField
  options: string[]
  multiple?: boolean
  onChange: (next: ExaminationField) => void
}) {
  const toggle = (option: string) => {
    const current = field.selectedValues || []
    if (option === 'Other') {
      // Keep the Other chip in sync with the custom input without silently
      // dropping a previously entered custom finding.
      const hasOther = current.includes('Other')
      onChange({
        ...field,
        selectedValues: hasOther ? current.filter((v) => v !== 'Other') : [...current, 'Other'],
        otherValue: hasOther ? '' : field.otherValue || '',
      })
      return
    }
    if (multiple) {
      onChange({
        ...field,
        selectedValues: current.includes(option) ? current.filter((v) => v !== option) : [...current, option],
      })
    } else {
      onChange({ ...field, selectedValues: current[0] === option ? [] : [option] })
    }
  }
  const selected = field.selectedValues || []
  return (
    <FieldShell label={label} legacyValue={field.legacyValue}>
      <Chips options={options} selected={selected} onToggle={toggle} multiple={multiple} />
      {selected.includes('Other') && (
        <input
          type="text"
          value={field.otherValue || ''}
          maxLength={500}
          onChange={(e) => onChange({ ...field, otherValue: e.target.value })}
          placeholder="Specify other finding..."
          className="mt-2 w-full rounded-xl border border-border bg-muted/30/50 px-3 py-2 text-xs outline-none focus:border-teal-500"
        />
      )}
      <ClinicalNotesField value={field.notes || ''} onChange={(notes) => onChange({ ...field, notes })} />
    </FieldShell>
  )
}

export function SectionCompletionIndicator({ done, total }: { done: number; total: number }) {
  return (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      {done}/{total} documented
    </span>
  )
}

export function AshtavidhaParikshaSection({
  value,
  onChange,
}: {
  value: AshtavidhaData
  onChange: (next: AshtavidhaData) => void
}) {
  const done = useMemo(() => ashtavidhaCompletion(value), [value])
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Select all observations that apply. Findings are observations only — no diagnosis is inferred.
        </p>
        <SectionCompletionIndicator done={done} total={Object.keys(ASHTAVIDHA_LABELS).length} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {Object.entries(ASHTAVIDHA_LABELS).map(([key, label]) => (
          <ExaminationFieldEditor
            key={key}
            label={label}
            field={value[key] || emptyField()}
            options={ASHTAVIDHA_OPTIONS[key] || []}
            onChange={(field) => onChange({ ...value, [key]: field })}
          />
        ))}
      </div>
    </div>
  )
}

export function DashavidhaParikshaSection({
  value,
  onChange,
  patientAge,
  patientHeight,
  patientWeight,
}: {
  value: DashavidhaData
  onChange: (next: DashavidhaData) => void
  patientAge?: number | string
  patientHeight?: string
  patientWeight?: string
}) {
  const done = useMemo(() => dashavidhaCompletion(value), [value])
  const setField = (key: keyof DashavidhaData, next: unknown) => onChange({ ...value, [key]: next } as DashavidhaData)

  const measurementHint = [patientHeight ? `Height ${patientHeight} cm` : '', patientWeight ? `Weight ${patientWeight} kg` : '']
    .filter(Boolean)
    .join(' · ')

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Doctor-entered constitutional assessment. Selection does not generate a diagnosis.
        </p>
        <SectionCompletionIndicator done={done} total={Object.keys(DASHAVIDHA_LABELS).length} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['prakriti', 'vikriti', 'sara', 'samhanana', 'satmya', 'satva', 'vyayama_shakti'] as const).map((key) => (
          <ExaminationFieldEditor
            key={key}
            label={DASHAVIDHA_LABELS[key]}
            field={value[key]}
            options={DASHAVIDHA_OPTIONS[key] || GRADES}
            multiple={key === 'prakriti' || key === 'vikriti'}
            onChange={(field) => setField(key, field)}
          />
        ))}

        {/* Vaya — paired with Vyayama Shakti so single-row pill cards align */}
        <FieldShell label={DASHAVIDHA_LABELS.vaya} legacyValue={value.vaya.legacyValue}>
          <div className="flex flex-wrap items-center gap-2">
            <Chips
              options={VAYA_CLASSIFICATIONS}
              multiple={false}
              selected={value.vaya.classification ? [value.vaya.classification] : []}
              onToggle={(option) => setField('vaya', { ...value.vaya, classification: option })}
            />
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Age: {patientAge !== undefined && patientAge !== '' ? `${patientAge} yrs` : 'not recorded'}
            </span>
          </div>
          <ClinicalNotesField value={value.vaya.notes || ''} onChange={(notes) => setField('vaya', { ...value.vaya, notes })} />
        </FieldShell>

        {/* Pramana — height/weight are reused from patient vitals, not duplicated */}
        <FieldShell label={DASHAVIDHA_LABELS.pramana} legacyValue={value.pramana.legacyValue}>
          {measurementHint && (
            <p className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] text-teal-800 dark:bg-teal-950/30 dark:text-teal-300">
              From patient record: {measurementHint}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-wide text-slate-400">Height (cm)</label>
              <input
                type="number"
                min="1"
                value={value.pramana.height || ''}
                placeholder={patientHeight || '—'}
                onChange={(e) => setField('pramana', { ...value.pramana, height: e.target.value })}
                className="w-full rounded-xl border border-border bg-muted/30/50 px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-wide text-slate-400">Weight (kg)</label>
              <input
                type="number"
                min="1"
                step="0.1"
                value={value.pramana.weight || ''}
                placeholder={patientWeight || '—'}
                onChange={(e) => setField('pramana', { ...value.pramana, weight: e.target.value })}
                className="w-full rounded-xl border border-border bg-muted/30/50 px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] uppercase tracking-wide text-slate-400">Other Measurement (Anguli / BMI)</label>
            <input
              type="text"
              value={value.pramana.additional || ''}
              maxLength={500}
              placeholder="e.g. BMI 23.5, Anguli pramana..."
              onChange={(e) => setField('pramana', { ...value.pramana, additional: e.target.value })}
              className="w-full rounded-xl border border-border bg-muted/30/50 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>
          <ClinicalNotesField value={value.pramana.notes || ''} onChange={(notes) => setField('pramana', { ...value.pramana, notes })} />
        </FieldShell>

        {/* Ahara Shakti — two independent structured assessments side by side */}
        <FieldShell label={DASHAVIDHA_LABELS.ahara_shakti} legacyValue={value.ahara_shakti.legacyValue}>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ['abhyarana', 'Abhyarana Shakti (Intake)'],
              ['jarana', 'Jarana Shakti (Digestion)'],
            ] as const).map(([key, label]) => (
              <div key={key}>
                <span className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</span>
                <Chips
                  options={GRADES}
                  multiple={false}
                  selected={value.ahara_shakti[key] ? [value.ahara_shakti[key] as string] : []}
                  onToggle={(option) => setField('ahara_shakti', { ...value.ahara_shakti, [key]: option })}
                />
              </div>
            ))}
          </div>
          <ClinicalNotesField
            value={value.ahara_shakti.notes || ''}
            onChange={(notes) => setField('ahara_shakti', { ...value.ahara_shakti, notes })}
          />
        </FieldShell>
      </div>
    </div>
  )
}
