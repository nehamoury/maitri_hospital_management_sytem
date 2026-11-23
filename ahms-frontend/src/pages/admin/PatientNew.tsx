import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, CardHeader, Button, Input, Select, Textarea, Field, PageHeader } from '../../components/ui'
import { 
  Image as ImageIcon, 
  AlertTriangle, 
  CheckCircle2, 
  UserCheck, 
  ChevronDown, 
  ChevronUp, 
  UserPlus, 
  Info,
  Calendar,
  CalendarPlus
} from 'lucide-react'

interface ExistingPatient {
  id: string
  uhid: string
  full_name: string
  gender: string
  age?: number
  mobile: string
  created_at?: string
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

export default function PatientNew() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    gender: 'MALE',
    dob: '',
    age: '',
    mobile: '',
    alternate_mobile: '',
    email: '',
    blood_group: '',
    marital_status: '',
    occupation: '',
    photo_url: '',
    address: '',
    city: '',
    state: '',
    district: '',
    pincode: '',
    country: 'India',
    emergency_contact_name: '',
    emergency_contact_relation: '',
    emergency_contact: '',
    emergency_contact_address: '',
    height_cm: '',
    weight_kg: '',
    blood_pressure: '',
    pulse: '',
    sugar: '',
    allergies: '',
    chronic_diseases: '',
    current_medication: '',
    registration_type: 'WALK_IN',
    referred_by: '',
    remarks: '',
    force: false,
  })
  const [error, setError] = useState('')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [duplicates, setDuplicates] = useState<ExistingPatient[]>([])
  const [loading, setLoading] = useState(false)

  // Live returning patient detection states
  const [existingPatients, setExistingPatients] = useState<ExistingPatient[]>([])
  const [isCheckingPatient, setIsCheckingPatient] = useState(false)
  const [hasCheckedMobile, setHasCheckedMobile] = useState(false)
  const [isFamilyMemberOverride, setIsFamilyMemberOverride] = useState(false)
  
  // Clinical vitals collapsible section (doctor/nurse examination)
  const [showMedicalVitals, setShowMedicalVitals] = useState(false)
  const [actionType, setActionType] = useState<'book_opd' | 'save_only'>('book_opd')

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  // Debounced live search for returning patient by 10-digit mobile
  useEffect(() => {
    const cleanMobile = form.mobile.replace(/\D/g, '')
    if (cleanMobile.length >= 10) {
      setIsCheckingPatient(true)
      const timer = setTimeout(async () => {
        try {
          const res = await api.get<{ data: ExistingPatient[] }>('/patients', {
            params: { search: cleanMobile }
          })
          const matches = (res.data.data || []).filter(
            (p) =>
              (p.mobile && p.mobile.replace(/\D/g, '').includes(cleanMobile))
          )
          setExistingPatients(matches)
          setHasCheckedMobile(true)
        } catch {
          // ignore background check failure
        } finally {
          setIsCheckingPatient(false)
        }
      }, 350)
      return () => clearTimeout(timer)
    } else {
      setExistingPatients([])
      setHasCheckedMobile(false)
      setIsFamilyMemberOverride(false)
    }
  }, [form.mobile])

  const onDobChange = (dob: string) => {
    setForm((f) => ({ ...f, dob, age: dob ? calcAge(dob) : f.age }))
  }

  const calcAge = (dob: string) => {
    const b = new Date(dob)
    const now = new Date()
    let years = now.getFullYear() - b.getFullYear()
    if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) years--
    return years >= 0 ? String(years) : ''
  }

  const bmi = () => {
    const h = Number(form.height_cm)
    const w = Number(form.weight_kg)
    if (h > 0 && w > 0) return (w / Math.pow(h / 100, 2)).toFixed(1)
    return ''
  }

  const uploadPhoto = async (file: File) => {
    setPhotoUploading(true)
    setError('')
    try {
      setPhotoPreview(URL.createObjectURL(file))
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post<{ data: { photo_url: string } }>('/upload/patient-photo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      set('photo_url', res.data.data.photo_url)
    } catch (err) {
      setPhotoPreview(null)
      setError(errorMessage(err, 'Photo upload failed'))
    } finally {
      setPhotoUploading(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setDuplicates([])

    if (!form.address.trim()) {
      setError('Address Line is required (मरीज़ का पता दर्ज करना अनिवार्य है)')
      return
    }
    if (!form.city.trim()) {
      setError('City / Village is required (शहर या गाँव दर्ज करना अनिवार्य है)')
      return
    }
    if (!form.state.trim()) {
      setError('State is required (राज्य दर्ज करना अनिवार्य है)')
      return
    }

    setLoading(true)
    try {
      const payload = {
        ...form,
        age: form.age ? Number(form.age) : 0,
        height_cm: form.height_cm ? Number(form.height_cm) : 0,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : 0,
        force: form.force,
      }
      const res = await api.post<{ data: { id: string } }>('/patients', payload)
      window.dispatchEvent(new Event('ahms:data-changed'))
      if (actionType === 'book_opd') {
        navigate(`/admin/appointments/new?patient_id=${res.data.data.id}&patient_name=${encodeURIComponent(form.full_name)}&auto_opd=true`)
      } else {
        navigate(`/admin/patients/${res.data.data.id}`)
      }
    } catch (err) {
      // APIResponse nests the payload under `data`:
      // { success, error, data: { message, existing_patients } }
      const axiosErr = err as { response?: { data?: { error?: string; data?: { message?: string; existing_patients?: ExistingPatient[] } } } }
      setError(axiosErr.response?.data?.data?.message || errorMessage(err, 'Registration failed'))
      if (axiosErr.response?.data?.data?.existing_patients) {
        setDuplicates(axiosErr.response.data.data.existing_patients)
      }
    } finally {
      setLoading(false)
    }
  }

  const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-400 border-l-2 border-primary pl-2.5 mb-4">{children}</h3>
  )

  const Divider = () => <div className="border-t border-border pt-6 mt-6" />

  return (
    <div className="max-w-4xl space-y-6 mx-auto px-2 sm:px-0">
      <PageHeader 
        title="Register Patient" 
        subtitle="Register new patients into the EMR system. Generates unique UHID upon saving." 
      />

      {/* ── RETURNING PATIENT ALERT BANNER (If phone matches existing patient) ── */}
      {existingPatients.length > 0 && !isFamilyMemberOverride && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/95 dark:bg-amber-950/40 dark:border-amber-700/60 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-amber-200/80 dark:border-amber-800/60 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white font-bold text-sm shadow-xs">
                ⚠️
              </span>
              <div>
                <h4 className="text-sm font-bold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                  पुराना मरीज़ मिला (Existing Returning Patient Found)
                </h4>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  इस मोबाइल नंबर से <b>{existingPatients.length}</b> मरीज़ का रिकॉर्ड पहले से मौजूद है। नया UHID बनाने की आवश्यकता नहीं है!
                </p>
              </div>
            </div>
            <span className="self-start sm:self-auto px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-200/90 text-amber-900 dark:bg-amber-900/60 dark:text-amber-300 uppercase tracking-wider">
              RETURNING PATIENT
            </span>
          </div>

          <div className="space-y-2">
            {existingPatients.map((ep) => (
              <div 
                key={ep.id} 
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/50 shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-bold text-sm">
                    {ep.full_name?.charAt(0)?.toUpperCase() || 'P'}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                      {ep.full_name} 
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {ep.uhid}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {ep.gender} {ep.age ? `• ${ep.age} Yrs` : ''} • Mobile: {ep.mobile}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/patients/${ep.id}`)}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    मरीज़ का प्रोफाइल खोलें
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/appointments?patient_id=${ep.id}&patient_name=${encodeURIComponent(ep.full_name)}`)}
                    className="px-3 py-1.5 rounded-lg bg-[#25388c] hover:bg-[#1d2d70] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    OPD पर्ची / Visit बनाएं
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-amber-200/80 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <span className="text-amber-900 dark:text-amber-200 font-medium">
              क्या यह उसी परिवार का कोई <b>दूसरा नया सदस्य</b> (जैसे बेटा/पत्नी/माता-पिता) है?
            </span>
            <button
              type="button"
              onClick={() => {
                setIsFamilyMemberOverride(true)
                set('force', true)
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-200/80 hover:bg-amber-300 dark:bg-amber-900/50 dark:hover:bg-amber-800/50 text-amber-950 dark:text-amber-100 font-bold transition-colors cursor-pointer text-left sm:text-center inline-flex items-center gap-1.5"
            >
              <UserPlus className="h-3.5 w-3.5" />
              हाँ, परिवार के नए सदस्य के लिए नया UHID बनाएं
            </button>
          </div>
        </div>
      )}

      {/* Confirmation indicator when family override is enabled */}
      {isFamilyMemberOverride && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <b>पारिवारिक नया सदस्य मोड सक्रिय:</b> इस मोबाइल नंबर पर नए सदस्य का अलग UHID बनाया जा रहा है (Force duplicate override enabled).
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsFamilyMemberOverride(false)
              set('force', false)
            }}
            className="text-xs text-amber-800 dark:text-amber-300 underline font-semibold cursor-pointer shrink-0 ml-2"
          >
            वापस बदलें
          </button>
        </div>
      )}

      <Card>
        <CardHeader title="New Patient Registration Form" />
        <form onSubmit={submit} className="space-y-6 p-4 sm:p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-750 dark:bg-red-950/20 dark:border-red-900/30 dark:text-red-400 flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {/* Duplicates returned from backend (e.g. name + age match conflict) */}
          {duplicates.length > 0 && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 sm:p-5 text-sm text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 space-y-3">
              <div className="flex items-center gap-2 font-bold text-base text-amber-950 dark:text-amber-100">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                <span>संभावित पुराना रिकॉर्ड मिला (Duplicate Patient Detected)</span>
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                सिस्टम में इस विवरण (मोबाइल या नाम+आयु) से पहले ही मरीज़ दर्ज है। कृपया रिकॉर्ड जांचें:
              </p>
              <ul className="list-inside list-disc space-y-1 font-mono text-xs bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200 dark:border-amber-800">
                {duplicates.map((d) => (
                  <li key={d.id} className="text-slate-800 dark:text-slate-200">
                    <span className="font-bold">{d.full_name}</span> (UHID: {d.uhid}) — Mob: {d.mobile}
                  </li>
                ))}
              </ul>
              <label className="flex items-start gap-3 p-3 rounded-xl bg-amber-100/90 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-amber-400 text-teal-600 focus:ring-teal-500 h-4.5 w-4.5"
                  checked={form.force}
                  onChange={(e) => set('force', e.target.checked)}
                />
                <div className="text-xs">
                  <span className="font-bold text-amber-950 dark:text-amber-100 block">
                    Force Register: यह एक अलग मरीज़ (परिवार का नया सदस्य) है — नया UHID बनाएं
                  </span>
                  <span className="text-amber-800 dark:text-amber-300">
                    (डुप्लीकेट रोक को बाईपास करके नया रजिस्ट्रेशन कन्फर्म करें)
                  </span>
                </div>
              </label>
            </div>
          )}

          {/* 1. Basic Information */}
          <section className="space-y-4">
            <SectionTitle>Basic Information (प्राथमिक विवरण)</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="UHID" hint="Auto-generated unique numeric number on save">
                <Input value="Auto-generated on save (e.g. 2026000001)" disabled className="bg-muted/50 font-mono text-xs" />
              </Field>
              <Field label="Photo Preview & Upload">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="cursor-pointer flex items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-2 text-xs font-semibold text-muted-foreground hover:border-primary hover:text-primary transition-all">
                    <ImageIcon className="h-4 w-4" />
                    {photoUploading ? 'Uploading...' : form.photo_url ? 'Change Photo' : 'Upload Patient Photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={photoUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) uploadPhoto(f)
                      }}
                    />
                  </label>
                  {photoPreview && <img src={photoPreview} alt="patient preview" className="h-11 w-11 rounded-xl object-cover ring-2 ring-primary/20" />}
                </div>
              </Field>
              <Field label="Full Name *">
                <Input value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="e.g. Ramesh Chandra Sharma" required />
              </Field>
              <Field label="Gender *">
                <Select value={form.gender} onChange={(e) => set('gender', e.target.value)}>
                  <option value="MALE">Male (पुरुष)</option>
                  <option value="FEMALE">Female (महिला)</option>
                  <option value="OTHER">Other (अन्य)</option>
                </Select>
              </Field>
              <Field label="Date of Birth (जन्म तिथि)">
                <Input type="date" value={form.dob} onChange={(e) => onDobChange(e.target.value)} />
              </Field>
              <Field label="Age (उम्र)" hint="Auto-calculated from DOB or enter directly">
                <Input type="number" min={0} max={150} value={form.age} onChange={(e) => set('age', e.target.value)} placeholder="e.g. 42" />
              </Field>
              
              {/* Mobile Number with Live New/Returning Patient indicator */}
              <div className="sm:col-span-2 space-y-1.5">
                <Field 
                  label="Mobile Number *" 
                  hint={isCheckingPatient ? 'Checking patient history...' : '10-digit primary mobile number'}
                >
                  <div className="relative">
                    <Input 
                      value={form.mobile} 
                      onChange={(e) => set('mobile', e.target.value)} 
                      placeholder="e.g. 9876543210" 
                      required 
                    />
                    {isCheckingPatient && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#25388c] border-t-transparent" />
                      </div>
                    )}
                  </div>
                </Field>

                {/* Feedback badge under mobile */}
                {hasCheckedMobile && !isCheckingPatient && (
                  <div>
                    {existingPatients.length === 0 ? (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>✓ नया मरीज़ (New Patient): इस मोबाइल नंबर पर कोई पुराना रिकॉर्ड नहीं है।</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 font-bold">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <span>पुराना रिकॉर्ड मिला: {existingPatients.length} मरीज़ पहले से दर्ज हैं (ऊपर विवरण देखें)।</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <Field label="Alternate Mobile">
                <Input value={form.alternate_mobile} onChange={(e) => set('alternate_mobile', e.target.value)} placeholder="Optional secondary number" />
              </Field>
              <Field label="Email Address">
                <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="patient@example.com" />
              </Field>
              <Field label="Blood Group">
                <Select value={form.blood_group} onChange={(e) => set('blood_group', e.target.value)}>
                  <option value="">Select Blood Group</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Marital Status">
                <Select value={form.marital_status} onChange={(e) => set('marital_status', e.target.value)}>
                  <option value="">Select Marital Status</option>
                  <option value="MARRIED">Married</option>
                  <option value="UNMARRIED">Unmarried</option>
                  <option value="DIVORCED">Divorced</option>
                  <option value="WIDOWED">Widowed</option>
                </Select>
              </Field>
            </div>
          </section>

          {/* 2. Address Details (Mandatory) */}
          <Divider />
          <section className="space-y-4">
            <SectionTitle>Address Details (पता) *</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Address Line *" hint="मरीज़ का मकान नं., गली, मोहल्ला / कॉलोनी दर्ज करें">
                  <Textarea 
                    value={form.address} 
                    onChange={(e) => set('address', e.target.value)} 
                    rows={2} 
                    placeholder="House no., street, landmark, locality" 
                    required 
                  />
                </Field>
              </div>
              <Field label="City / Village *">
                <Input 
                  value={form.city} 
                  onChange={(e) => set('city', e.target.value)} 
                  placeholder="e.g. Durg, Bhilai, Raipur, Haridwar" 
                  required 
                />
              </Field>
              <Field label="State *">
                <Input 
                  value={form.state} 
                  onChange={(e) => set('state', e.target.value)} 
                  placeholder="e.g. Chhattisgarh, Uttarakhand, MP" 
                  required 
                />
              </Field>
              <Field label="District (ज़िला)">
                <Input value={form.district} onChange={(e) => set('district', e.target.value)} placeholder="e.g. Durg, Haridwar" />
              </Field>
              <Field label="Pincode (पिनकोड)">
                <Input value={form.pincode} onChange={(e) => set('pincode', e.target.value)} placeholder="e.g. 490006, 249401" />
              </Field>
              <Field label="Country">
                <Input value={form.country} onChange={(e) => set('country', e.target.value)} />
              </Field>
            </div>
          </section>

          {/* 3. Emergency Contact */}
          <Divider />
          <section className="space-y-4">
            <SectionTitle>Emergency Contact (आपातकालीन संपर्क)</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contact Person Name">
                <Input value={form.emergency_contact_name} onChange={(e) => set('emergency_contact_name', e.target.value)} placeholder="Relative / guardian name" />
              </Field>
              <Field label="Relation">
                <Input value={form.emergency_contact_relation} onChange={(e) => set('emergency_contact_relation', e.target.value)} placeholder="e.g. Father, Spouse, Brother" />
              </Field>
              <Field label="Mobile Number">
                <Input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} placeholder="10-digit emergency number" />
              </Field>
              <Field label="Address">
                <Input value={form.emergency_contact_address} onChange={(e) => set('emergency_contact_address', e.target.value)} placeholder="Optional contact address" />
              </Field>
            </div>
          </section>

          {/* 4. Registration Details (Referred By is ONLY shown if Referral is selected) */}
          <Divider />
          <section className="space-y-4">
            <SectionTitle>Registration Details (पंजीकरण विवरण)</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration Type *">
                <Select 
                  value={form.registration_type} 
                  onChange={(e) => {
                    const val = e.target.value
                    setForm((f) => ({
                      ...f,
                      registration_type: val,
                      referred_by: val === 'REFERRAL' ? f.referred_by : ''
                    }))
                  }}
                >
                  <option value="WALK_IN">Walk-in (स्वयं आया / Direct Visit)</option>
                  <option value="ONLINE">Online (वेबसाइट / मोबाइल ऐप)</option>
                  <option value="REFERRAL">Referral (अन्य डॉक्टर / अस्पताल से रेफरल)</option>
                  <option value="CAMP">Health Camp (स्वास्थ्य शिविर)</option>
                </Select>
              </Field>

              {/* Referred By: Rendered ONLY if registration_type is REFERRAL */}
              {form.registration_type === 'REFERRAL' ? (
                <Field label="Referred By *" hint="डॉक्टर, अस्पताल या संस्था का नाम">
                  <Input 
                    value={form.referred_by} 
                    onChange={(e) => set('referred_by', e.target.value)} 
                    placeholder="e.g. Dr. R.K. Sharma / City Hospital" 
                    required={form.registration_type === 'REFERRAL'}
                  />
                </Field>
              ) : (
                <div className="hidden sm:block" />
              )}

              <div className="sm:col-span-2">
                <Field label="Remarks (टिप्पणी)">
                  <Textarea value={form.remarks} onChange={(e) => set('remarks', e.target.value)} rows={2} placeholder="Optional notes about patient" />
                </Field>
              </div>
            </div>
          </section>

          {/* 5. Medical Information & Vitals (Collapsible Optional Section for Doctor/Triage) */}
          <Divider />
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-teal-850 dark:text-teal-400 border-l-2 border-primary pl-2.5">
                    Medical Information & Vitals
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                    Optional (ऐच्छिक)
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 pl-3">
                  डॉक्टर/नर्स द्वारा OPD Consultation के दौरान नाड़ी व शारीरिक जांच कर भरा जाता है। रिसेप्शन पर इसे खाली छोड़ सकते हैं।
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowMedicalVitals(!showMedicalVitals)}
                className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                {showMedicalVitals ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>विवरण छुपाएं (Hide Vitals)</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>+ टेस्ट/वाइटल्स दर्ज करें (Optional)</span>
                  </>
                )}
              </button>
            </div>

            {showMedicalVitals && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-4">
                <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" />
                  <span>
                    नोट: यदि मरीज़ के पास पहले से कोई पुरानी मेडिकल पर्ची या टेस्ट रिपोर्ट है, तभी ये जानकारी भरें। अन्यथा डॉक्टर ओपीडी में नाड़ी/अष्टविध परीक्षा करते समय इसे स्वयं दर्ज करेंगे।
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Height (cm)">
                    <Input type="number" min={30} max={250} value={form.height_cm} onChange={(e) => set('height_cm', e.target.value)} placeholder="e.g. 170" />
                  </Field>
                  <Field label="Weight (kg)">
                    <Input type="number" min={1} max={300} value={form.weight_kg} onChange={(e) => set('weight_kg', e.target.value)} placeholder="e.g. 68" />
                  </Field>
                  <Field label="BMI" hint="Calculated automatically">
                    <Input value={bmi()} disabled className="bg-muted/50 font-semibold" placeholder="Calculated from Ht & Wt" />
                  </Field>
                  <Field label="Blood Pressure (रक्तचाप)">
                    <Input value={form.blood_pressure} onChange={(e) => set('blood_pressure', e.target.value)} placeholder="e.g. 120/80" />
                  </Field>
                  <Field label="Pulse Rate (नाड़ी गति)">
                    <Input value={form.pulse} onChange={(e) => set('pulse', e.target.value)} placeholder="e.g. 72 bpm" />
                  </Field>
                  <Field label="Blood Sugar (शुगर)">
                    <Input value={form.sugar} onChange={(e) => set('sugar', e.target.value)} placeholder="e.g. Fasting 90 / PP 140" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Allergies (एलर्जी)">
                      <Textarea value={form.allergies} onChange={(e) => set('allergies', e.target.value)} placeholder="e.g. Penicillin, Dust, Specific herbs" rows={2} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Chronic Diseases (पुरानी बीमारियां)">
                      <Textarea value={form.chronic_diseases} onChange={(e) => set('chronic_diseases', e.target.value)} placeholder="e.g. Sandhivata, Diabetes, Hypertension" rows={2} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Current Medication (वर्तमान दवाइयां)">
                      <Textarea value={form.current_medication} onChange={(e) => set('current_medication', e.target.value)} placeholder="e.g. Allopathic or Ayurvedic medicines currently taken" rows={2} />
                    </Field>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Action Buttons: Responsive for Mobile/Tablet */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 border-t border-border pt-6">
            <Button 
              type="button" 
              variant="secondary" 
              onClick={() => navigate('/admin/patients')}
              className="w-full sm:w-auto cursor-pointer"
            >
              Cancel (रद्द करें)
            </Button>
            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
              <Button 
                type="submit" 
                variant="outline"
                disabled={loading || photoUploading} 
                onClick={() => setActionType('save_only')}
                className="w-full sm:w-auto text-xs cursor-pointer"
              >
                {loading && actionType === 'save_only' ? 'सेव हो रहा है...' : 'सिर्फ मरीज़ सेव करें (Save Only)'}
              </Button>
              <Button 
                type="submit" 
                disabled={loading || photoUploading} 
                onClick={() => setActionType('book_opd')}
                className="w-full sm:w-auto shadow-sm bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" />
                {loading && actionType === 'book_opd' ? 'पंजीकरण हो रहा है...' : 'पंजीकरण करें एवं OPD अपॉइंटमेंट बुक करें'}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  )
}
