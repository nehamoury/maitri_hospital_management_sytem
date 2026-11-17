/**
 * Central role → landing-page mapping.
 *
 * Every signed-in user is sent to the workspace that belongs to their role.
 * Keep this file as the single source of truth so the login redirect, the
 * `/admin` index redirect and the sidebar "home" item never drift apart.
 */

export interface RoleLanding {
  /** Route the role lands on after login. */
  path: string
  /** Label used for the role's home item in the sidebar. */
  label: string
  /** Short label used in compact UI (badges, cards). */
  shortLabel: string
}

const ADMIN_ROLES = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'ADMIN']

const ROLE_LANDINGS: Record<string, RoleLanding> = {
  SUPER_ADMIN: { path: '/admin/dashboard', label: 'System Control', shortLabel: 'Executive' },
  HOSPITAL_ADMIN: { path: '/admin/dashboard', label: 'Hospital Dashboard', shortLabel: 'Admin' },
  ADMIN: { path: '/admin/dashboard', label: 'Hospital Dashboard', shortLabel: 'Admin' },

  RECEPTIONIST: { path: '/admin/reception/dashboard', label: 'Reception Dashboard', shortLabel: 'Reception' },
  DOCTOR: { path: '/admin/doctor/dashboard', label: 'Doctor Dashboard', shortLabel: 'Doctor' },
  PANCHAKARMA_DOCTOR: { path: '/admin/doctor/dashboard', label: 'Panchakarma Dashboard', shortLabel: 'Panchakarma' },
  PHARMACIST: { path: '/admin/pharmacy/dashboard', label: 'Pharmacy Dashboard', shortLabel: 'Pharmacy' },
  BILLING_ACCOUNTS: { path: '/admin/billing/dashboard', label: 'Billing Dashboard', shortLabel: 'Billing' },
  NURSE: { path: '/admin/nurse/dashboard', label: 'Nursing Dashboard', shortLabel: 'Nursing' },
  WARD_STAFF: { path: '/admin/dashboard', label: 'Ward Dashboard', shortLabel: 'Wards' },
  THERAPIST: { path: '/admin/dashboard', label: 'Therapist Dashboard', shortLabel: 'Therapy' },
  DIET_KITCHEN: { path: '/admin/dashboard', label: 'Kitchen Dashboard', shortLabel: 'Kitchen' },
  LAB_STAFF: { path: '/admin/lab/dashboard', label: 'Lab Dashboard', shortLabel: 'Laboratory' },

  PATIENT: { path: '/portal', label: 'My Health Home', shortLabel: 'Patient' },
}

const FALLBACK_LANDING: RoleLanding = {
  path: '/admin',
  label: 'Dashboard',
  shortLabel: 'Dashboard',
}

export function isAdminRole(role?: string | null): boolean {
  return Boolean(role && ADMIN_ROLES.includes(role))
}

export function landingForRole(role?: string | null): RoleLanding {
  return (role && ROLE_LANDINGS[role]) || FALLBACK_LANDING
}

export function landingPathForRole(role?: string | null): string {
  return landingForRole(role).path
}
