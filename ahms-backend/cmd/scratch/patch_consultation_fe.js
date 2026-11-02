const fs = require('fs');
const filePath = 'c:/Ayurvedic_Hospital(AHMS)/ahms-backend-complete/ahms-frontend/src/pages/admin/Consultation.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// 1. Update interface Vitals
content = content.replace(
  `interface Vitals {
  height: string
  weight: string
  temperature: string
  pulse: string
  bp_systolic: string
  bp_diastolic: string
  respiratory_rate: string
  spo2: string
  blood_sugar: string
}`,
  `interface Vitals {
  height: string
  weight: string
  temperature: string
  pulse: string
  bp_systolic: string
  bp_diastolic: string
  respiratory_rate: string
  spo2: string
  blood_sugar: string
  blood_group?: string
}`
);

// 2. Update defaultVitals
content = content.replace(
  `const defaultVitals: Vitals = {
  height: '', weight: '', temperature: '', pulse: '',
  bp_systolic: '', bp_diastolic: '', respiratory_rate: '', spo2: '', blood_sugar: '',
}`,
  `const defaultVitals: Vitals = {
  height: '', weight: '', temperature: '', pulse: '',
  bp_systolic: '', bp_diastolic: '', respiratory_rate: '', spo2: '', blood_sugar: '', blood_group: '',
}`
);

// 3. Add blood group field in Vitals accordion
const oldVitalsRow = `            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Blood Sugar (mg/dL)">
                <Input type="number" value={form.vitals.blood_sugar} onChange={e => setVitals('blood_sugar', e.target.value)} placeholder="Optional" />
              </Field>
            </div>`;

const newVitalsRow = `            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Blood Sugar (mg/dL)">
                <Input type="number" value={form.vitals.blood_sugar} onChange={e => setVitals('blood_sugar', e.target.value)} placeholder="Optional" />
              </Field>
              <Field label="Blood Group" hint="Auto-updates Patient Master Profile">
                <select
                  value={form.vitals.blood_group || ''}
                  onChange={e => setVitals('blood_group', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  <option value="">Select Blood Group</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </Field>
            </div>`;

content = content.replace(oldVitalsRow, newVitalsRow);
content = content.replace(oldVitalsRow.replace(/\n/g, '\r\n'), newVitalsRow.replace(/\n/g, '\r\n'));

// 4. Update toast message
content = content.replace(
  `toast.success('Consultation saved successfully!')`,
  `toast.success('Consultation saved & Patient Profile vitals auto-updated!')`
);

// 5. Pre-fill vitals from patient profile if empty
const oldEncounterFetch = `api.get<{ data: Encounter }>(/encounters/\${id}).then(res => setEncounter(res.data.data)).catch(() => setEncounter(null)),`;

const newEncounterFetch = `api.get<{ data: Encounter }>(/encounters/\${id}).then(async res => {
        const enc = res.data.data
        setEncounter(enc)
        if (enc.patient_id) {
          try {
            const patRes = await api.get<{ data: any }>(/patients/\${enc.patient_id})
            const pat = patRes.data.data
            setForm(f => ({
              ...f,
              vitals: {
                ...f.vitals,
                height: f.vitals.height || (pat.height_cm ? String(pat.height_cm) : ''),
                weight: f.vitals.weight || (pat.weight_kg ? String(pat.weight_kg) : ''),
                pulse: f.vitals.pulse || pat.pulse || '',
                blood_sugar: f.vitals.blood_sugar || pat.sugar || '',
                blood_group: f.vitals.blood_group || pat.blood_group || '',
              },
            }))
          } catch {}
        }
      }).catch(() => setEncounter(null)),`;

content = content.replace(
  `api.get<{ data: Encounter }>(\`/encounters/\${id}\`).then(res => setEncounter(res.data.data)).catch(() => setEncounter(null)),`,
  `api.get<{ data: Encounter }>(\`/encounters/\${id}\`).then(async res => {
        const enc = res.data.data
        setEncounter(enc)
        if (enc?.patient_id) {
          try {
            const patRes = await api.get<{ data: any }>(\`/patients/\${enc.patient_id}\`)
            const pat = patRes.data.data
            if (pat) {
              setForm(f => ({
                ...f,
                vitals: {
                  ...f.vitals,
                  height: f.vitals.height || (pat.height_cm ? String(pat.height_cm) : ''),
                  weight: f.vitals.weight || (pat.weight_kg ? String(pat.weight_kg) : ''),
                  pulse: f.vitals.pulse || pat.pulse || '',
                  blood_sugar: f.vitals.blood_sugar || pat.sugar || '',
                  blood_group: f.vitals.blood_group || pat.blood_group || '',
                },
              }))
            }
          } catch {}
        }
      }).catch(() => setEncounter(null)),`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log('Consultation.tsx updated successfully');

