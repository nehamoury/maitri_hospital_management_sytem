/* oxlint-disable react/only-export-components -- provider, hook and gate share one contract */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { api, portalApi } from './api'
import { useAuth } from './auth'
import { Button, Spinner } from '../components/ui'

export const PAGE_KEYS = {
  dashboard: 'dashboard',
  patients: 'patients',
  appointments: 'appointments',
  opd: 'opd',
  tokenBoard: 'token_board',
  consultations: 'consultations',
  prescriptions: 'prescriptions',
  referrals: 'referrals',
  treatmentPlans: 'treatment_plans',
  treatmentSessions: 'treatment_sessions',
  progressNotes: 'progress_notes',
  ipd: 'ipd_admissions',
  wards: 'wards_beds',
  laboratory: 'laboratory',
  pharmacy: 'pharmacy',
  diet: 'diet_kitchen',
  billing: 'billing',
  reports: 'reports',
  doctors: 'doctors',
  departments: 'departments',
  staffUsers: 'staff_users',
  roles: 'roles_permissions',
  auditLogs: 'audit_logs',
  patientPortal: 'patient_portal',
  onlineBooking: 'online_booking',
} as const

export type PageKey = (typeof PAGE_KEYS)[keyof typeof PAGE_KEYS]

type VisibilityState = {
  pages: Partial<Record<PageKey, boolean>>
  loading: boolean
  error: string
  isEnabled: (key?: PageKey) => boolean
  refresh: () => Promise<void>
}

const PageVisibilityContext = createContext<VisibilityState | null>(null)

export function PageVisibilityProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const location = useLocation()
  const [pages, setPages] = useState<Partial<Record<PageKey, boolean>>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const isStaff = !!user?.role_name && user.role_name !== 'PATIENT'
      const client = isStaff ? api : portalApi
      const response = await client.get<{ data: { pages: Record<string, boolean> } }>('/page-settings/enabled')
      setPages(response.data.data?.pages ?? {})
    } catch {
      setPages({})
      setError('Page availability could not be verified. Please refresh or contact an administrator.')
    } finally {
      setLoading(false)
    }
  }, [user?.role_name])

  // Location is included so portal login (which stores a separate token and
  // navigates without mutating staff auth state) refreshes on route change.
  useEffect(() => {
    void refresh()
  }, [refresh, location.pathname])

  const value = useMemo<VisibilityState>(() => ({
    pages,
    loading,
    error,
    isEnabled: (key?: PageKey) => !key || pages[key] === true,
    refresh,
  }), [pages, loading, error, refresh])

  return <PageVisibilityContext.Provider value={value}>{children}</PageVisibilityContext.Provider>
}

export function usePageVisibility() {
  const context = useContext(PageVisibilityContext)
  if (!context) throw new Error('usePageVisibility must be used inside PageVisibilityProvider')
  return context
}

// Module-level cache so list-style surfaces (doctor cards) do not fire one
// request per instance. Fail-open keeps the public site usable if the API is
// unreachable, matching the Navbar/Hero/Footer behavior.
let onlineBookingCache: boolean | null = null
let onlineBookingRequest: Promise<boolean> | null = null

function fetchOnlineBookingEnabled(): Promise<boolean> {
  if (onlineBookingCache !== null) return Promise.resolve(onlineBookingCache)
  onlineBookingRequest ??= api
    .get<{ data: { pages: Record<string, boolean> } }>('/page-settings/enabled')
    .then((res) => {
      onlineBookingCache = res.data.data?.pages?.online_booking !== false
      return onlineBookingCache
    })
    .catch(() => {
      onlineBookingCache = true
      return true
    })
  return onlineBookingRequest
}

export function useOnlineBookingEnabled() {
  const [enabled, setEnabled] = useState(onlineBookingCache ?? true)
  useEffect(() => {
    let cancelled = false
    void fetchOnlineBookingEnabled().then((value) => {
      if (!cancelled) setEnabled(value)
    })
    return () => { cancelled = true }
  }, [])
  return enabled
}

export function PageVisibilityGate({ pageKey, children }: { pageKey: PageKey; children: ReactNode }) {
  const { loading, error, isEnabled, refresh } = usePageVisibility()
  if (loading) return <Spinner label="Checking page availability..." />
  if (!isEnabled(pageKey)) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-3xl dark:bg-amber-950/40">🔒</div>
        <h1 className="mt-5 text-2xl font-bold text-foreground">Module Temporarily Inactive</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {error || 'This hospital module is currently inactive or restricted by system administration. Please contact your system administrator or developer for license renewal and activation.'}
        </p>
        {error && <Button variant="secondary" className="mt-5" onClick={() => void refresh()}>Try again</Button>}
      </div>
    )
  }
  return <>{children}</>
}
