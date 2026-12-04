import { hospitalInfo } from '../design-system/tokens'
import { api } from './api'
import { HOSPITAL_LOGO_LEFT, HOSPITAL_LOGO_RIGHT } from './hospitalLogos'

export interface PatientSlipData {
  id?: string
  uhid: string
  full_name: string
  gender?: string
  dob?: string
  age?: number | string
  mobile?: string
  alternate_mobile?: string
  email?: string
  blood_group?: string
  marital_status?: string
  occupation?: string
  address?: string
  city?: string
  district?: string
  state?: string
  pincode?: string
  emergency_contact_name?: string
  emergency_contact_relation?: string
  emergency_contact?: string
  emergency_contact_address?: string
  height_cm?: number | string
  weight_kg?: number | string
  bmi?: number | string
  blood_pressure?: string
  pulse?: string
  sugar?: string
  allergies?: string
  chronic_diseases?: string
  current_medication?: string
  registration_type?: string
  referred_by?: string
  branch?: string
  remarks?: string
  is_active?: boolean
  created_at?: string
  department_name?: string
  room_no?: string
  treatment_summary?: string
  doctor_assigned?: string
  encounter_type?: string
  visit_type?: string
  referred_ipd?: boolean
  token_number?: number
  diagnosis?: string
  clinical_status?: string
  encounter_id?: string
}

const escBlank = (s?: string | number | null) => {
  if (s === undefined || s === null) return ''
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const esc = (s?: string | number | null) => {
  if (s === undefined || s === null || s === '') return '—'
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Generates and opens an official printable Patient OPD Registration Slip
 */
/**
 * Generates and opens an official printable Patient OPD Registration Slip
 * Matching the official physical hospital OPD slip (Maitri College of Ayurvedic Medical & Research Institute)
 */
export async function printPatientSlip(patient: PatientSlipData) {
  let fullPatient = { ...patient }

  // If some crucial fields like address/vitals are missing and ID is present, fetch complete record
  if (patient.id && (!patient.address || !patient.blood_pressure || !patient.age)) {
    try {
      const res = await api.get<{ data: PatientSlipData }>(`/patients/${patient.id}`)
      if (res.data?.data) {
        fullPatient = { ...res.data.data, ...patient }
      }
    } catch {
      // fallback to existing data
    }
  }

  // Resolve latest/target encounter + consultation + prescription so completed OPD details print on the same O.P.D. SLIP
  let encounterId = patient.encounter_id
  if (!encounterId && fullPatient.id) {
    try {
      const encListRes = await api.get<{ data: any[] }>(`/encounters?patient_id=${fullPatient.id}`)
      const activeEncs = (encListRes.data?.data || []).filter((e) => e.status !== 'CANCELLED')
      if (activeEncs.length > 0) {
        encounterId = activeEncs[0].id
      }
    } catch {
      // non-blocking
    }
  }

  let consultation: any = null
  let prescription: any = null
  if (encounterId) {
    const [encRes, conRes, rxRes] = await Promise.allSettled([
      api.get<{ data: any }>(`/encounters/${encounterId}`),
      api.get<{ data: any }>(`/encounters/${encounterId}/consultation`),
      api.get<{ data: any }>(`/encounters/${encounterId}/prescriptions`),
    ])
    if (encRes.status === 'fulfilled' && encRes.value.data?.data) {
      const enc = encRes.value.data.data
      fullPatient.department_name = fullPatient.department_name || enc.department_name
      fullPatient.doctor_assigned = fullPatient.doctor_assigned || enc.doctor_name
      fullPatient.token_number = fullPatient.token_number || enc.token_number
    }
    if (conRes.status === 'fulfilled' && conRes.value.data?.data) {
      consultation = conRes.value.data.data
    }
    if (rxRes.status === 'fulfilled' && rxRes.value.data?.data) {
      prescription = rxRes.value.data.data
    }
  }

  if (fullPatient.department_name && !fullPatient.room_no) {
    let deptRoom: string | undefined
    try {
      const deptRes = await api.get<{ data: { name: string; room_no?: string }[] }>('/departments')
      const match = (deptRes.data?.data || []).find(
        (d) => d.name?.toUpperCase() === fullPatient.department_name?.toUpperCase(),
      )
      deptRoom = match?.room_no
    } catch {
      // ignore and fall back to default mapping
    }
    fullPatient.room_no = getOpdRoomByDept(fullPatient.department_name, deptRoom)
  }

  const w = window.open('', '_blank', 'width=860,height=980')
  if (!w) {
    alert('Please allow popups to print the patient slip.')
    return
  }

  const regDateFormatted = fullPatient.created_at
    ? new Date(fullPatient.created_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    : new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })

  const ageGender = [
    fullPatient.age !== undefined && fullPatient.age !== null ? `${fullPatient.age} Yrs` : '',
    fullPatient.gender || '',
  ]
    .filter(Boolean)
    .join(' / ')

  const fullAddress = [
    fullPatient.address,
    fullPatient.city,
    fullPatient.district,
    fullPatient.state,
    fullPatient.pincode,
  ]
    .filter(Boolean)
    .join(', ')

  const vitals = [
    { label: 'BP', value: fullPatient.blood_pressure },
    { label: 'Pulse', value: fullPatient.pulse ? `${fullPatient.pulse} bpm` : '' },
    { label: 'Height', value: fullPatient.height_cm ? `${fullPatient.height_cm} cm` : '' },
    { label: 'Weight', value: fullPatient.weight_kg ? `${fullPatient.weight_kg} kg` : '' },
    { label: 'Sugar', value: fullPatient.sugar ? `${fullPatient.sugar} mg/dL` : '' },
  ].filter((v) => Boolean(v.value))

  const html = `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>OPD Slip - ${esc(fullPatient.uhid)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 12mm 6mm 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #000000;
      font-family: Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    body {
      padding: 4px 10px;
    }
    .opd-page-wrapper {
      max-width: 790px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      min-height: calc(100vh - 12px);
      background: #FFFFFF;
    }

    /* Top Hospital Header */
    .opd-header {
      width: 100%;
    }
    .header-main-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .header-logo-left {
      width: 95px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .header-logo-right {
      width: 95px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .logo-circle-img {
      width: 78px;
      height: 72px;
      object-fit: contain;
      display: block;
    }
    .header-reg-num {
      font-size: 11px;
      font-weight: 800;
      color: #0E4F7D;
      margin-top: 3px;
      letter-spacing: 0.3px;
    }
    .header-center-info {
      flex: 1;
      text-align: center;
      padding: 0 4px;
    }
    .inst-name {
      font-size: 20.5px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      line-height: 1.2;
      margin: 0;
      font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
    }
    .inst-name-line1 {
      color: #0E4F7D;
      display: block;
    }
    .inst-name-line2 {
      color: #0B7336;
      display: block;
      margin-top: 2px;
    }
    .inst-society {
      font-size: 11.5px;
      font-weight: 800;
      color: #991B1B;
      letter-spacing: 0.8px;
      margin-top: 3px;
      text-transform: uppercase;
    }
    .inst-contact-box {
      border-top: 1.5px solid #0E4F7D;
      border-bottom: 1.5px solid #0E4F7D;
      background: #F8FAFC;
      margin-top: 5px;
      padding: 3px 0;
      font-size: 10px;
      font-weight: 700;
      color: #1E293B;
      line-height: 1.35;
    }
    .inst-address {
      color: #1E293B;
    }
    .inst-phone {
      font-size: 10px;
      font-weight: 700;
      color: #047857;
    }
    .header-hr-divider {
      border-bottom: 2px solid #0E4F7D;
      margin-top: 5px;
      margin-bottom: 8px;
    }

    /* Sub-header row: Regt. No. - O.P.D.SLIP - दिनांक */
    .meta-subrow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 14px;
    }
    .meta-regt-col {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-weight: 800;
    }
    .meta-label {
      font-size: 14px;
      font-weight: 800;
      color: #0E4F7D;
    }
    .meta-val-regt {
      font-size: 14.5px;
      font-weight: 900;
      font-family: 'Courier New', Courier, monospace;
      color: #000000;
      letter-spacing: 0.5px;
      padding: 0 4px;
    }
    .meta-center-pill {
      border: 2px solid #0E4F7D;
      background: #F0F9FF;
      color: #0E4F7D;
      border-radius: 12px;
      padding: 2px 20px;
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 1.5px;
      text-transform: uppercase;
    }
    .meta-date-col {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-weight: 800;
    }
    .meta-val-date {
      font-size: 13px;
      font-weight: 800;
      color: #000000;
      padding: 0 4px;
    }

    /* Patient details block */
    .patient-details-block {
      margin-bottom: 6px;
    }
    .patient-line {
      display: flex;
      align-items: baseline;
      font-size: 13px;
    }
    .p-label {
      font-weight: 800;
      color: #000000;
      margin-right: 6px;
      white-space: nowrap;
    }
    .p-fill {
      flex: 1;
      border-bottom: 1.5px dotted #000000;
      padding: 0 4px 1px;
      font-weight: 700;
      color: #000000;
      min-height: 18px;
    }
    .p-name {
      font-size: 13.5px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .age-lbl {
      margin-left: 14px;
      margin-right: 6px;
    }
    .p-age {
      flex: 0 0 170px;
      text-align: center;
    }
    .p-addr {
      font-size: 12.5px;
    }

    /* Large Consultation Box with vertical line (Blank, No R symbol) */
    .clinical-box {
      border: 1.5px solid #0E4F7D;
      flex: 1;
      min-height: 640px;
      display: flex;
      margin-top: 3px;
      position: relative;
    }
    .clinical-left-pane {
      width: 23%;
      border-right: 1.5px solid #0E4F7D;
      padding: 10px 8px;
      font-size: 11px;
      display: flex;
      flex-direction: column;
    }
    .left-vitals-box {
      border: 1px dashed #666666;
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 8px;
    }
    .left-vitals-title {
      font-weight: 800;
      font-size: 10px;
      text-transform: uppercase;
      margin-bottom: 4px;
      border-bottom: 1px solid #999;
      padding-bottom: 2px;
    }
    .left-vital-item {
      margin-bottom: 3px;
      font-size: 10.5px;
    }
    .clinical-right-pane {
      width: 77%;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .rx-notes {
      font-size: 12px;
      color: #222222;
      white-space: pre-wrap;
      margin-bottom: auto;
    }
    .doctor-signature-slot {
      display: flex;
      justify-content: flex-end;
      margin-top: auto;
      padding-top: 20px;
      margin-bottom: 4px;
    }
    .signature-line {
      text-align: center;
      width: 220px;
      border-top: 1px solid #333333;
      padding-top: 4px;
      font-size: 11px;
      font-weight: 700;
      color: #111111;
    }

    /* Footer Bottom Strip */
    .footer-time-strip {
      background: #0E4F7D;
      color: #FFFFFF;
      text-align: center;
      font-size: 13.5px;
      font-weight: 800;
      padding: 6px 0;
      letter-spacing: 0.5px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    @media print {
      body {
        padding: 0;
      }
      .opd-page-wrapper {
        max-width: 100%;
        min-height: 100vh;
      }
    }
  </style>
</head>
<body>
  <div class="opd-page-wrapper">
    <!-- Top Hospital Header -->
    <div class="opd-header">
      <div class="header-main-row">
        <!-- Left Logo & Reg. No. 3383 -->
        <div class="header-logo-left">
          <img src="${HOSPITAL_LOGO_LEFT}" alt="Logo" class="logo-circle-img" />
          <div class="header-reg-num">${esc(hospitalInfo.regNo || 'Reg. No. 3383')}</div>
        </div>

        <!-- Center Institution Details -->
        <div class="header-center-info">
          <h1 class="inst-name">
            <span class="inst-name-line1">MAITRI COLLEGE OF AYURVEDIC</span>
            <span class="inst-name-line2">MEDICAL &amp; RESEARCH INSTITUTE</span>
          </h1>
          <div class="inst-society">${esc(hospitalInfo.society || 'RUN BY : MAITRI EDUCATIONAL SOCIETY')}</div>
          <div class="inst-contact-box">
            <div class="inst-address">${esc(hospitalInfo.address)} &nbsp;•&nbsp; E-mail : <span style="color:#0284C7">${esc(hospitalInfo.email)}</span></div>
            <div class="inst-phone">Ph. : ${esc(hospitalInfo.phone)}</div>
          </div>
        </div>

        <!-- Right Medical Caduceus / College Emblem -->
        <div class="header-logo-right">
          <img src="${HOSPITAL_LOGO_RIGHT}" alt="Emblem" class="logo-circle-img" />
        </div>
      </div>

      <div class="header-hr-divider"></div>
    </div>

    <!-- Sub-header row: Regt. No. - O.P.D.SLIP - दिनांक -->
    <div class="meta-subrow">
      <div class="meta-regt-col">
        <span class="meta-label">Regt.No.</span>
        <span class="meta-val-regt">${esc(fullPatient.uhid)}</span>
      </div>
      <div class="meta-center-pill">
        O.P.D.SLIP
      </div>
      <div class="meta-date-col">
        <span class="meta-label">दिनांक</span>
        <span class="meta-val-date">${regDateFormatted}</span>
      </div>
    </div>

    <!-- Patient details block -->
    <div class="patient-details-block">
      <div class="patient-line">
        <span class="p-label name-lbl">नाम</span>
        <span class="p-fill p-name">${esc(fullPatient.full_name)}</span>
        <span class="p-label age-lbl">उम्र / लिंग</span>
        <span class="p-fill p-age">${esc(ageGender || '—')}</span>
      </div>
      <div class="patient-line" style="margin-top: 7px;">
        <span class="p-label addr-lbl">पता</span>
        <span class="p-fill p-addr">${esc(fullAddress || '—')}${fullPatient.mobile ? ` (Mob: ${esc(fullPatient.mobile)})` : ''}</span>
      </div>
      <div class="patient-line" style="margin-top: 7px;">
        <span class="p-label dept-lbl">विभाग</span>
        <span class="p-fill p-dept">${escBlank(fullPatient.department_name)}</span>
        <span class="p-label room-lbl" style="margin-left: 14px;">कमरा नं.</span>
        <span class="p-fill p-room" style="flex: 0 0 170px; text-align: center;">${escBlank(fullPatient.room_no)}</span>
      </div>
    </div>

    <!-- Large Consultation Box with vertical line -->
    <div class="clinical-box">
      <!-- Left Column (~23% width) -->
      <div class="clinical-left-pane">
        ${vitals.length > 0
      ? `
          <div class="left-vitals-box">
            <div class="left-vitals-title">Vitals / लक्षण</div>
            ${vitals
        .map(
          (v) => `
              <div class="left-vital-item"><strong>${esc(v.label)}:</strong> ${esc(v.value)}</div>
            `,
        )
        .join('')}
          </div>
        `
      : ''
    }
      </div>

      <!-- Right Column (~77% width) -->
      <div class="clinical-right-pane">
        ${(() => {
          const blocks: string[] = []
          if (consultation) {
            if (consultation.chief_complaints) {
              blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Chief Complaints:</strong> ${esc(consultation.chief_complaints)}</div>`)
            }
            if (Array.isArray(consultation.diagnoses) && consultation.diagnoses.length > 0) {
              const diagList = consultation.diagnoses.map((d: any) => d.diagnosis).filter(Boolean).join(', ')
              if (diagList) {
                blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Diagnosis:</strong> ${esc(diagList)}</div>`)
              }
            }
            if (consultation.examination) {
              blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Examination:</strong> ${esc(consultation.examination)}</div>`)
            }
            if (consultation.clinical_notes) {
              blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Clinical Notes:</strong> ${esc(consultation.clinical_notes)}</div>`)
            }
            if (consultation.treatment_plan) {
              blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Treatment Plan:</strong> ${esc(consultation.treatment_plan)}</div>`)
            }
          }
          if (prescription && Array.isArray(prescription.items) && prescription.items.length > 0) {
            const rxRows = prescription.items
              .map((it: any) => {
                const details = [it.formulation, it.dose, it.frequency, it.duration ? `${it.duration} days` : '', it.anupana ? `Anupana: ${it.anupana}` : '', it.instructions]
                  .filter(Boolean)
                  .join(' • ')
                return `<li style="margin-bottom:4px;"><strong>${esc(it.medicine)}</strong>${details ? ` <span style="color:#334155;">(${esc(details)})</span>` : ''}</li>`
              })
              .join('')
            blocks.push(`<div style="margin-top:6px;margin-bottom:8px;"><div style="font-weight:800;color:#0E4F7D;margin-bottom:4px;">℞ Prescription (Medicines):</div><ol style="margin:0;padding-left:18px;">${rxRows}</ol></div>`)
            if (prescription.notes) {
              blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Rx Advice / Regimen:</strong> ${esc(prescription.notes)}</div>`)
            }
          }
          if (consultation?.diet_pathya || consultation?.diet_apathya) {
            const diet = [
              consultation.diet_pathya ? `Pathya: ${consultation.diet_pathya}` : '',
              consultation.diet_apathya ? `Apathya: ${consultation.diet_apathya}` : '',
            ].filter(Boolean).join(' | ')
            blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Diet:</strong> ${esc(diet)}</div>`)
          }
          if (consultation?.follow_up_date) {
            blocks.push(`<div style="margin-bottom:8px;"><strong style="color:#0E4F7D;">Follow-up Date:</strong> ${esc(new Date(consultation.follow_up_date).toLocaleDateString('en-IN'))}</div>`)
          }
          if (blocks.length > 0) {
            return `<div class="rx-notes" style="font-size:11.5px;line-height:1.5;">${blocks.join('')}</div>`
          }
          return fullPatient.remarks ? `<div class="rx-notes">${esc(fullPatient.remarks)}</div>` : ''
        })()}

        <div class="doctor-signature-slot">
          <div class="signature-line">
            हस्ताक्षर चिकित्सक (Consulting Vaidya / Doctor)${fullPatient.doctor_assigned ? `<div style="font-size:9.5px;color:#0E4F7D;margin-top:2px;">${esc(fullPatient.doctor_assigned)}</div>` : ''}
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Timings Banner -->
    <div class="footer-time-strip">
      ${hospitalInfo.opdHoursHindi || 'परामर्श समय: प्रातः 9 बजे से दोपहर 1 बजे तक'}
    </div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}

/**
 * Generates and prints a summary directory/list of all patients
 */
export function printPatientsList(patients: PatientSlipData[], filterQuery?: string) {
  if (!patients || patients.length === 0) {
    alert('No patients to print.')
    return
  }

  const w = window.open('', '_blank', 'width=1000,height=800')
  if (!w) {
    alert('Please allow popups to print the patient list.')
    return
  }

  const generatedDate = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const rowsHtml = patients
    .map((p, idx) => {
      const addr = [p.city, p.state].filter(Boolean).join(', ') || p.address || '—'
      const reg = p.created_at ? new Date(p.created_at).toLocaleDateString('en-IN') : '—'
      const genderLabel = p.gender ? p.gender.charAt(0).toUpperCase() + p.gender.slice(1).toLowerCase() : '—'
      const ageLabel = p.age ? `${p.age} yrs` : '—'
      const treatment = p.diagnosis || p.treatment_summary || p.chronic_diseases || 'General OPD'
      const doctor = p.doctor_assigned || p.referred_by || '—'
      const encType = (p.encounter_type || 'OPD').toUpperCase()
      const isRepeat = (p.visit_type || '').toUpperCase() === 'REPEAT' || (p.visit_type || '').toUpperCase() === 'FOLLOW_UP'
      const visitTag = `${p.referred_ipd ? 'Refer IPD' : encType} · ${isRepeat ? 'Repeat' : 'New'}`

      return `<tr>
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="text-align: center; color: #475569; font-size: 10px;">${reg}</td>
        <td style="font-weight: 700; color: #0F766E;">${esc(p.uhid)}${p.token_number ? ` <span style="color:#64748B;font-weight:500;">(#${p.token_number})</span>` : ''}</td>
        <td style="font-weight: 700; color: #0F172A;">${esc(p.full_name)}</td>
        <td style="text-align: center; font-weight: 600;">${esc(ageLabel)}</td>
        <td style="text-align: center;">${esc(genderLabel)}</td>
        <td>${esc(p.mobile)}</td>
        <td>${esc(addr)}</td>
        <td>${esc(treatment)}</td>
        <td>${esc(doctor)}</td>
        <td style="text-align: center; font-weight: 600; color: #0F766E;">${esc(visitTag)}</td>
      </tr>`
    })
    .join('')

  const isRepeatPatient = (p: PatientSlipData) => {
    const vt = (p.visit_type || '').toUpperCase()
    return vt === 'REPEAT' || vt === 'FOLLOW_UP'
  }
  const newPatients = patients.filter((p) => !isRepeatPatient(p))
  const repeatPatients = patients.filter((p) => isRepeatPatient(p))
  const newMale = newPatients.filter((p) => (p.gender || '').toLowerCase() === 'male').length
  const newFemale = newPatients.filter((p) => (p.gender || '').toLowerCase() === 'female').length
  const repeatMale = repeatPatients.filter((p) => (p.gender || '').toLowerCase() === 'male').length
  const repeatFemale = repeatPatients.filter((p) => (p.gender || '').toLowerCase() === 'female').length
  const ipdCount = patients.filter((p) => p.referred_ipd || (p.encounter_type || '').toUpperCase() === 'IPD').length
  const opdCount = patients.length - ipdCount

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Patients Directory - ${esc(hospitalInfo.name)}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #0F172A;
      margin: 0;
      padding: 16px;
      background: #FFFFFF;
      font-size: 11px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0F766E;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .head h1 {
      margin: 0;
      font-size: 20px;
      color: #0F766E;
      font-weight: 800;
    }
    .head h2 {
      margin: 2px 0 0;
      font-size: 13px;
      color: #334155;
      font-weight: 600;
    }
    .meta {
      text-align: right;
      font-size: 10px;
      color: #64748B;
    }
    .summary-badge {
      display: inline-block;
      background: #F0FDFA;
      border: 1px solid #CCFBF1;
      color: #0F766E;
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 700;
      margin-top: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      font-size: 11px;
    }
    th {
      background: #F1F5F9;
      color: #334155;
      padding: 7px 8px;
      text-align: left;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 2px solid #CBD5E1;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #E2E8F0;
    }
    tr:nth-child(even) td {
      background: #F8FAFC;
    }
    .foot {
      margin-top: 16px;
      border-top: 1px solid #E2E8F0;
      padding-top: 8px;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748B;
    }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <h1>${esc(hospitalInfo.name)}</h1>
      <h2>Registered Patients Directory / रोगी सूची</h2>
      <p style="margin: 2px 0 0; font-size: 10px; color: #64748B;">${esc(hospitalInfo.address)} • Phone: ${esc(hospitalInfo.phone)}</p>
    </div>
    <div class="meta">
      <div><strong>Printed On:</strong> ${generatedDate}</div>
      ${filterQuery ? `<div><strong>Search Filter:</strong> "${esc(filterQuery)}"</div>` : ''}
      <div class="summary-badge">Total Records: ${patients.length}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 3%; text-align: center;">#</th>
        <th style="width: 7%; text-align: center;">Date</th>
        <th style="width: 9%;">OPD / UHID</th>
        <th style="width: 13%;">Patient Name</th>
        <th style="width: 6%; text-align: center;">Age</th>
        <th style="width: 7%; text-align: center;">Gender</th>
        <th style="width: 10%;">Mobile</th>
        <th style="width: 13%;">Address</th>
        <th style="width: 13%;">Diagnosis / Treatment</th>
        <th style="width: 10%;">Doctor Assigned</th>
        <th style="width: 9%; text-align: center;">Visit Type</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr style="background: #F0FDFA; border-top: 2px solid #0F766E;">
        <td colspan="3" rowspan="2" style="font-weight: 800; color: #0F766E; padding: 8px; vertical-align: middle; font-size: 12px;">
          Total: ${patients.length}
        </td>
        <td colspan="3" style="font-weight: 700; color: #0F172A; padding: 6px 8px;">
          New Patients: ${newPatients.length}
        </td>
        <td colspan="3" style="font-size: 10px; color: #334155; padding: 6px 8px;">
          Male: <strong>${newMale}</strong> &nbsp;&nbsp; Female: <strong>${newFemale}</strong>
        </td>
        <td colspan="2" style="font-weight: 700; color: #0F766E; text-align: right; padding: 6px 8px;">
          OPD Visits: ${opdCount}
        </td>
      </tr>
      <tr style="background: #F8FAFC; border-bottom: 2px solid #0F766E;">
        <td colspan="3" style="font-weight: 700; color: #0F172A; padding: 6px 8px;">
          Repeat Patients: ${repeatPatients.length}
        </td>
        <td colspan="3" style="font-size: 10px; color: #334155; padding: 6px 8px;">
          Male: <strong>${repeatMale}</strong> &nbsp;&nbsp; Female: <strong>${repeatFemale}</strong>
        </td>
        <td colspan="2" style="font-weight: 700; color: #B45309; text-align: right; padding: 6px 8px;">
          Refer IPD / IPD: ${ipdCount}
        </td>
      </tr>
    </tfoot>
  </table>

  <div class="foot">
    <div>Generated by Ayurvedic Hospital Management System (AHMS)</div>
    <div>Official Hospital Record</div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}

export interface AppointmentSlipData {
  id: string
  token_number: number
  appointment_date: string
  time_slot?: string
  status: string
  patient_name: string
  patient_uhid: string
  patient_mobile?: string
  patient_gender?: string
  patient_age?: number | string
  doctor_name: string
  department_name?: string
  specialization?: string
  consultation_fee?: number
  reason?: string
  room_no?: string
}

/**
 * Maps an Ayurvedic Hospital OPD department to its specific consultation Room Number
 */
export function getOpdRoomByDept(dept?: string, customRoom?: string): string {
  if (customRoom && customRoom.trim()) {
    const trimmed = customRoom.trim()
    return trimmed.toLowerCase().startsWith('room') ? trimmed : `Room No. ${trimmed}`
  }
  const d = (dept || '').toUpperCase()
  if (d.includes('KAYACHIKITSA')) return 'Room No. 01 (Kayachikitsa OPD - Ground Floor)'
  if (d.includes('PANCHAKARMA')) return 'Room No. 02 (Panchakarma Wing - Ground Floor)'
  if (d.includes('SHALYA')) return 'Room No. 03 (Shalya & Ksharasutra - Ground Floor)'
  if (d.includes('ENT') || d.includes('SALALKYENT')) return 'Room No. 04B (Shalakya ENT OPD - Ground Floor)'
  if (d.includes('SHALAKYA') || d.includes('EYE')) return 'Room No. 04A (Shalakya Eye OPD - Ground Floor)'
  if (d.includes('PRASUTI') || d.includes('STRI')) return 'Room No. 05 (Prasuti & Stri Roga - Ground Floor)'
  if (d.includes('KAUMAR') || d.includes('BAL')) return 'Room No. 06 (Kaumarbhritya / Bal Roga - Ground Floor)'
  if (d.includes('SWASTHAVRITTA') || d.includes('YOGA')) return 'Room No. 07 (Swasthavritta & Yoga Wing - Ground Floor)'
  if (d.includes('AGAD')) return 'Room No. 08 (Agad Tantra OPD - Ground Floor)'
  if (d.includes('RASA') || d.includes('BHAISHAJYA')) return 'Dispensary Counter 01 (Pharmacy Block)'
  if (d.includes('CASUALTY') || d.includes('EMERGENCY')) return 'Emergency / Casualty Room 00 (Main Gate)'
  return 'Room No. 01 (OPD Ground Floor)'
}
export const getOpdChamberByDept = getOpdRoomByDept

/**
 * Generates and prints a prestigious, authentic Ayurvedic Hospital OPD Consultation & Queue Token Slip
 */
export function printAppointmentSlip(appt: AppointmentSlipData) {
  const w = window.open('', '_blank', 'width=800,height=920')
  if (!w) {
    alert('Popup blocked. Please allow popups for this site to print appointment slips.')
    return
  }

  const generatedDate = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

  const apptDateFormatted = new Date(appt.appointment_date).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  const formattedToken = String(appt.token_number).padStart(2, '0')
  const cleanDoc = appt.doctor_name.startsWith('Dr.') ? appt.doctor_name : `Dr. ${appt.doctor_name}`
  const deptUpper = (appt.department_name || 'AYURVEDA GENERAL OPD').toUpperCase()
  const opdChamber = getOpdChamberByDept(deptUpper, appt.room_no)
  const displayUHID = appt.patient_uhid.startsWith('#') ? appt.patient_uhid : `#${appt.patient_uhid}`
  const shortApptId = appt.id ? appt.id.slice(0, 8).toUpperCase() : 'OPD2026'

  const html = `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>OPD Token Slip - ${esc(appt.patient_uhid)} - Token #${appt.token_number}</title>
  <style>
    @page {
      size: A5 portrait;
      margin: 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      margin: 0;
      padding: 6px;
      color: #0F172A;
      font-size: 11px;
      line-height: 1.35;
      background: #F1F5F9;
    }
    @media print {
      body {
        background: #FFFFFF;
        padding: 0;
      }
      .card {
        box-shadow: none !important;
      }
    }
    .card {
      max-width: 680px;
      margin: 0 auto;
      border: 2px solid #0F766E;
      border-radius: 14px;
      padding: 14px 16px;
      background: #FFFFFF;
      box-shadow: 0 10px 25px -5px rgba(15, 118, 110, 0.15);
      position: relative;
    }
    .double-border-inner {
      border: 1px solid rgba(13, 148, 136, 0.35);
      border-radius: 10px;
      padding: 12px;
      background: #FFFFFF;
    }

    /* ─── Top Hospital Header ─── */
    .hospital-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 10px;
      border-bottom: 2px solid #0F766E;
    }
    .header-logo {
      width: 70px;
      text-align: center;
      flex-shrink: 0;
    }
    .header-logo img {
      width: 60px;
      height: 60px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .logo-caption {
      font-size: 8px;
      font-weight: 800;
      color: #0E4F7D;
      margin-top: 2px;
      letter-spacing: 0.5px;
    }
    .header-center {
      flex: 1;
      text-align: center;
      padding: 0 4px;
    }
    .inst-hindi {
      font-size: 13px;
      font-weight: 900;
      color: #991B1B;
      letter-spacing: 0.4px;
      margin-bottom: 1px;
    }
    .inst-name-eng {
      font-size: 15px;
      font-weight: 900;
      color: #0E4F7D;
      letter-spacing: -0.2px;
      line-height: 1.2;
      text-transform: uppercase;
      margin: 0;
    }
    .inst-address {
      font-size: 9px;
      color: #475569;
      font-weight: 600;
      margin-top: 2px;
    }
    .inst-badges {
      font-size: 8.5px;
      color: #0B7336;
      font-weight: 700;
      margin-top: 1px;
      letter-spacing: 0.3px;
    }

    /* ─── Title Ribbon ─── */
    .title-ribbon {
      margin-top: 8px;
      background: linear-gradient(90deg, #0F766E 0%, #115E59 100%);
      color: #FFFFFF;
      padding: 5px 12px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.5px;
    }
    .title-ribbon-left {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .title-ribbon-tag {
      background: #FEF08A;
      color: #854D0E;
      font-size: 8.5px;
      font-weight: 900;
      padding: 2px 7px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    /* ─── Hero Token & Booking Banner ─── */
    .hero-banner {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 12px;
      align-items: center;
      margin-top: 10px;
      padding: 10px 14px;
      background: #F0FDFA;
      border: 1.5px solid #5EEAD4;
      border-radius: 10px;
    }
    .hero-details {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .hero-meta-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 9px;
      font-weight: 700;
      color: #0F766E;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .hero-date-row {
      font-size: 13px;
      font-weight: 800;
      color: #0F172A;
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .hero-slot-pill {
      background: #0F766E;
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 800;
      padding: 2px 8px;
      border-radius: 5px;
    }
    .hero-id-chip {
      font-family: monospace;
      font-size: 10px;
      font-weight: 700;
      color: #64748B;
    }
    .token-display-box {
      background: #FFFFFF;
      border: 2.5px solid #0D9488;
      border-radius: 10px;
      padding: 6px 16px;
      text-align: center;
      box-shadow: 0 4px 10px rgba(13, 148, 136, 0.15);
      min-width: 120px;
    }
    .token-label-text {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      color: #0F766E;
      letter-spacing: 1px;
    }
    .token-number-hero {
      font-size: 32px;
      font-weight: 900;
      color: #0F766E;
      line-height: 1;
      font-family: 'Segoe UI', Tahoma, monospace, sans-serif;
      margin: 2px 0;
    }
    .token-sub-text {
      font-size: 8px;
      font-weight: 700;
      color: #0B7336;
      background: #DCFCE7;
      padding: 1px 6px;
      border-radius: 3px;
      display: inline-block;
    }

    /* ─── Two-Column Clinical Grid ─── */
    .clinical-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 10px;
    }
    .info-card {
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 9px 11px;
    }
    .info-card-header {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #0F766E;
      border-bottom: 1.5px solid #E2E8F0;
      padding-bottom: 4px;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .info-card-header span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .data-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 2.5px 0;
      border-bottom: 1px dashed #F1F5F9;
      font-size: 10.5px;
    }
    .data-row:last-child {
      border-bottom: none;
    }
    .data-key {
      color: #64748B;
      font-weight: 600;
      font-size: 10px;
    }
    .data-val {
      color: #0F172A;
      font-weight: 700;
      text-align: right;
      max-width: 65%;
      word-break: break-word;
    }
    .data-val-highlight {
      color: #0F766E;
      font-weight: 800;
      font-size: 11.5px;
    }
    .data-val-uhid {
      font-family: monospace;
      background: #E0F2FE;
      color: #0369A1;
      padding: 1px 6px;
      border-radius: 4px;
      font-weight: 800;
      font-size: 11px;
    }
    .data-val-dept {
      color: #0B7336;
      font-weight: 800;
      font-size: 10.5px;
      text-transform: uppercase;
    }

    /* ─── Schedule & Symptoms Bar ─── */
    .schedule-bar {
      margin-top: 10px;
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-radius: 8px;
      padding: 8px 11px;
    }
    .complaint-box {
      margin-top: 4px;
      padding: 6px 9px;
      background: #FFFFFF;
      border-radius: 6px;
      border-left: 3px solid #0D9488;
      font-size: 10px;
      color: #334155;
      font-weight: 600;
    }

    /* ─── Instructions & Security Bar ─── */
    .security-bar {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 12px;
      align-items: center;
      margin-top: 10px;
      padding: 8px 12px;
      background: #FFFBEB;
      border: 1px solid #FCD34D;
      border-radius: 8px;
    }
    .instructions-list {
      font-size: 9px;
      color: #78350F;
      line-height: 1.4;
    }
    .instructions-list strong {
      color: #92400E;
      font-size: 9.5px;
      display: block;
      margin-bottom: 2px;
    }
    .barcode-block {
      text-align: center;
      padding-left: 8px;
      border-left: 1px dashed #FDE68A;
      flex-shrink: 0;
    }
    .barcode-svg {
      display: block;
      margin: 0 auto;
    }
    .barcode-code {
      font-family: monospace;
      font-size: 8px;
      color: #64748B;
      font-weight: 700;
      letter-spacing: 1px;
      margin-top: 1px;
    }

    /* ─── Footer Signatures ─── */
    .slip-footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 12px;
      padding-top: 8px;
      border-top: 1.5px dashed #94A3B8;
      font-size: 8.5px;
      color: #64748B;
    }
    .footer-left {
      line-height: 1.35;
    }
    .footer-center {
      text-align: center;
    }
    .stamp-box {
      border: 1.5px dashed #0D9488;
      border-radius: 50%;
      width: 60px;
      height: 60px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      color: #0F766E;
      font-size: 6.5px;
      font-weight: 800;
      line-height: 1.1;
      transform: rotate(-8deg);
      opacity: 0.85;
      margin: 0 auto;
    }
    .signature-box {
      text-align: center;
      width: 140px;
      border-top: 1.5px solid #334155;
      padding-top: 3px;
      font-size: 9px;
      font-weight: 800;
      color: #1E293B;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="double-border-inner">
      <!-- 1. Hospital Header with Dual Official Logos -->
      <div class="hospital-header">
        <div class="header-logo">
          <img src="${HOSPITAL_LOGO_LEFT}" alt="Maitri College Logo" />
          <div class="logo-caption">ESTD. 2004</div>
        </div>
        <div class="header-center">
          <div class="inst-hindi">मैत्री आयुर्वेदिक मेडिकल कॉलेज एवं चिकित्सालय</div>
          <h1 class="inst-name-eng">Maitri Ayurvedic Medical College & Hospital</h1>
          <div class="inst-address">G.E. Road, Anjora, Durg, Chhattisgarh - 491001 • Phone: 0788-2991355, 2998135</div>
          <div class="inst-badges">Approved by NCISM, Ministry of AYUSH, Govt. of India • Affiliated to Ayush Univ. Raipur</div>
        </div>
        <div class="header-logo">
          <img src="${HOSPITAL_LOGO_RIGHT}" alt="Ayurveda Seal" />
          <div class="logo-caption">NABH / AYUSH</div>
        </div>
      </div>

      <!-- 2. Pass Title Ribbon -->
      <div class="title-ribbon">
        <div class="title-ribbon-left">
          <span>⚕️</span>
          <span>ओपीडी परामर्श एवं कतार टोकन पर्ची</span>
          <span style="opacity: 0.7;">|</span>
          <span>OPD CONSULTATION & QUEUE TOKEN PASS</span>
        </div>
        <div class="title-ribbon-tag">OFFICIAL OPD ENTRY</div>
      </div>

      <!-- 3. Hero Token & Queue Status Box -->
      <div class="hero-banner">
        <div class="hero-details">
          <div class="hero-meta-badge">
            <span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #10B981;"></span>
            <span>OPD CONSULTATION QUEUE PASS • STATUS: ${esc(appt.status)}</span>
          </div>
          <div class="hero-date-row">
            <span>📅 ${apptDateFormatted}</span>
            <span class="hero-slot-pill">⏰ ${esc(appt.time_slot || '09:00 AM - 01:00 PM')}</span>
          </div>
          <div class="hero-id-chip">
            BOOKING REF: <strong>APPT-${shortApptId}</strong> • REGULAR AYURVEDA OPD
          </div>
        </div>
        <div class="token-display-box">
          <div class="token-label-text">OPD QUEUE TOKEN</div>
          <div class="token-number-hero">#${formattedToken}</div>
          <div class="token-sub-text">LIVE PATIENT QUEUE</div>
        </div>
      </div>

      <!-- 4. Clinical Details Two-Column Grid -->
      <div class="clinical-grid">
        <!-- Patient Information Card -->
        <div class="info-card">
          <div class="info-card-header">
            <span>👤 रोगी विवरण (Patient Information)</span>
          </div>
          <div class="data-row">
            <span class="data-key">Patient Name:</span>
            <span class="data-val data-val-highlight">${esc(appt.patient_name)}</span>
          </div>
          <div class="data-row">
            <span class="data-key">UHID No:</span>
            <span class="data-val"><span class="data-val-uhid">${esc(displayUHID)}</span></span>
          </div>
          ${(appt.patient_age || appt.patient_gender) ? `
          <div class="data-row">
            <span class="data-key">Age / Gender:</span>
            <span class="data-val">${appt.patient_age ? `${appt.patient_age} Yrs` : ''}${appt.patient_gender ? ` / ${appt.patient_gender}` : ''}</span>
          </div>` : ''}
          ${appt.patient_mobile ? `
          <div class="data-row">
            <span class="data-key">Mobile:</span>
            <span class="data-val font-mono">+91 ${esc(appt.patient_mobile)}</span>
          </div>` : ''}
        </div>

        <!-- Doctor & Department Card -->
        <div class="info-card">
          <div class="info-card-header">
            <span>🩺 Doctor & Department</span>
          </div>
          <div class="data-row">
            <span class="data-key">Doctor:</span>
            <span class="data-val data-val-highlight">${cleanDoc}</span>
          </div>
          <div class="data-row">
            <span class="data-key">Department:</span>
            <span class="data-val data-val-dept">${deptUpper}</span>
          </div>
          <div class="data-row">
            <span class="data-key">Room No:</span>
            <span class="data-val data-val-highlight" style="color: #0F766E;">${esc(opdChamber)}</span>
          </div>
        </div>
      </div>

      <!-- Compact Token Footer -->
      <div class="slip-footer">
        <div class="footer-left">
          <div><strong>Printed:</strong> ${generatedDate} &nbsp;•&nbsp; Ref: ${shortApptId}</div>
        </div>
        <div class="signature-box">
          Reception / OPD Desk
        </div>
      </div>
    </div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}

export interface LabOrderSlipData {
  order_no: string
  patient_name: string
  patient_uhid: string
  patient_age?: number | string
  patient_gender?: string
  patient_mobile?: string
  ordered_by: string
  priority?: string
  clinical_notes?: string
  created_at?: string
  items: Array<{
    test_name: string
    test_code?: string
    sample_type?: string
    cost?: number
  }>
  total_amount?: number
}

/**
 * Generates and prints an official Laboratory Test Requisition & Patient Booking Slip
 */
export function printLabRequisitionSlip(order: LabOrderSlipData) {
  const w = window.open('', '_blank', 'width=750,height=850')
  if (!w) {
    alert('Popup blocked. Please allow popups to print the lab test slip.')
    return
  }

  const generatedDate = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  const orderDateFormatted = order.created_at
    ? new Date(order.created_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    : generatedDate

  const totalCalculated = order.total_amount ?? order.items.reduce((sum, item) => sum + (item.cost || 0), 0)

  const itemsRows = order.items
    .map(
      (item, idx) => `
    <tr>
      <td style="text-align: center; color: #64748B;">${idx + 1}</td>
      <td><strong>${esc(item.test_name)}</strong> ${item.test_code ? `<span style="color:#64748B; font-size:10px;">(${esc(item.test_code)})</span>` : ''}</td>
      <td><span style="display:inline-block; background:#F1F5F9; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:600;">${esc(item.sample_type || 'Blood')}</span></td>
      <td style="text-align: right; font-weight: 700; color: #0F172A;">${item.cost !== undefined ? `₹${item.cost}` : '—'}</td>
    </tr>
  `
    )
    .join('')

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Lab Requisition Slip - ${esc(order.order_no)}</title>
  <style>
    @page { size: A5 portrait; margin: 8mm; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      margin: 0;
      padding: 10px;
      color: #0F172A;
      font-size: 11px;
      line-height: 1.4;
    }
    .card {
      border: 2px solid #0D9488;
      border-radius: 12px;
      padding: 14px;
      background: #FFFFFF;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #CCFBF1;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .logo-title h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      color: #0F766E;
      letter-spacing: -0.5px;
    }
    .logo-title p {
      margin: 2px 0 0;
      font-size: 9px;
      color: #64748B;
    }
    .order-box {
      background: #F0FDFA;
      border: 2px dashed #0D9488;
      padding: 6px 12px;
      border-radius: 8px;
      text-align: right;
    }
    .order-label {
      font-size: 8px;
      text-transform: uppercase;
      font-weight: 700;
      color: #0D9488;
      letter-spacing: 0.5px;
    }
    .order-number {
      font-size: 16px;
      font-weight: 900;
      color: #0F766E;
      font-family: monospace;
    }
    .patient-box {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 12px;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 8px;
    }
    .field-label {
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748B;
    }
    .field-val {
      font-size: 11px;
      font-weight: 700;
      color: #0F172A;
      margin-top: 1px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      margin-bottom: 10px;
      font-size: 11px;
    }
    th {
      background: #0F766E;
      color: #ffffff;
      padding: 6px 8px;
      text-align: left;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    td {
      padding: 6px 8px;
      border-bottom: 1px solid #E2E8F0;
    }
    .total-row td {
      border-top: 2px solid #0F766E;
      font-weight: 800;
      font-size: 12px;
      background: #F0FDFA;
    }
    .instructions {
      font-size: 9px;
      color: #334155;
      background: #FEF3C7;
      border: 1px solid #FCD34D;
      padding: 6px 10px;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .barcode-strip {
      text-align: center;
      margin: 8px 0;
      padding: 4px;
      background: #F8FAFC;
      border: 1px dashed #CBD5E1;
      border-radius: 4px;
      font-family: monospace;
      font-size: 12px;
      letter-spacing: 4px;
      font-weight: 700;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px dashed #CBD5E1;
      padding-top: 8px;
      font-size: 9px;
      color: #64748B;
    }
    .signature {
      text-align: center;
      width: 130px;
      border-top: 1px solid #94A3B8;
      padding-top: 3px;
      font-size: 9px;
      font-weight: 600;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div style="display: flex; align-items: center; gap: 10px;">
        <img src="${HOSPITAL_LOGO_LEFT}" alt="Logo" style="width: 48px; height: 48px; object-fit: contain;" />
        <div class="logo-title">
          <h1 style="font-size: 15px; color: #0E4F7D; margin: 0;">MAITRI AYURVEDIC MEDICAL COLLEGE &amp; HOSPITAL</h1>
          <p>${esc(hospitalInfo.address)} • Phone: ${esc(hospitalInfo.phone)}</p>
          <p style="color: #0F766E; font-weight: 700; margin-top: 2px;">CENTRAL CLINICAL LABORATORY & DIAGNOSTICS</p>
        </div>
      </div>
      <div class="order-box">
        <div class="order-label">REQUISITION NO</div>
        <div class="order-number">${esc(order.order_no)}</div>
        <div style="font-size: 8px; color: #64748B;">${orderDateFormatted}</div>
      </div>
    </div>

    <div class="patient-box">
      <div>
        <div class="field-label">Patient Name</div>
        <div class="field-val" style="color: #0F766E; font-size: 13px;">${esc(order.patient_name)}</div>
      </div>
      <div>
        <div class="field-label">UHID / MRN</div>
        <div class="field-val" style="font-family: monospace;">${esc(order.patient_uhid)}</div>
      </div>
      <div>
        <div class="field-label">Age / Gender</div>
        <div class="field-val">${esc(order.patient_age ? `${order.patient_age} yrs` : '—')} / ${esc(order.patient_gender || '—')}</div>
      </div>
      <div>
        <div class="field-label">Contact Mobile</div>
        <div class="field-val">${esc(order.patient_mobile || '—')}</div>
      </div>
      <div>
        <div class="field-label">Ordered By</div>
        <div class="field-val">${esc(order.ordered_by || 'OPD Doctor')}</div>
      </div>
      <div>
        <div class="field-label">Priority</div>
        <div class="field-val" style="color: ${order.priority === 'STAT' ? '#DC2626' : '#0D9488'}; font-weight: 800;">
          ${esc(order.priority || 'ROUTINE')}
        </div>
      </div>
    </div>

    ${order.clinical_notes ? `<div style="font-size: 10px; margin-bottom: 8px; color: #475569;"><strong>Clinical Notes / Provisional Diagnosis:</strong> ${esc(order.clinical_notes)}</div>` : ''}

    <div class="barcode-strip">
      *${esc(order.order_no)}*
    </div>

    <table>
      <thead>
        <tr>
          <th style="width: 6%; text-align: center;">#</th>
          <th>Investigation / Test Name</th>
          <th style="width: 25%;">Sample Required</th>
          <th style="width: 20%; text-align: right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
        <tr class="total-row">
          <td colspan="3" style="text-align: right; padding-right: 12px;">Total Payable:</td>
          <td style="text-align: right;">₹${totalCalculated}</td>
        </tr>
      </tbody>
    </table>

    <div class="instructions">
      <strong>Patient Instructions:</strong> Please present this slip at Sample Collection Counter Room #104. For fasting tests (FBS, Lipid Profile), ensure 10-12 hours of overnight fasting. Reports will be ready as per standard turnaround time.
    </div>

    <div class="footer">
      <div>
        <div>Printed on: ${generatedDate}</div>
        <div>Maitri Ayurvedic Hospital Information System (AHMS)</div>
      </div>
      <div class="signature">
        Phlebotomist / Lab Desk
      </div>
    </div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}



/**
 * Generates and prints the official IPD Indoor Case File / Admission Slip
 * Matching the hospital's physical paper format (Maitri College of Ayurvedic Medical & Research Institute)
 */
export async function printAdmissionSlip(admission: any) {
  let adm = admission
  let patientData: any = adm.patient || {}

  // If patient details are missing or only basic IDs present, fetch complete records
  if (adm.patient_id && (!patientData.address || !patientData.mobile)) {
    try {
      const res = await api.get<{ data: any }>(`/patients/${adm.patient_id}`)
      if (res.data?.data) {
        patientData = { ...patientData, ...res.data.data }
      }
    } catch {
      // fallback
    }
  }

  const w = window.open('', '_blank', 'width=880,height=1000')
  if (!w) {
    alert('Please allow popups to print the admission slip.')
    return
  }

  const crn = adm.uhid || patientData.uhid || adm.patient?.uhid || '—'
  const ipdNo = adm.admission_no || '—'
  const deptName = adm.department_name || (adm.department?.name ? adm.department.name : '—')
  const wardName = adm.ward_name || (adm.bed?.ward_name ? adm.bed.ward_name : 'General Ward')
  const bedNo = adm.bed_no || (adm.bed?.bed_no ? adm.bed.bed_no : '—')
  const patientName = adm.patient_name || patientData.full_name || adm.patient?.full_name || '—'

  const ageVal = adm.age !== undefined && adm.age !== null ? adm.age : patientData.age
  const genderVal = adm.gender || patientData.gender
  const ageGender = [
    ageVal !== undefined && ageVal !== null && ageVal !== '' ? `${ageVal} Yrs` : '',
    genderVal || '',
  ].filter(Boolean).join(' / ') || '—'

  const fullAddress = [
    patientData.address,
    patientData.city,
    patientData.district,
    patientData.state,
    patientData.pincode,
  ].filter(Boolean).join(', ') || '—'
  const mobile = patientData.mobile || adm.mobile || ''

  const doa = adm.admission_date
    ? new Date(adm.admission_date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }) + (adm.admission_time ? ` ${adm.admission_time}` : '')
    : '—'

  const dod = adm.discharged_at
    ? new Date(adm.discharged_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    : (adm.expected_discharge_date ? `Exp: ${new Date(adm.expected_discharge_date).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })}` : '—')

  const diagnosis = adm.diagnosis || adm.reason || '—'
  const allergies = patientData.allergies || 'Nil'
  const doctorName = adm.doctor_name || (adm.doctor?.full_name ? adm.doctor.full_name : '—')

  const html = `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>Indoor Case File - ${esc(ipdNo)}</title>
  <style>
    @page {
      size: A5 portrait;
      margin: 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #000000;
      font-family: Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    body {
      padding: 6px 10px;
    }
    .indoor-case-sheet {
      max-width: 800px;
      margin: 0 auto;
      padding: 16px 20px 14px;
      border: 3.5px double #0E4F7D;
      background: #FFFFFF;
      min-height: calc(100vh - 16px);
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
    }

    /* Top Hospital Header */
    .case-header {
      width: 100%;
    }
    .header-main-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .header-logo-col {
      width: 90px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .logo-img {
      width: 76px;
      height: 68px;
      object-fit: contain;
      display: block;
    }
    .header-reg-num {
      font-size: 11px;
      font-weight: 800;
      color: #0E4F7D;
      margin-top: 2px;
      letter-spacing: 0.3px;
    }
    .header-center-info {
      flex: 1;
      text-align: center;
      padding: 0 4px;
    }
    .inst-name {
      font-size: 20px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      line-height: 1.2;
      margin: 0;
      font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
    }
    .inst-name-line1 {
      color: #0E4F7D;
      display: block;
    }
    .inst-name-line2 {
      color: #0B7336;
      display: block;
      margin-top: 2px;
    }
    .inst-society {
      font-size: 11.5px;
      font-weight: 800;
      color: #991B1B;
      letter-spacing: 0.8px;
      margin-top: 3px;
      text-transform: uppercase;
    }
    .inst-contact-box {
      border-top: 1.5px solid #0E4F7D;
      border-bottom: 1.5px solid #0E4F7D;
      background: #F8FAFC;
      margin-top: 4px;
      padding: 2.5px 0;
      font-size: 10px;
      font-weight: 700;
      color: #1E293B;
      line-height: 1.35;
    }
    .inst-phone {
      font-size: 10px;
      font-weight: 700;
      color: #047857;
    }
    .header-hr-divider {
      border-bottom: 2px solid #0E4F7D;
      margin-top: 4px;
      margin-bottom: 8px;
    }

    /* Badge */
    .badge-wrapper {
      display: flex;
      justify-content: center;
      margin: 8px 0 16px;
    }
    .indoor-badge {
      background: #0E4F7D;
      color: #FFFFFF;
      font-weight: 900;
      font-size: 14.5px;
      letter-spacing: 1.5px;
      padding: 4px 32px;
      border-radius: 14px;
      text-transform: uppercase;
    }

    /* Meta lines with dotted underline */
    .case-meta-block {
      margin-bottom: 16px;
    }
    .meta-line {
      display: flex;
      align-items: baseline;
      margin-bottom: 12px;
      font-size: 13.5px;
    }
    .m-lbl {
      font-weight: 800;
      color: #0E4F7D;
      margin-right: 6px;
      white-space: nowrap;
    }
    .m-dotted {
      border-bottom: 1.5px dotted #000000;
      padding: 0 6px 1px;
      font-weight: 700;
      color: #000000;
      min-height: 19px;
    }

    /* Large Consultation Box */
    .case-large-box {
      border: 1.5px solid #0E4F7D;
      flex: 1;
      min-height: 520px;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      margin-bottom: 12px;
      position: relative;
    }
    .diag-section {
      min-height: 140px;
    }
    .diag-title {
      font-weight: 800;
      font-size: 14px;
      color: #0E4F7D;
      margin-bottom: 6px;
    }
    .diag-content {
      font-size: 13.5px;
      font-weight: 700;
      color: #000000;
      padding-left: 2px;
      line-height: 1.5;
    }
    .allergies-section {
      margin-top: 100px;
      min-height: 60px;
    }
    .allergies-title {
      font-weight: 800;
      font-size: 13.5px;
      color: #0E4F7D;
      margin-bottom: 4px;
    }
    .allergies-content {
      font-size: 13px;
      font-weight: 700;
      color: #000000;
      padding-left: 2px;
    }
    .consultant-row {
      display: flex;
      justify-content: flex-end;
      align-items: baseline;
      gap: 8px;
      margin-top: auto;
      padding-top: 24px;
    }
    .consultant-lbl {
      font-weight: 800;
      font-size: 13px;
      color: #0E4F7D;
    }
    .consultant-val {
      min-width: 180px;
      border-bottom: 1.5px dotted #000000;
      padding: 0 6px;
      font-weight: 800;
      font-size: 13px;
      text-align: center;
    }

    /* Bottom Notice */
    .legal-footer {
      font-size: 11.5px;
      font-weight: 800;
      color: #000000;
      letter-spacing: 0.5px;
      padding-top: 4px;
    }

    @media print {
      body {
        padding: 0;
      }
      .indoor-case-sheet {
        max-width: 100%;
        min-height: 98vh;
      }
    }
  </style>
</head>
<body>
  <div class="indoor-case-sheet">
    <!-- Top Hospital Header -->
    <div class="case-header">
      <div class="header-main-row">
        <!-- Left Logo & Reg. No. 3383 -->
        <div class="header-logo-col">
          <img src="${HOSPITAL_LOGO_LEFT}" alt="Logo" class="logo-img" />
          <div class="header-reg-num">${esc(hospitalInfo.regNo || 'Reg. No. 3383')}</div>
        </div>

        <!-- Center Institution Details -->
        <div class="header-center-info">
          <h1 class="inst-name">
            <span class="inst-name-line1">MAITRI COLLEGE OF AYURVEDIC</span>
            <span class="inst-name-line2">MEDICAL &amp; RESEARCH INSTITUTE</span>
          </h1>
          <div class="inst-society">${esc(hospitalInfo.society || 'RUN BY : MAITRI EDUCATIONAL SOCIETY')}</div>
          <div class="inst-contact-box">
            <div class="inst-address">${esc(hospitalInfo.address)} &nbsp;•&nbsp; E-mail : <span style="color:#0284C7">${esc(hospitalInfo.email)}</span></div>
            <div class="inst-phone">Ph. : ${esc(hospitalInfo.phone)}</div>
          </div>
        </div>

        <!-- Right Logo -->
        <div class="header-logo-col">
          <img src="${HOSPITAL_LOGO_RIGHT}" alt="Logo" class="logo-img" />
        </div>
      </div>

      <div class="header-hr-divider"></div>
    </div>

    <!-- Center Badge: INDOOR CASE FILE -->
    <div class="badge-wrapper">
      <div class="indoor-badge">INDOOR CASE FILE</div>
    </div>

    <!-- Patient & Case Metadata (Dotted Lines matching physical form) -->
    <div class="case-meta-block">
      <!-- Line 1: CRN, IPD No., Department -->
      <div class="meta-line">
        <span class="m-lbl">CRN.</span>
        <span class="m-dotted" style="min-width: 130px; font-family: monospace;">${esc(crn)}</span>
        <span class="m-lbl" style="margin-left: 14px;">IPD No.</span>
        <span class="m-dotted" style="min-width: 140px; font-family: monospace;">${esc(ipdNo)}</span>
        <span class="m-lbl" style="margin-left: 14px;">Department.</span>
        <span class="m-dotted" style="flex: 1;">${esc(deptName)}</span>
      </div>

      <!-- Line 2: Ward, Bed No. -->
      <div class="meta-line">
        <span class="m-lbl">Ward</span>
        <span class="m-dotted" style="flex: 1;">${esc(wardName)}</span>
        <span class="m-lbl" style="margin-left: 18px;">Bed No.</span>
        <span class="m-dotted" style="min-width: 160px; font-weight: 800; text-align: center;">${esc(bedNo)}</span>
      </div>

      <!-- Line 3: Patient Name, Age/Gender -->
      <div class="meta-line">
        <span class="m-lbl">Patient Name</span>
        <span class="m-dotted" style="flex: 1; font-weight: 800; text-transform: uppercase;">${esc(patientName)}</span>
        <span class="m-lbl" style="margin-left: 18px;">Age/Gender</span>
        <span class="m-dotted" style="min-width: 160px; text-align: center;">${esc(ageGender)}</span>
      </div>

      <!-- Line 4: Address -->
      <div class="meta-line">
        <span class="m-lbl">Address</span>
        <span class="m-dotted" style="flex: 1;">${esc(fullAddress)}${mobile ? ` (Mob: ${esc(mobile)})` : ''}</span>
      </div>

      <!-- Line 5: DOA, DOD -->
      <div class="meta-line">
        <span class="m-lbl">DOA</span>
        <span class="m-dotted" style="flex: 1;">${esc(doa)}</span>
        <span class="m-lbl" style="margin-left: 18px;">DOD</span>
        <span class="m-dotted" style="min-width: 180px; text-align: center;">${esc(dod)}</span>
      </div>
    </div>

    <!-- Large Diagnosis / Clinical Box -->
    <div class="case-large-box">
      <div>
        <div class="diag-section">
          <div class="diag-title">Diagnosis:</div>
          <div class="diag-content">${esc(diagnosis)}</div>
        </div>

        <div class="allergies-section">
          <div class="allergies-title">Allergies if any:</div>
          <div class="allergies-content">${esc(allergies)}</div>
        </div>
      </div>

      <!-- Consultant / M.O. Signature slot -->
      <div class="consultant-row">
        <span class="consultant-lbl">Consultant/M.O. :</span>
        <span class="consultant-val">${esc(doctorName)}</span>
      </div>
    </div>

    <!-- Bottom Medico-Legal Disclaimer -->
    <div class="legal-footer">
      NOT FOR MEDICO LEGAL PURPOSE
    </div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}



/**
 * Generates and prints the official Hospital Discharge Slip
 * Matching the physical paper format (Maitri College of Ayurvedic Medical & Research Institute)
 */
export async function printDischargeSlip(admission: any) {
  let adm = admission
  let patientData: any = adm.patient || {}
  let dischargeData: any = adm.discharge || {}

  // Fetch complete admission record if discharge or patient details are missing
  if (adm.id && (!adm.discharge || !patientData.address || !patientData.mobile)) {
    try {
      const res = await api.get<{ data: any }>(`/admissions/${adm.id}`)
      if (res.data?.data) {
        adm = { ...adm, ...res.data.data }
        patientData = { ...patientData, ...(adm.patient || {}) }
        dischargeData = { ...dischargeData, ...(adm.discharge || {}) }
      }
    } catch {
      // fallback
    }
  }

  if (adm.patient_id && (!patientData.address || !patientData.mobile)) {
    try {
      const res = await api.get<{ data: any }>(`/patients/${adm.patient_id}`)
      if (res.data?.data) {
        patientData = { ...patientData, ...res.data.data }
      }
    } catch {
      // fallback
    }
  }

  const w = window.open('', '_blank', 'width=880,height=1000')
  if (!w) {
    alert('Please allow popups to print the discharge slip.')
    return
  }

  const crn = adm.uhid || patientData.uhid || adm.patient?.uhid || '—'
  const indoorNo = adm.admission_no || '—'
  const patientName = adm.patient_name || patientData.full_name || adm.patient?.full_name || '—'

  const ageVal = adm.age !== undefined && adm.age !== null ? adm.age : patientData.age
  const genderVal = adm.gender || patientData.gender
  const ageGender = [
    ageVal !== undefined && ageVal !== null && ageVal !== '' ? `${ageVal} Yrs` : '',
    genderVal || '',
  ].filter(Boolean).join(' / ') || '—'

  const wardName = adm.ward_name || (adm.bed?.ward_name ? adm.bed.ward_name : 'General Ward')
  const bedNo = adm.bed_no || (adm.bed?.bed_no ? adm.bed.bed_no : '—')
  const wardBed = bedNo !== '—' ? `${wardName} / ${bedNo}` : wardName

  const doa = adm.admission_date
    ? new Date(adm.admission_date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }) + (adm.admission_time ? ` ${adm.admission_time}` : '')
    : '—'

  const rawDoctor = adm.doctor_name || (adm.doctor?.full_name ? adm.doctor.full_name : '')
  let physician = rawDoctor.trim()
  if (physician) {
    physician = physician.replace(/^(Dr\.?\s*)+/i, '').trim()
    if (physician) physician = `Dr. ${physician}`
  }

  const diagnosis = dischargeData.final_diagnosis || adm.diagnosis || adm.reason || '—'

  const dod = adm.discharged_at
    ? new Date(adm.discharged_at).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    : (dischargeData.created_at
      ? new Date(dischargeData.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })
      : (adm.expected_discharge_date
        ? `Exp: ${new Date(adm.expected_discharge_date).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
        : '—'))

  const rawDischargeType = (dischargeData.discharge_type || '').toUpperCase()

  const rawAdvice = dischargeData.follow_up_instructions || dischargeData.medicines_at_discharge || ''
  const adviceLines = rawAdvice ? rawAdvice.split('\n').map((s: string) => s.trim()).filter(Boolean) : []
  const advice1 = adviceLines[0] || (rawAdvice ? rawAdvice.slice(0, 75) : '')
  const advice2 = adviceLines[1] || (rawAdvice.length > 75 ? rawAdvice.slice(75, 150) : '')
  const advice3 = adviceLines[2] || (rawAdvice.length > 150 ? rawAdvice.slice(150, 225) : '')
  const advice4 = adviceLines[3] || ''

  const summaryText = dischargeData.summary || dischargeData.treatment_given || ''

  const html = `<!doctype html>
<html lang="hi">
<head>
  <meta charset="utf-8" />
  <title>Discharge Slip - ${esc(indoorNo)}</title>
  <style>
    @page {
      size: A5 portrait;
      margin: 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #000000;
      font-family: Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    body {
      padding: 6px 10px;
    }
    .discharge-page {
      max-width: 800px;
      margin: 0 auto;
      padding: 16px 22px 14px;
      border: 3.5px double #0E4F7D;
      background: #FFFFFF;
      min-height: calc(100vh - 16px);
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
    }

    /* Top Hospital Header */
    .case-header {
      width: 100%;
    }
    .header-main-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .header-logo-col {
      width: 90px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-img {
      width: 76px;
      height: 68px;
      object-fit: contain;
      display: block;
    }
    .header-reg-num {
      font-size: 11px;
      font-weight: 800;
      color: #0E4F7D;
      margin-top: 2px;
      letter-spacing: 0.3px;
      white-space: nowrap;
    }
    .header-center-info {
      flex: 1;
      text-align: center;
      padding: 0 4px;
    }
    .inst-name {
      font-size: 20px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      line-height: 1.2;
      margin: 0;
      font-family: Arial, 'Helvetica Neue', Helvetica, sans-serif;
    }
    .inst-name-line1 {
      color: #0E4F7D;
      display: block;
    }
    .inst-name-line2 {
      color: #0B7336;
      display: block;
      margin-top: 2px;
    }
    .inst-society {
      font-size: 11.5px;
      font-weight: 800;
      color: #991B1B;
      letter-spacing: 0.8px;
      margin-top: 3px;
      text-transform: uppercase;
    }
    .inst-contact-box {
      border-top: 1.5px solid #0E4F7D;
      border-bottom: 1.5px solid #0E4F7D;
      background: #F8FAFC;
      margin-top: 4px;
      padding: 2.5px 0;
      font-size: 10px;
      font-weight: 700;
      color: #1E293B;
      line-height: 1.35;
    }
    .inst-phone {
      font-size: 10px;
      font-weight: 700;
      color: #047857;
    }
    .header-hr-divider {
      border-bottom: 2px solid #0E4F7D;
      margin-top: 4px;
      margin-bottom: 10px;
    }

    /* Badge */
    .badge-wrapper {
      display: flex;
      justify-content: center;
      margin: 6px 0 16px;
    }
    .discharge-badge {
      background: #0E4F7D;
      color: #FFFFFF;
      font-weight: 900;
      font-size: 14.5px;
      letter-spacing: 1.5px;
      padding: 4px 34px;
      border-radius: 14px;
      text-transform: uppercase;
    }

    /* Form Body */
    .form-container {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .meta-line {
      display: flex;
      align-items: baseline;
      margin-bottom: 13px;
      font-size: 13.5px;
    }
    .m-lbl {
      font-weight: 800;
      color: #0E4F7D;
      margin-right: 6px;
      white-space: nowrap;
    }
    .m-dotted {
      border-bottom: 1.5px dotted #000000;
      padding: 0 6px 1px;
      font-weight: 700;
      color: #000000;
      min-height: 19px;
    }
    .font-mono {
      font-family: 'Courier New', Courier, monospace;
      font-weight: 900;
    }

    /* Result Row */
    .res-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13.5px;
      font-weight: 700;
      color: #1E293B;
      margin-left: 6px;
    }
    .res-sep {
      color: #64748B;
      font-weight: normal;
    }
    .res-item {
      padding: 1.5px 9px;
      border-radius: 9999px;
      border: 1.5px solid transparent;
    }
    .res-item.is-selected {
      border-color: #0E4F7D;
      background: #EFF6FF;
      color: #0E4F7D;
      font-weight: 900;
      box-shadow: 0 0 0 1px #0E4F7D inset;
    }

    /* Advice Block with 4 lines */
    .advice-container {
      margin-top: 2px;
      margin-bottom: 12px;
    }
    .dotted-blank-line {
      width: 100%;
      border-bottom: 1.5px dotted #000000;
      min-height: 22px;
      margin-top: 9px;
      padding: 0 6px 1px;
      font-size: 13px;
      font-weight: 700;
      color: #000000;
    }

    /* Summary Card */
    .summary-card {
      border: 1.5px solid #0E4F7D;
      border-radius: 6px;
      padding: 12px 16px;
      min-height: 110px;
      flex: 1;
      margin-top: 6px;
      margin-bottom: 12px;
      background: #FAFAFA;
      display: flex;
      flex-direction: column;
    }
    .summary-title {
      font-weight: 800;
      font-size: 13.5px;
      color: #0E4F7D;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .summary-body {
      font-size: 13px;
      font-weight: 600;
      color: #0F172A;
      line-height: 1.6;
    }

    /* Footer Row */
    .slip-bottom-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: auto;
      padding-top: 20px;
      padding-bottom: 4px;
    }
    .bottom-legal-notice {
      font-size: 11px;
      font-weight: 900;
      color: #000000;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    .bottom-sign-container {
      text-align: center;
      min-width: 220px;
    }
    .sign-doctor-name {
      font-size: 13px;
      font-weight: 800;
      color: #000000;
      min-height: 20px;
      margin-bottom: 4px;
    }
    .sign-border-line {
      border-top: 1.5px solid #000000;
      padding-top: 4px;
      font-size: 13px;
      font-weight: 800;
      color: #0E4F7D;
    }

    @media print {
      body {
        padding: 0;
      }
      .discharge-page {
        max-width: 100%;
        min-height: 100vh;
      }
    }
  </style>
</head>
<body>
  <div class="discharge-page">
    <!-- Top Hospital Header -->
    <div class="case-header">
      <div class="header-main-row">
        <div class="header-logo-col">
          <img src="${HOSPITAL_LOGO_LEFT}" alt="Logo" class="logo-img" />
          <div class="header-reg-num">${esc(hospitalInfo.regNo || 'Reg. No. 3383')}</div>
        </div>

        <div class="header-center-info">
          <h1 class="inst-name">
            <span class="inst-name-line1">MAITRI COLLEGE OF AYURVEDIC</span>
            <span class="inst-name-line2">MEDICAL &amp; RESEARCH INSTITUTE</span>
          </h1>
          <div class="inst-society">${esc(hospitalInfo.society || 'RUN BY : MAITRI EDUCATIONAL SOCIETY')}</div>
          <div class="inst-contact-box">
            <div>${esc(hospitalInfo.address)} &nbsp;•&nbsp; E-mail : <span style="color:#0284C7">${esc(hospitalInfo.email)}</span></div>
            <div class="inst-phone">Ph. : ${esc(hospitalInfo.phone)}</div>
          </div>
        </div>

        <div class="header-logo-col">
          <img src="${HOSPITAL_LOGO_RIGHT}" alt="Emblem" class="logo-img" />
        </div>
      </div>
      <div class="header-hr-divider"></div>
    </div>

    <!-- Centered DISCHARGE SLIP Pill -->
    <div class="badge-wrapper">
      <div class="discharge-badge">DISCHARGE SLIP</div>
    </div>

    <!-- Form Fields Matching Physical Slip -->
    <div class="form-container">
      <!-- Line 1: CRN ... Indoor No ... -->
      <div class="meta-line">
        <span class="m-lbl">CRN</span>
        <span class="m-dotted font-mono" style="flex: 1;">${esc(crn)}</span>
        <span class="m-lbl" style="margin-left: 20px;">Indoor No.</span>
        <span class="m-dotted font-mono" style="flex: 0 0 210px; text-align: center;">${esc(indoorNo)}</span>
      </div>

      <!-- Line 2: Name ... -->
      <div class="meta-line">
        <span class="m-lbl">Name</span>
        <span class="m-dotted" style="flex: 1; font-weight: 800; text-transform: uppercase;">${esc(patientName)}</span>
      </div>

      <!-- Line 3: Age/Gender ... Ward/Bed ... -->
      <div class="meta-line">
        <span class="m-lbl">Age/Gender</span>
        <span class="m-dotted" style="flex: 1;">${esc(ageGender)}</span>
        <span class="m-lbl" style="margin-left: 20px;">Ward/Bed</span>
        <span class="m-dotted" style="flex: 0 0 210px;">${esc(wardBed)}</span>
      </div>

      <!-- Line 4: Date of Admission ... -->
      <div class="meta-line">
        <span class="m-lbl">Date of Admission</span>
        <span class="m-dotted" style="flex: 1;">${esc(doa)}</span>
      </div>

      <!-- Line 5: Physician / Surgeon ... -->
      <div class="meta-line">
        <span class="m-lbl">Physician / Surgeon</span>
        <span class="m-dotted" style="flex: 1;">${esc(physician || 'Dr. Demo Sharma')}</span>
      </div>

      <!-- Line 6: Diagnosis ... -->
      <div class="meta-line">
        <span class="m-lbl">Diagnosis</span>
        <span class="m-dotted" style="flex: 1;">${esc(diagnosis)}</span>
      </div>

      <!-- Line 7: Date of Discharge ... -->
      <div class="meta-line">
        <span class="m-lbl">Date of Discharge</span>
        <span class="m-dotted" style="flex: 1;">${esc(dod)}</span>
      </div>

      <!-- Line 8: Result :- Improved / Cured / Reffered / Discharged / Lama -->
      <div class="meta-line" style="margin-top: 4px; margin-bottom: 12px;">
        <span class="m-lbl">Result :-</span>
        <div class="res-strip">
          <span class="res-item ${rawDischargeType === 'IMPROVED' ? 'is-selected' : ''}">Improved</span>
          <span class="res-sep">/</span>
          <span class="res-item ${rawDischargeType === 'CURED' ? 'is-selected' : ''}">Cured</span>
          <span class="res-sep">/</span>
          <span class="res-item ${rawDischargeType === 'REFERRED' || rawDischargeType === 'REFFERED' ? 'is-selected' : ''}">Reffered</span>
          <span class="res-sep">/</span>
          <span class="res-item ${rawDischargeType === 'NORMAL' || rawDischargeType === 'DISCHARGED' ? 'is-selected' : ''}">Discharged</span>
          <span class="res-sep">/</span>
          <span class="res-item ${rawDischargeType === 'LAMA' ? 'is-selected' : ''}">Lama</span>
        </div>
      </div>

      <!-- Line 9: Advice ... (with 4 dotted lines) -->
      <div class="advice-container">
        <div class="meta-line" style="margin-bottom: 0;">
          <span class="m-lbl">Advice</span>
          <span class="m-dotted" style="flex: 1;">${advice1 ? esc(advice1) : ''}</span>
        </div>
        <div class="dotted-blank-line">${advice2 ? esc(advice2) : ''}</div>
        <div class="dotted-blank-line">${advice3 ? esc(advice3) : ''}</div>
        <div class="dotted-blank-line">${advice4 ? esc(advice4) : ''}</div>
      </div>

      <!-- Line 10: Discharge Summary Card -->
      <div class="summary-card">
        <div class="summary-title">Discharge Summary :</div>
        <div class="summary-body">
          ${summaryText ? esc(summaryText) : '<span style="color:#64748B; font-weight: 500; font-style: italic;">Panchakarma and Ayurvedic inpatient treatment completed satisfactorily. Follow prescribed lifestyle &amp; diet plan.</span>'}
        </div>
      </div>

      <!-- Bottom Bar: NOT FOR MEDICO LEGAL PURPOSE on left, Signature on right -->
      <div class="slip-bottom-bar">
        <div class="bottom-legal-notice">NOT FOR MEDICO LEGAL PURPOSE</div>
        <div class="bottom-sign-container">
          <div class="sign-doctor-name">${physician ? esc(physician) : ''}</div>
          <div class="sign-border-line">Signature of Consultant</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`

  w.document.open()
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => {
    w.print()
  }, 350)
}
