import { hospitalInfo } from '../design-system/tokens'
import { api } from './api'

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
export async function printPatientSlip(patient: PatientSlipData) {
  let fullPatient = patient

  // If some crucial fields like address/vitals are missing and ID is present, fetch complete record
  if (patient.id && (!patient.address && !patient.blood_pressure && !patient.emergency_contact)) {
    try {
      const res = await api.get<{ data: PatientSlipData }>(`/patients/${patient.id}`)
      if (res.data?.data) {
        fullPatient = { ...res.data.data, ...patient }
      }
    } catch {
      // fallback to existing data
    }
  }

  const w = window.open('', '_blank', 'width=840,height=960')
  if (!w) {
    alert('Please allow popups to print the patient slip.')
    return
  }

  const regDate = fullPatient.created_at
    ? new Date(fullPatient.created_at).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

  const ageGender = [
    fullPatient.age !== undefined && fullPatient.age !== null ? `Age: ${fullPatient.age} Yrs` : '',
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

  const emergencyInfo = [
    fullPatient.emergency_contact_name,
    fullPatient.emergency_contact_relation ? `(${fullPatient.emergency_contact_relation})` : '',
    fullPatient.emergency_contact ? `Phone: ${fullPatient.emergency_contact}` : '',
  ]
    .filter(Boolean)
    .join(' ')

  const vitals = [
    { label: 'Blood Pressure (BP)', value: fullPatient.blood_pressure },
    { label: 'Pulse Rate', value: fullPatient.pulse ? `${fullPatient.pulse} bpm` : '' },
    { label: 'Height', value: fullPatient.height_cm ? `${fullPatient.height_cm} cm` : '' },
    { label: 'Weight', value: fullPatient.weight_kg ? `${fullPatient.weight_kg} kg` : '' },
    { label: 'Blood Sugar', value: fullPatient.sugar ? `${fullPatient.sugar} mg/dL` : '' },
  ].filter((v) => Boolean(v.value))

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Patient Registration Slip - ${esc(fullPatient.uhid)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 14mm;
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
      line-height: 1.45;
    }
    .slip-container {
      border: 2px solid #0F766E;
      border-radius: 8px;
      padding: 18px 22px;
      background: #FFFFFF;
      max-width: 800px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0F766E;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .hospital-info h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      color: #0F766E;
      letter-spacing: -0.5px;
    }
    .hospital-info h2 {
      margin: 3px 0;
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }
    .hospital-info p {
      margin: 2px 0 0;
      font-size: 10px;
      color: #64748B;
    }
    .slip-title-badge {
      text-align: right;
    }
    .badge-opd {
      display: inline-block;
      background: #0F766E;
      color: #FFFFFF;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    .badge-hindi {
      margin-top: 4px;
      font-size: 10px;
      color: #0F766E;
      font-weight: bold;
    }
    .meta-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #F0FDFA;
      border: 1px solid #CCFBF1;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
    }
    .uhid-box {
      font-size: 14px;
      font-weight: 800;
      color: #0F766E;
      letter-spacing: 0.5px;
    }
    .meta-item {
      font-size: 10px;
      color: #475569;
    }
    .meta-item strong {
      color: #0F172A;
    }
    .section-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #0F766E;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 4px;
      margin: 12px 0 8px;
    }
    table.details-grid {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
    }
    table.details-grid td {
      padding: 4px 6px;
      vertical-align: top;
      font-size: 11px;
    }
    table.details-grid td.label {
      width: 18%;
      color: #64748B;
      font-weight: 600;
    }
    table.details-grid td.val {
      width: 32%;
      color: #0F172A;
      font-weight: 600;
    }
    .vitals-row {
      display: flex;
      gap: 12px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 12px;
    }
    .vital-box {
      flex: 1;
      text-align: center;
      border-right: 1px solid #E2E8F0;
    }
    .vital-box:last-child {
      border-right: none;
    }
    .vital-lbl {
      font-size: 9px;
      text-transform: uppercase;
      color: #64748B;
      font-weight: 700;
    }
    .vital-val {
      font-size: 12px;
      font-weight: 700;
      color: #0F766E;
      margin-top: 2px;
    }
    .clinical-section {
      border: 1px dashed #CBD5E1;
      border-radius: 6px;
      padding: 10px 14px;
      margin-top: 14px;
      background: #FAFAFA;
    }
    .clinical-row {
      display: flex;
      gap: 16px;
      margin-bottom: 8px;
    }
    .checkbox-group {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 10.5px;
      font-weight: 500;
      margin-top: 4px;
    }
    .checkbox-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .check-box-square {
      width: 11px;
      height: 11px;
      border: 1.5px solid #64748B;
      display: inline-block;
      border-radius: 2px;
    }
    .ruled-line {
      border-bottom: 1px dotted #CBD5E1;
      height: 22px;
      margin-bottom: 4px;
    }
    .footer-signatures {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 36px;
      padding-top: 10px;
    }
    .sig-box {
      text-align: center;
      width: 180px;
      border-top: 1px solid #94A3B8;
      padding-top: 4px;
      font-size: 10px;
      font-weight: 700;
      color: #334155;
    }
    .instructions {
      margin-top: 18px;
      border-top: 1px solid #E2E8F0;
      padding-top: 8px;
      font-size: 9px;
      color: #64748B;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body {
        padding: 0;
      }
      .slip-container {
        border-color: #0F766E;
      }
    }
  </style>
</head>
<body>
  <div class="slip-container">
    <!-- Header -->
    <div class="header">
      <div class="hospital-info">
        <h1>${esc(hospitalInfo.name)}</h1>
        <h2>${esc(hospitalInfo.fullName)}</h2>
        <p>${esc(hospitalInfo.address)} • Phone: ${esc(hospitalInfo.phone)}</p>
        <p>OPD Timings: ${esc(hospitalInfo.opdHours)}</p>
      </div>
      <div class="slip-title-badge">
        <span class="badge-opd">OPD Consultation Slip</span>
        <div class="badge-hindi">रोगी पंजीकरण एवं परामर्श पर्ची</div>
      </div>
    </div>

    <!-- Meta Bar -->
    <div class="meta-bar">
      <div class="uhid-box">
        UHID: ${esc(fullPatient.uhid)}
      </div>
      <div class="meta-item">
        <strong>Date & Time:</strong> ${regDate}
      </div>
      <div class="meta-item">
        <strong>Type:</strong> ${esc(fullPatient.registration_type || 'WALK_IN')}
      </div>
      <div class="meta-item">
        <strong>Status:</strong> ${fullPatient.is_active !== false ? 'ACTIVE' : 'INACTIVE'}
      </div>
    </div>

    <!-- Patient Basic Information -->
    <div class="section-title">Patient Identification & Demographics / रोगी विवरण</div>
    <table class="details-grid">
      <tr>
        <td class="label">Patient Name:</td>
        <td class="val" style="font-size: 12px; font-weight: 800; color: #0F766E;">${esc(fullPatient.full_name)}</td>
        <td class="label">Age / Gender:</td>
        <td class="val">${esc(ageGender)}</td>
      </tr>
      <tr>
        <td class="label">Mobile Number:</td>
        <td class="val">${esc(fullPatient.mobile)}</td>
        <td class="label">Alternate Mobile:</td>
        <td class="val">${esc(fullPatient.alternate_mobile)}</td>
      </tr>
      <tr>
        <td class="label">Date of Birth:</td>
        <td class="val">${esc(fullPatient.dob ? fullPatient.dob.split('T')[0] : '—')}</td>
        <td class="label">Blood Group:</td>
        <td class="val">${esc(fullPatient.blood_group)}</td>
      </tr>
      <tr>
        <td class="label">Marital Status:</td>
        <td class="val">${esc(fullPatient.marital_status)}</td>
        <td class="label">Occupation:</td>
        <td class="val">${esc(fullPatient.occupation)}</td>
      </tr>
      <tr>
        <td class="label">Address:</td>
        <td class="val" colspan="3">${esc(fullAddress || '—')}</td>
      </tr>
      ${
        emergencyInfo
          ? `<tr>
        <td class="label">Emergency Contact:</td>
        <td class="val" colspan="3">${esc(emergencyInfo)}</td>
      </tr>`
          : ''
      }
      ${
        fullPatient.referred_by
          ? `<tr>
        <td class="label">Referred By:</td>
        <td class="val" colspan="3">${esc(fullPatient.referred_by)}</td>
      </tr>`
          : ''
      }
    </table>

    <!-- Vitals -->
    ${
      vitals.length > 0
        ? `
    <div class="section-title">Baseline Vitals & Physical Parameters / शारीरिक मापदंड</div>
    <div class="vitals-row">
      ${vitals
        .map(
          (v) => `
        <div class="vital-box">
          <div class="vital-lbl">${esc(v.label)}</div>
          <div class="vital-val">${esc(v.value)}</div>
        </div>
      `,
        )
        .join('')}
    </div>
    `
        : ''
    }

    <!-- Medical History Note if any -->
    ${
      fullPatient.allergies || fullPatient.chronic_diseases
        ? `
    <table class="details-grid" style="margin-bottom: 6px;">
      ${
        fullPatient.allergies
          ? `<tr><td class="label" style="color:#DC2626">Known Allergies:</td><td class="val" colspan="3" style="color:#DC2626">${esc(fullPatient.allergies)}</td></tr>`
          : ''
      }
      ${
        fullPatient.chronic_diseases
          ? `<tr><td class="label">Chronic Illness:</td><td class="val" colspan="3">${esc(fullPatient.chronic_diseases)}</td></tr>`
          : ''
      }
    </table>
    `
        : ''
    }

    <!-- Ayurvedic Clinical Consultation Area (Doctor's Notes) -->
    <div class="clinical-section">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 6px;">
        <span style="font-weight: 800; font-size: 10px; text-transform: uppercase; color: #0F766E;">
          Ayurvedic Clinical Assessment &amp; Consultation / वैद्यकीय परामर्श
        </span>
        <span style="font-size: 9.5px; color: #475569;">
          Dept / OPD Room: ____________________
        </span>
      </div>

      <!-- Prakriti Pariksha -->
      <div style="margin-bottom: 6px;">
        <span style="font-size: 9.5px; font-weight: 700; color: #334155;">Prakriti Pariksha (प्रकृति):</span>
        <div class="checkbox-group">
          <span class="checkbox-item"><span class="check-box-square"></span> Vata (वात)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Pitta (पित्त)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Kapha (कफ)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Vata-Pitta</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Pitta-Kapha</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Tridoshaja</span>
        </div>
      </div>

      <!-- Nadi Pariksha -->
      <div style="margin-bottom: 8px;">
        <span style="font-size: 9.5px; font-weight: 700; color: #334155;">Nadi Pariksha (नाड़ी परीक्षा):</span>
        <div class="checkbox-group">
          <span class="checkbox-item"><span class="check-box-square"></span> Sarpa (सर्प गति)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Manduka (मण्डूक गति)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Hamsa (हंस गति)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Sama (सम)</span>
          <span class="checkbox-item"><span class="check-box-square"></span> Vishama (विषम)</span>
        </div>
      </div>

      <!-- Complaints & Notes -->
      <div style="margin-top: 6px;">
        <span style="font-size: 9.5px; font-weight: 700; color: #334155;">Chief Complaints &amp; Clinical Notes (मुख्य लक्षण / इतिहास):</span>
        <div class="ruled-line"></div>
        <div class="ruled-line"></div>
      </div>

      <!-- Ayurvedic Prescription & Panchakarma Plan -->
      <div style="margin-top: 6px;">
        <span style="font-size: 9.5px; font-weight: 700; color: #334155;">Chikitsa &amp; Panchakarma Advice (चिकित्सा / औषधि):</span>
        <div class="ruled-line"></div>
        <div class="ruled-line"></div>
        <div class="ruled-line"></div>
      </div>
    </div>

    <!-- Signatures -->
    <div class="footer-signatures">
      <div class="sig-box">
        Registration Desk / Receptionist
      </div>
      <div class="sig-box" style="width: 220px;">
        Consulting Vaidya / Doctor Seal &amp; Sign
      </div>
    </div>

    <!-- Instructions / Disclaimer -->
    <div class="instructions">
      <div>
        * Please bring this OPD slip for all future consultations. Valid for 14 days.
      </div>
      <div>
        Computer Generated Record • ${esc(hospitalInfo.name)}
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
      const statusBadge = p.is_active !== false ? 'ACTIVE' : 'INACTIVE'
      const statusColor = p.is_active !== false ? '#16A34A' : '#DC2626'

      return `<tr>
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="font-weight: 700; color: #0F766E;">${esc(p.uhid)}</td>
        <td style="font-weight: 700; color: #0F172A;">${esc(p.full_name)}</td>
        <td>${esc(p.gender)}</td>
        <td style="text-align: center;">${esc(p.age)}</td>
        <td>${esc(p.mobile)}</td>
        <td>${esc(addr)}</td>
        <td style="text-align: center; font-weight: 700; color: ${statusColor}; font-size: 10px;">${statusBadge}</td>
        <td style="text-align: center; color: #475569; font-size: 10px;">${reg}</td>
      </tr>`
    })
    .join('')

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
        <th style="width: 4%; text-align: center;">#</th>
        <th style="width: 15%;">UHID</th>
        <th style="width: 18%;">Patient Name</th>
        <th style="width: 8%;">Gender</th>
        <th style="width: 6%; text-align: center;">Age</th>
        <th style="width: 13%;">Mobile</th>
        <th style="width: 18%;">Address / City</th>
        <th style="width: 8%; text-align: center;">Status</th>
        <th style="width: 10%; text-align: center;">Reg. Date</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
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
  doctor_name: string
  department_name?: string
  specialization?: string
  consultation_fee?: number
  reason?: string
}

/**
 * Generates and prints an official Appointment Booking & Queue Token Slip
 */
export function printAppointmentSlip(appt: AppointmentSlipData) {
  const w = window.open('', '_blank', 'width=750,height=800')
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
  })

  const apptDateFormatted = new Date(appt.appointment_date).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Appointment Slip - ${esc(appt.patient_uhid)}</title>
  <style>
    @page { size: A5 portrait; margin: 10mm; }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      margin: 0;
      padding: 10px;
      color: #0F172A;
      font-size: 12px;
      line-height: 1.4;
    }
    .card {
      border: 2px solid #0D9488;
      border-radius: 12px;
      padding: 16px;
      background: #FFFFFF;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #CCFBF1;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .logo-title h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: #0F766E;
      letter-spacing: -0.5px;
    }
    .logo-title p {
      margin: 2px 0 0;
      font-size: 10px;
      color: #64748B;
    }
    .token-box {
      background: #F0FDFA;
      border: 2px dashed #0D9488;
      padding: 6px 16px;
      border-radius: 10px;
      text-align: center;
    }
    .token-label {
      font-size: 9px;
      text-transform: uppercase;
      font-weight: 700;
      color: #0D9488;
      letter-spacing: 1px;
    }
    .token-number {
      font-size: 26px;
      font-weight: 900;
      color: #0F766E;
      line-height: 1.1;
      font-family: monospace;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
    }
    .section {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .section-title {
      font-size: 10px;
      text-transform: uppercase;
      font-weight: 700;
      color: #64748B;
      margin-bottom: 6px;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 3px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4px;
      font-size: 11px;
    }
    .label {
      color: #64748B;
    }
    .value {
      font-weight: 600;
      color: #0F172A;
      text-align: right;
    }
    .highlight {
      color: #0F766E;
      font-weight: 700;
    }
    .instructions {
      font-size: 10px;
      color: #475569;
      background: #FEF3C7;
      border: 1px solid #FCD34D;
      padding: 8px 10px;
      border-radius: 6px;
      margin-bottom: 12px;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px dashed #CBD5E1;
      padding-top: 10px;
      font-size: 9px;
      color: #64748B;
    }
    .signature {
      text-align: center;
      width: 140px;
      border-top: 1px solid #94A3B8;
      padding-top: 4px;
      font-size: 10px;
      font-weight: 600;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="logo-title">
        <h1>${esc(hospitalInfo.name)}</h1>
        <p>${esc(hospitalInfo.address)} • Phone: ${esc(hospitalInfo.phone)}</p>
        <p style="color: #0F766E; font-weight: 600; margin-top: 3px;">OPD APPOINTMENT & QUEUE TOKEN SLIP</p>
      </div>
      <div class="token-box">
        <div class="token-label">Token No</div>
        <div class="token-number">#${appt.token_number}</div>
      </div>
    </div>

    <div class="grid">
      <div class="section">
        <div class="section-title">Patient Information</div>
        <div class="row"><span class="label">Patient Name:</span> <span class="value highlight">${esc(appt.patient_name)}</span></div>
        <div class="row"><span class="label">UHID:</span> <span class="value" style="font-family: monospace;">${esc(appt.patient_uhid)}</span></div>
        ${appt.patient_mobile ? `<div class="row"><span class="label">Mobile:</span> <span class="value">${esc(appt.patient_mobile)}</span></div>` : ''}
        <div class="row"><span class="label">Booking Status:</span> <span class="value">${esc(appt.status)}</span></div>
      </div>

      <div class="section">
        <div class="section-title">Doctor & Department</div>
        <div class="row"><span class="label">Doctor Assigned:</span> <span class="value highlight">${esc(appt.doctor_name)}</span></div>
        <div class="row"><span class="label">Department:</span> <span class="value">${esc(appt.department_name || 'Ayurveda General')}</span></div>
        ${appt.specialization ? `<div class="row"><span class="label">Specialty:</span> <span class="value">${esc(appt.specialization)}</span></div>` : ''}
        ${appt.consultation_fee ? `<div class="row"><span class="label">Consultation Fee:</span> <span class="value">₹${appt.consultation_fee}</span></div>` : ''}
      </div>
    </div>

    <div class="section" style="margin-bottom: 12px;">
      <div class="section-title">Schedule & Timing</div>
      <div class="row"><span class="label">Date:</span> <span class="value highlight">${apptDateFormatted}</span></div>
      <div class="row"><span class="label">Allocated Time Slot:</span> <span class="value highlight">${esc(appt.time_slot || '09:00 AM - 01:00 PM')}</span></div>
      ${appt.reason ? `<div class="row"><span class="label">Complaints / Reason:</span> <span class="value">${esc(appt.reason)}</span></div>` : ''}
    </div>

    <div class="instructions">
      <strong>Important:</strong> Please report to the OPD reception 15 minutes before your time slot. Carry your previous medical reports and prescription file.
    </div>

    <div class="footer">
      <div>
        <div>Printed on: ${generatedDate}</div>
        <div>Software: AHMS Maitri System</div>
      </div>
      <div class="signature">
        Receptionist / OPD Desk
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
      <div class="logo-title">
        <h1>${esc(hospitalInfo.name)}</h1>
        <p>${esc(hospitalInfo.address)} • Phone: ${esc(hospitalInfo.phone)}</p>
        <p style="color: #0F766E; font-weight: 700; margin-top: 2px;">CENTRAL CLINICAL LABORATORY & DIAGNOSTICS</p>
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
        <div class="field-val" style="color: #0F766E;">${esc(order.patient_name)}</div>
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

