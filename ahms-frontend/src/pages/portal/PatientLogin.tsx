import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { portalApi, saveAuth, errorMessage } from '../../lib/api'
import { SEO } from '../../components/SEO'
import { PageHero, Section } from '../../design-system/Layout'
import { ShieldCheck, CalendarHeart, Activity } from 'lucide-react'
import { motion } from 'framer-motion'
import { fadeUp } from '../../design-system/animations'

interface PortalLoginData {
  access_token: string
  refresh_token: string
  expires_in_seconds: number
  user: {
    id: string
    full_name: string
    email: string
    mobile: string
    role_name: string
    permissions: string[]
  }
}

export default function PatientLogin() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'signin' | 'activate'>('signin')
  const [uhid, setUhid] = useState('')
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const url = mode === 'activate' ? '/portal/activate' : '/portal/login'
      if (mode === 'activate' && password !== confirm) {
        setError('Passwords do not match.')
        setLoading(false)
        return
      }
      const res = await portalApi.post<{ data: PortalLoginData }>(url, { uhid, mobile, password })
      const d = res.data.data
      saveAuth(
        {
          access_token: d.access_token,
          refresh_token: d.refresh_token,
          expires_in_seconds: d.expires_in_seconds,
          user: {
            id: d.user.id,
            full_name: d.user.full_name,
            email: d.user.email,
            mobile: d.user.mobile,
            role_name: d.user.role_name,
            permissions: d.user.permissions ?? [],
          },
        },
        true,
      )
      navigate('/portal')
    } catch (err) {
      const msg = (err as any)?.response?.data?.error || errorMessage(err, mode === 'activate' ? 'Activation failed. Check your UHID and mobile.' : 'Login failed. Check your UHID, mobile and password.')
      const status = (err as any)?.response?.status
      if (mode === 'signin' && status === 403) {
        setMode('activate')
        setError('This portal account has not been activated yet — set a password below to get started.')
        setLoading(false)
        return
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_DEMO_PORTAL === 'true'

  return (
    <>
      <SEO title="Patient Portal Login | Maitri Ayurveda" description="Login to access your medical records, prescriptions, and book appointments." />
      
      <PageHero 
        title="Patient Portal" 
        subtitle="Access your consultation records, personalized diet plans, and panchakarma schedules in one secure place."
      />

      <Section bg="ivory">
        <div className="grid lg:grid-cols-5 gap-12 items-center">
          
          {/* Left Side: Features */}
          <div className="lg:col-span-2 space-y-8">
            <h2 className="text-3xl font-bold text-emerald-950 mb-6 leading-tight" style={{ fontFamily: "'Poppins', sans-serif" }}>
              Your health journey,<br />
              <span className="text-teal-600">managed beautifully.</span>
            </h2>
            
            <div className="space-y-6">
              {[
                { icon: ShieldCheck, title: 'Secure Health Records', desc: 'View prescriptions and test reports anytime.' },
                { icon: CalendarHeart, title: 'Easy Appointments', desc: 'Book and manage follow-ups seamlessly.' },
                { icon: Activity, title: 'Treatment Tracking', desc: 'Monitor your holistic wellness progress.' },
              ].map((feature, i) => (
                <motion.div 
                  key={i} 
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  variants={fadeUp}
                  className="flex items-start gap-4"
                >
                  <div className="h-12 w-12 rounded-xl bg-teal-50 flex items-center justify-center shrink-0 border border-teal-100">
                    <feature.icon className="h-6 w-6 text-teal-700" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-emerald-950 text-lg">{feature.title}</h3>
                    <p className="text-sm text-emerald-700/80 mt-1">{feature.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Right Side: Login Form */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-3"
          >
            <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12 shadow-xl shadow-teal-900/5 border border-teal-50 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-teal-50 rounded-full opacity-50 -translate-y-1/2 translate-x-1/3" />
              
              <div className="relative z-10">
                <div className="mb-8">
                  <h2 className="text-2xl font-bold text-emerald-950 mb-2" style={{ fontFamily: "'Poppins', sans-serif" }}>
                    {mode === 'signin' ? 'Welcome Back' : 'Set Your Passwords'}
                  </h2>
                  <p className="text-sm text-emerald-700/70">
                    {mode === 'signin' ? 'UHID, registered mobile and your portal password' : 'First-time sign-in: choose a password for your portal account'}
                  </p>
                </div>

                {SHOW_DEMO && (
                  <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3">
                    <div className="text-xs text-emerald-800">
                      <p className="font-semibold">Demo patient account</p>
                      <p className="mt-0.5">
                        UHID <span className="font-mono font-semibold">2026000094</span> · Mobile{' '}
                        <span className="font-mono font-semibold">9876500012</span>
                      </p>
                      <p className="mt-0.5">First activation: use UHID + mobile + a password of your choice (8+ chars).</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('activate')
                        setUhid('2026000094')
                        setMobile('9876500012')
                        setPassword('')
                        setConfirm('')
                      }}
                      className="shrink-0 rounded-lg bg-teal-700 px-3 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-teal-800 cursor-pointer"
                    >
                      Activate
                    </button>
                  </div>
                )}

                <form onSubmit={submit} className="space-y-5">
                  {error && (
                    <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 text-center">
                      {error}
                    </div>
                  )}
                  
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-emerald-900 ml-1">UHID Number</label>
                    <input 
                      value={uhid} 
                      onChange={(e) => setUhid(e.target.value)} 
                      placeholder="e.g. 2026000001" 
                      required 
                      className="w-full h-12 bg-white border border-emerald-200 rounded-xl px-4 text-emerald-950 placeholder:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-teal-600/50 focus:border-teal-600 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-emerald-900 ml-1">Registered Mobile</label>
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="Enter 10-digit number"
                      required
                      className="w-full h-12 bg-white border border-emerald-200 rounded-xl px-4 text-emerald-950 placeholder:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-teal-600/50 focus:border-teal-600 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-emerald-900 ml-1">
                      {mode === 'signin' ? 'Portal Password' : 'New Password'}
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters, letter + digit"
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      className="w-full h-12 bg-white border border-emerald-200 rounded-xl px-4 text-emerald-950 placeholder:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-teal-600/50 focus:border-teal-600 transition-all"
                    />
                  </div>

                  {mode === 'activate' && (
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-emerald-900 ml-1">Confirm Password</label>
                      <input
                        type="password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        placeholder="Re-enter the new password"
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        className="w-full h-12 bg-white border border-emerald-200 rounded-xl px-4 text-emerald-950 placeholder:text-emerald-300 focus:outline-none focus:ring-2 focus:ring-teal-600/50 focus:border-teal-600 transition-all"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 mt-4 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-semibold shadow-md shadow-teal-900/10 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    {loading ? (
                      <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      mode === 'signin' ? 'Access My Portal' : 'Set Password & Sign In'
                    )}
                  </button>

                  <div className="text-center text-xs">
                    {mode === 'signin' ? (
                      <button type="button" onClick={() => { setMode('activate'); setError('') }} className="text-teal-700 hover:text-teal-900 transition-colors font-semibold">
                        First time here? Set your portal password
                      </button>
                    ) : (
                      <button type="button" onClick={() => { setMode('signin'); setError('') }} className="text-teal-700 hover:text-teal-900 transition-colors font-semibold">
                        Already set a password? Sign in
                      </button>
                    )}
                  </div>
                </form>

                <div className="mt-8 pt-6 border-t border-emerald-50 text-center">
                  <p className="text-xs text-emerald-600/70 mb-2">
                    Don't know your UHID? Contact reception.
                  </p>
                  <Link to="/" className="text-sm font-medium text-teal-700 hover:text-teal-800 transition-colors">
                    &larr; Back to hospital website
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>

        </div>
      </Section>
    </>
  )
}
