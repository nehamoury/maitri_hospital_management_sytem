import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { landingForRole } from '../../lib/roleRoutes'
import { errorMessage, getPortalUser } from '../../lib/api'
import { Button, Input, Field } from '../../components/ui'
import { KeyRound, ShieldAlert, UserRound } from 'lucide-react'

export default function AdminLogin() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const loggedInUser = await login(email, password)
      // Send every role straight to the workspace assigned to it.
      navigate(landingForRole(loggedInUser.role_name).path, { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Login failed'))
    } finally {
      setLoading(false)
    }
  }

  // Demo credentials are shown ONLY on the Vite dev server, or when the
  // production build is explicitly compiled with VITE_DEMO_LOGIN=true.
  // They are never present in a standard production bundle (import.meta.env.DEV === false).
  const SHOW_DEMO_LOGINS = import.meta.env.DEV || import.meta.env.VITE_DEMO_LOGIN === 'true'

  // Ready-to-use demo accounts. Staff password is the same for every role so
  // testing a new workspace is a single click.
  const DEMO_PASSWORD = 'Demo@12345'
  const testAccounts = [
    { role: 'Super Admin', email: 'admin@ahms.local', pass: 'ChangeMe123!' },
    { role: 'Hospital Admin', email: 'hadmin.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Receptionist', email: 'demo.reception@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Doctor', email: 'doctor.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Panchakarma Doctor', email: 'pkdoctor.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Pharmacist', email: 'pharmacist.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Billing / Accounts', email: 'billing.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Nurse', email: 'nurse.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Ward Staff', email: 'wardstaff.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Therapist', email: 'therapist.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Lab Staff', email: 'lab.demo@ahms.local', pass: DEMO_PASSWORD },
    { role: 'Diet / Kitchen', email: 'diet.demo@ahms.local', pass: DEMO_PASSWORD },
  ]

  // Shown so operators know where each staff role will land after sign-in.
  // Derived from the central map so it can never drift out of sync.
  const landingRoles = [
    'HOSPITAL_ADMIN',
    'RECEPTIONIST',
    'DOCTOR',
    'PANCHAKARMA_DOCTOR',
    'PHARMACIST',
    'BILLING_ACCOUNTS',
    'NURSE',
    'WARD_STAFF',
    'THERAPIST',
    'LAB_STAFF',
    'DIET_KITCHEN',
  ]
  const roleLandings = landingRoles.map((role) => landingForRole(role))

  const handleQuickLogin = (testEmail: string, testPass: string) => {
    setEmail(testEmail)
    setPassword(testPass)
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-3.5 sm:px-4 py-6 sm:py-8 space-y-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 sm:p-8 shadow-md">
        <div className="flex items-center gap-2">
          <div className="bg-primary/10 text-primary p-2 rounded-xl border border-primary/20">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-foreground">AHMS Admin</h1>
            <p className="text-xs text-muted-foreground">Ayurvedic Hospital Management System</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:border-red-900/30 dark:text-red-400 flex items-start gap-2">
              <ShieldAlert className="h-4.5 w-4.5 text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          <Field label="Email Address or Mobile Number">
            <Input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@maitriayurveda.in or 9039700801"
              autoComplete="username"
              required
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </Field>
          <Button type="submit" className="w-full shadow-sm mt-2" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        {/* Quick Demo Logins Section (dev/explicit build-time opt-in only) */}
        {SHOW_DEMO_LOGINS && (
        <div className="mt-6 pt-5 border-t border-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Quick Demo Login Profiles</p>
            <span className="text-[10px] text-muted-foreground">role-wise</span>
          </div>
          <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1">
            {testAccounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => handleQuickLogin(acc.email, acc.pass)}
                className="text-[11px] font-semibold text-foreground bg-muted/40 border border-border rounded-xl p-2 text-left hover:bg-muted/80 hover:border-primary/30 transition-all cursor-pointer"
              >
                <div className="text-primary font-bold truncate">{acc.role}</div>
                <div className="text-muted-foreground text-[10px] truncate">{acc.email}</div>
                <div className="text-slate-400 text-[10px] truncate mt-0.5 font-mono">pwd: {acc.pass}</div>
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Role-wise landing pages</p>
            <div className="mt-2 space-y-1.5">
              {roleLandings.map((item) => (
                <div key={item.path + item.label} className="flex items-center justify-between gap-3 text-[11px]">
                  <span className="font-semibold text-foreground">{item.shortLabel}</span>
                  <span className="text-muted-foreground">→ {item.label}</span>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[10px] leading-relaxed text-muted-foreground">
              Staff sign in with their own email and password. Patients continue from the button below.
            </p>
          </div>

          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="text-[10px] font-bold text-primary uppercase tracking-wider">Demo Patient</p>
            <p className="mt-1 text-[11px] text-foreground">
              UHID <span className="font-mono font-semibold">2026000094</span> · Mobile{' '}
              <span className="font-mono font-semibold">9876500012</span>
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Patients sign in securely via the button below.
            </p>
          </div>
        </div>
        )}

        <button
          type="button"
          onClick={() => navigate(getPortalUser() ? '/portal' : '/portal/login')}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-xs font-bold text-primary transition-colors hover:bg-primary/10 cursor-pointer"
        >
          <UserRound className="h-4 w-4" />
          Patient? Go to Patient Personal Home
        </button>
      </div>
    </div>
  )
}
