import { syncNotificationsFromBackend, getStoredNotifications, pushRealtimeNotification } from '../lib/notifications'
import { NavLink, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../lib/auth'
import { useCan } from '../lib/can'
import { isAdminRole, landingForRole } from '../lib/roleRoutes'
import { usePageVisibility } from '../lib/pageVisibility'
import { api } from '../lib/api'
import {
  LayoutDashboard, Users, Calendar, Stethoscope, ArrowLeftRight,
  Pill, Receipt, UserCog, Building2, FileText, Search, Bell, LogOut,
  Menu, X, ChevronRight, ChevronDown, Settings, User as UserIcon,
  Leaf, Activity, ShieldCheck, MonitorPlay, BedDouble, Hospital,
  FlaskConical, ChefHat, ClipboardList
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { ThemeToggle } from './ThemeToggle'
import ForceChangePassword from './ForceChangePassword'
import { toast } from 'sonner'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from './ui/tooltip'
import maitriLogo from '../assets/maitri-logo.png'

// ─── Hospital Logo Icon (Maitri College & Hospital Emblem) ────
export function HospitalLogoIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
      <img
        src={maitriLogo}
        alt="Maitri Hospital Logo"
        className="w-full h-full object-contain drop-shadow-xs"
      />
    </div>
  )
}

// ─── Navigation Config ──────────────────────────────────────────────
export interface NavSubItem {
  to: string
  label: string
  perm?: string
  /** Optional role deny-list: these roles never see the entry. */
  hideForRoles?: string[]
}

export interface NavMainItem {
  to: string
  label: string
  icon: any
  end?: boolean
  perm?: string
  anyPerms?: string[]
  /** Optional role allow-list: when set, only these roles see the entry. */
  roles?: string[]
  /** Optional role deny-list: these roles never see the entry even if they
   *  technically hold the permission. Used to keep the pharmacist sidebar
   *  pharmacy-only. */
  hideForRoles?: string[]
  pageKey?: string
  children?: NavSubItem[]
}

export interface NavSection {
  label: string
  items: NavMainItem[]
}

const navSections: NavSection[] = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: 'dashboard.view', pageKey: 'dashboard' },
    ],
  },
  {
    label: 'Clinical',
    items: [
      {
        to: '/admin/patients',
        label: 'Patients',
        icon: Users,
        perm: 'patient.view', pageKey: 'patients',
        children: [
          { to: '/admin/patients', label: 'All Patients' },
          { to: '/admin/patients/new', label: 'Add Patient', perm: 'patient.create' },
          { to: '/admin/patients?mode=edit', label: 'Edit Patient', perm: 'patient.update' },
          { to: '/admin/patients?tab=records', label: 'Patient Records' },
          { to: '/admin/patients?tab=profile', label: 'Patient Profile' },
          { to: '/admin/patients?tab=journey', label: 'Patient Journey' },
        ],
      },
      {
        to: '/admin/appointments',
        label: 'Appointments',
        icon: Calendar,
        perm: 'appointment.view', pageKey: 'appointments',
        hideForRoles: ['PHARMACIST'],
        children: [
          { to: '/admin/appointments', label: 'Appointments' },
          { to: '/admin/appointments/new', label: 'New Appointment', perm: 'appointment.create' },
          { to: '/admin/queue-management', label: 'Queue Management', perm: 'encounter.view', hideForRoles: ['PHARMACIST', 'DIET_KITCHEN'] },
          { to: '/admin/appointments?tab=calendar', label: 'Calendar' },
          { to: '/admin/appointments?tab=kanban', label: 'Kanban View' },
          { to: '/admin/appointments?tab=requests', label: 'Appointment Requests' },
        ],
      },
      { to: '/admin/queue-management', label: 'Queue Management', icon: MonitorPlay, perm: 'encounter.view', pageKey: 'token_board', hideForRoles: ['PHARMACIST', 'DIET_KITCHEN'] },
      { to: '/admin/prescriptions', label: 'Prescriptions', icon: FileText, perm: 'prescription.view', roles: ['RECEPTIONIST'], pageKey: 'prescriptions' },
    ],
  },
  {
    label: 'OPD & IPD Care',
    items: [
      { to: '/admin/encounters', label: 'OPD', icon: Stethoscope, perm: 'encounter.view', pageKey: 'opd', hideForRoles: ['PHARMACIST'] },
      { to: '/admin/admissions', label: 'IPD Admissions', icon: BedDouble, perm: 'admission.view' },
      { to: '/admin/wards', label: 'Wards & Beds', icon: Hospital, perm: 'ward.view' },
      { to: '/admin/referrals', label: 'Referrals', icon: ArrowLeftRight, perm: 'referral.view' },
    ],
  },
  {
    label: 'Treatment & Diet',
    items: [
      { to: '/admin/treatment-plans', label: 'Treatment Plans', icon: Leaf, perm: 'treatment.view', pageKey: 'treatment_plans' },
      { to: '/admin/diet', label: 'Diet & Kitchen', icon: ChefHat, perm: 'diet.manage', pageKey: 'diet_kitchen' },
    ],
  },
  {
    label: 'Physiotherapy',
    items: [
      { to: '/admin/treatment-sessions', label: 'PT Sessions', icon: Activity, perm: 'treatment.session', pageKey: 'treatment_sessions' },
      { to: '/admin/progress-notes', label: 'Progress Notes', icon: ClipboardList, perm: 'treatment.view', pageKey: 'progress_notes' },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        to: '/admin/lab',
        label: 'Laboratory',
        icon: FlaskConical,
        perm: 'lab.view', pageKey: 'laboratory',
        children: [
          { to: '/admin/lab?tab=catalog', label: 'Test Catalog' },
          { to: '/admin/lab?tab=requests', label: 'Test Requests' },
          { to: '/admin/lab?tab=collection', label: 'Sample Collection' },
          { to: '/admin/lab?tab=assignment', label: 'Technician Assignment' },
          { to: '/admin/lab?tab=results', label: 'Result Entry' },
          { to: '/admin/lab?tab=reports', label: 'Lab Reports' },
        ],
      },
      {
        to: '/admin/pharmacy?tab=dispensing',
        label: 'Medicine Dispensing',
        icon: Pill,
        perm: 'pharmacy.dispense',
        pageKey: 'pharmacy',
      },
      {
        to: '/admin/pharmacy',
        label: 'Pharmacy',
        icon: Pill,
        perm: 'pharmacy.view',
        pageKey: 'pharmacy',
        children: [
          { to: '/admin/pharmacy/dashboard', label: 'Pharmacy Dashboard' },
          { to: '/admin/pharmacy?tab=inventory', label: 'Inventory & Stock' },
          { to: '/admin/pharmacy?tab=alerts', label: 'Stock & Expiry Alerts' },
          { to: '/admin/pharmacy?tab=purchasing', label: 'Purchasing' },
          { to: '/admin/pharmacy?tab=suppliers', label: 'Suppliers' },
          { to: '/admin/pharmacy?tab=billing', label: 'Pharmacy Billing', perm: 'billing.view' },
          { to: '/admin/pharmacy?tab=ipd', label: 'IPD Medication Orders', perm: 'ipd.medication.view' },
        ],
      },
      { to: '/admin/billing', label: 'Billing', icon: Receipt, perm: 'billing.view', hideForRoles: ['PHARMACIST'] },
      {
        to: '/admin/reports',
        label: 'Reports',
        icon: FileText,
        perm: 'reports.view',
        pageKey: 'reports',
        children: [
          { to: '/admin/reports/summary', label: 'Summary Overview', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/department-distribution', label: 'Department Distribution', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/revenue', label: 'Revenue Trends', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/pharmacy-dispensing', label: 'Pharmacy Dispensing' },
          { to: '/admin/reports/pharmacy-stock', label: 'Pharmacy Stock Ledger' },
          { to: '/admin/reports/doctors', label: 'Practitioner Performance', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/patients', label: 'Patient Demographics', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/panchakarma', label: 'Panchakarma Cycles', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/referrals', label: 'Referrals & Affiliates', hideForRoles: ['PHARMACIST'] },
          { to: '/admin/reports/pharmacy-purchase', label: 'Purchase Register' },
          { to: '/admin/reports/pharmacy-sales', label: 'Sales Register' },
          { to: '/admin/reports/pharmacy-valuation', label: 'Stock Valuation' },
        ],
      },
    ],
  },
  {
    label: 'Records',
    items: [
      {
        to: '/admin/records/death',
        label: 'Death Records',
        icon: ClipboardList,
        perm: 'record.view',
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        to: '/admin/doctors',
        label: 'Doctors',
        icon: UserCog,
        perm: 'doctor.view', pageKey: 'doctors',
        hideForRoles: ['PHARMACIST', 'DOCTOR', 'PANCHAKARMA_DOCTOR'],
        children: [
          { to: '/admin/doctors', label: 'All Doctors' },
          { to: '/admin/doctors/new', label: 'Add Doctor', perm: 'doctor.create' },
          { to: '/admin/doctor-schedule', label: 'Doctor Schedule' },
          { to: '/admin/leave-management', label: 'Leave Management' },
          { to: '/admin/availability-calendar', label: 'Availability Calendar' },
          { to: '/admin/appointment-reassignment', label: 'Appointment Reassignment' },
          { to: '/admin/leave-history', label: 'Leave History' },
        ],
      },
      { to: '/admin/departments', label: 'Departments', icon: Building2, perm: 'department.view' },
      {
        to: '/admin/users',
        label: 'Staff Users',
        icon: Users,
        perm: 'user.view', pageKey: 'staff_users',
        children: [
          { to: '/admin/users', label: 'All Staff' },
          { to: '/admin/users/new', label: 'Add Staff Member', perm: 'user.create' },
        ],
      },
      { to: '/admin/roles', label: 'Roles & Permissions', icon: ShieldCheck, anyPerms: ['role.view', 'role.manage'], roles: ['SUPER_ADMIN'] },
      { to: '/admin/page-management', label: 'Page Management', icon: Settings, perm: 'config.manage', roles: ['SUPER_ADMIN'] },
      { to: '/admin/audit', label: 'Audit Logs', icon: FileText, perm: 'audit.view', roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'] },
    ],
  },
  {
    label: 'My Workspace',
    items: [
      { to: '/admin/my-schedule', label: 'My Schedule', icon: Calendar, perm: 'doctor.schedule.self', roles: ['DOCTOR', 'PANCHAKARMA_DOCTOR'] },
      { to: '/admin/my-leave', label: 'My Leave', icon: ClipboardList, perm: 'doctor.view', roles: ['DOCTOR', 'PANCHAKARMA_DOCTOR'] },
      { to: '/admin/my-availability', label: 'My Availability', icon: Activity, perm: 'doctor.view', roles: ['DOCTOR', 'PANCHAKARMA_DOCTOR'] },
    ],
  },
]

const PAGE_KEY_BY_PATH: Record<string, string> = {
  '/admin': 'dashboard',
  '/admin/dashboard': 'dashboard',
  '/admin/doctor/dashboard': 'dashboard',
  '/admin/nurse/dashboard': 'dashboard',
  '/admin/lab/dashboard': 'dashboard',
  '/admin/pharmacy/dashboard': 'dashboard',
  '/admin/reception/dashboard': 'dashboard',
  '/admin/billing/dashboard': 'dashboard',
  '/admin/patients': 'patients',
  '/admin/appointments': 'appointments',
  '/admin/encounters': 'opd',
  '/admin/prescriptions': 'prescriptions',
  '/admin/token-board': 'token_board',
  '/admin/referrals': 'referrals',
  '/admin/treatment-plans': 'treatment_plans',
  '/admin/treatment-sessions': 'treatment_sessions',
  '/admin/progress-notes': 'progress_notes',
  '/admin/admissions': 'ipd_admissions',
  '/admin/wards': 'wards_beds',
  '/admin/lab': 'laboratory',
  '/admin/pharmacy': 'pharmacy',
  '/admin/diet': 'diet_kitchen',
  '/admin/billing': 'billing',
  '/admin/reports': 'reports',
  '/admin/doctors': 'doctors',
  '/admin/departments': 'departments',
  '/admin/users': 'staff_users',
  '/admin/roles': 'roles_permissions',
  '/admin/audit': 'audit_logs',
  '/admin/page-management': 'page_management',
  '/admin/responsive-design': 'page_management',
}

function pageKeyForPath(to: string): string | undefined {
  const base = to.split('?')[0]
  if (base.startsWith('/admin/reports')) return 'reports'
  return PAGE_KEY_BY_PATH[base]
}

function isNavItemVisible(
  item: NavMainItem,
  can: (p: string | string[]) => boolean,
  canAny: (ps: string[]) => boolean,
  isEnabled: (key?: any) => boolean,
  role?: string | null,
): boolean {
  if (item.roles && !(role && item.roles.includes(role))) return false
  if (item.hideForRoles && role && item.hideForRoles.includes(role)) return false
  if (item.perm && !can(item.perm)) return false
  if (item.anyPerms && !canAny(item.anyPerms)) return false
  const pk = item.pageKey || pageKeyForPath(item.to)
  if (pk && pk !== 'page_management' && !isEnabled(pk as any)) return false
  return true
}

const DISPENSING_TABS = new Set(['dispensing', 'dispense', 'queue', 'prescriptions'])

function isMainItemActive(item: NavMainItem, pathname: string, search: string): boolean {
  const params = new URLSearchParams(search)
  const tab = params.get('tab') || ''
  if (item.to === '/admin/pharmacy?tab=dispensing') {
    return pathname === '/admin/pharmacy' && DISPENSING_TABS.has(tab)
  }
  if (item.to === '/admin/pharmacy' && pathname === '/admin/pharmacy' && DISPENSING_TABS.has(tab)) {
    return false
  }
  if ((item as { end?: boolean }).end) {
    return pathname === item.to || (item.pageKey === 'dashboard' && pathname === '/admin')
  }
  return !pathname.endsWith('/dashboard') && pathname.startsWith(item.to) && pathname !== '/admin'
}

// visibleChildren applies the same role/permission rules to a parent's
// sub-entries so a hidden module never leaks through a dropdown.
function visibleChildren(
  item: NavMainItem,
  can: (p: string | string[]) => boolean,
  role?: string | null,
): NavSubItem[] {
  return (item.children ?? []).filter((child) => {
    if (child.hideForRoles && role && child.hideForRoles.includes(role)) return false
    if (child.perm && !can(child.perm)) return false
    return true
  })
}

function getVisibleSections(
  _adminUser: boolean,
  landing: { path: string; label: string },
  can: (p: string | string[]) => boolean,
  canAny: (ps: string[]) => boolean,
  isEnabled: (key?: any) => boolean,
  role?: string | null,
): NavSection[] {
  return navSections
    .map((section) => ({
      ...section,
      items: section.items
        .map((item) => {
          // The Overview/home entry points to the active role's dashboard.
          if (item.to === '/admin' && item.end) {
            const isHospitalAdmin = role === 'HOSPITAL_ADMIN' || role === 'ADMIN'
            return {
              ...item,
              to: landing.path,
              label: landing.label,
              pageKey: 'dashboard',
              ...(isHospitalAdmin
                ? {
                  children: [
                    { to: '/admin/dashboard', label: 'Hospital Dashboard' },
                    { to: '/admin/dashboard?view=overall', label: 'Overall Data Dashboard' },
                  ],
                }
                : {}),
            }
          }
          return item
        })
        .filter((item) => isNavItemVisible(item, can, canAny, isEnabled, role)),
    }))
    .filter((section) => section.items.length > 0)
}

// ─── Sidebar ────────────────────────────────────────────────────────
function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const location = useLocation()
  const { can, canAny } = useCan()
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const { isEnabled } = usePageVisibility()
  const landing = landingForRole(user?.role_name)
  const adminUser = isAdminRole(user?.role_name)
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({})
  const [isHovered, setIsHovered] = useState(false)
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const isEffectiveCollapsed = collapsed && !isHovered

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current)
      hoverTimeoutRef.current = null
    }
    if (collapsed) {
      setIsHovered(true)
    }
  }

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current)
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovered(false)
    }, 200)
  }

  const handleItemClick = () => {
    if (collapsed) {
      setIsHovered(false)
    }
  }

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current)
      }
    }
  }, [])

  const visibleSections = getVisibleSections(adminUser, landing, can, canAny, isEnabled, user?.role_name)

  // Automatically expand parent menu of current page
  useEffect(() => {
    visibleSections.forEach(section => {
      section.items.forEach(item => {
        if (item.children && location.pathname.startsWith(item.to)) {
          setExpandedMenus(prev => ({ ...prev, [item.label]: true }))
        }
      })
    })
  }, [location.pathname])

  return (
    <TooltipProvider delayDuration={50} skipDelayDuration={150}>
      <div className="relative shrink-0 hidden md:flex h-full">
        {/* Placeholder in layout to keep page layout steady */}
        <div
          style={{ width: collapsed ? 72 : 224 }}
          className="shrink-0 transition-[width] duration-200"
        />

        {/* Hover-expandable sidebar */}
        <motion.aside
          animate={{ width: isEffectiveCollapsed ? 72 : 224 }}
          transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className={`absolute left-0 top-0 bottom-0 h-full flex flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B1120] z-40 transition-colors duration-200 overflow-x-hidden ${collapsed && isHovered
            ? 'shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10'
            : 'shadow-xs dark:shadow-2xl'
            }`}
        >
          {/* Logo & Toggle Header */}
          <div className={`flex h-16 shrink-0 items-center border-b border-slate-100 dark:border-slate-800/60 ${isEffectiveCollapsed ? 'flex-col justify-center px-2 py-1 gap-1' : 'justify-between px-3.5'
            }`}>
            {isEffectiveCollapsed ? (
              <div className="flex flex-col items-center justify-center w-full group">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={onToggle}
                      onMouseEnter={handleMouseEnter}
                      className="flex items-center justify-center p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all cursor-pointer group"
                      aria-label="Expand sidebar"
                    >
                      <HospitalLogoIcon className="h-7 w-7 transition-transform group-hover:scale-105" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12} className="bg-slate-900 text-white border-slate-800">
                    <p className="font-bold text-xs">Maitri Hospital (AHMS)</p>
                    <p className="text-[10px] text-slate-300">Click to pin sidebar open</p>
                  </TooltipContent>
                </Tooltip>
                <button
                  onClick={onToggle}
                  onMouseEnter={handleMouseEnter}
                  className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-0.5 rounded transition-colors cursor-pointer -mt-0.5"
                  title="Expand sidebar (or hover to view)"
                >
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                  <HospitalLogoIcon className="h-7 w-7 shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white tracking-wide leading-none truncate">AHMS</span>
                    <span className="text-[9px] font-bold text-blue-600 dark:text-teal-400 uppercase tracking-wider mt-0.5 truncate">Maitri Hospital</span>
                  </div>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={onToggle}
                      className="rounded-xl p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                      aria-label={collapsed ? "Pin sidebar open" : "Collapse sidebar"}
                    >
                      <ChevronRight className={`h-4 w-4 stroke-[2.5] transition-transform ${collapsed ? '' : 'rotate-180'}`} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12} className="bg-slate-900 text-white border-slate-800">
                    {collapsed ? "Pin sidebar open" : "Collapse sidebar"}
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav data-lenis-prevent className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {visibleSections.map((section) => (
              <div key={section.label}>
                {!isEffectiveCollapsed && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mb-1.5 pl-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {section.label}
                  </motion.p>
                )}
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon
                    const hasChildren = Boolean(item.children && item.children.length > 0)
                    const isMainActive = isMainItemActive(item, location.pathname, location.search)

                    // If item has expandable children and sidebar is not collapsed
                    if (hasChildren && !isEffectiveCollapsed) {
                      const isExpanded = Boolean(expandedMenus[item.label])
                      return (
                        <div key={item.to} className="space-y-1">
                          <div
                            onClick={() => setExpandedMenus(prev => ({ ...prev, [item.label]: !isExpanded }))}
                            className={`group relative flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-all duration-200 cursor-pointer ${isMainActive
                              ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                              : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/50'
                              }`}
                          >
                            {/* Left vertical accent bar for active item */}
                            {isMainActive && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                            )}
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon className={`relative z-10 h-4.5 w-4.5 shrink-0 transition-transform duration-200 ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200 group-hover:scale-105'}`} />
                              <span className="relative z-10 truncate text-sm">{item.label}</span>
                            </div>
                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-0' : '-rotate-90'} ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-300'
                                }`}
                            />
                          </div>

                          {/* Collapsible Submenu Card */}
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden bg-slate-100/75 dark:bg-slate-900/70 rounded-xl p-1.5 my-1 ml-1 mr-1 space-y-1 border border-slate-200/70 dark:border-slate-800/60"
                              >
                                {visibleChildren(item, can, user?.role_name).map((child) => {
                                  let isChildActive = false
                                  if (child.to.includes('?')) {
                                    isChildActive = location.pathname + location.search === child.to
                                  } else {
                                    isChildActive =
                                      location.pathname === child.to &&
                                      !location.search.includes('tab=') &&
                                      !location.search.includes('view=') &&
                                      !location.search.includes('mode=edit') &&
                                      !location.search.includes('action=')
                                  }
                                  if (child.to.includes('tab=profile') && location.pathname.startsWith('/admin/patients/') && location.pathname !== '/admin/patients/new') {
                                    isChildActive = true
                                  }
                                  if (child.to.includes('tab=profile') && location.pathname.startsWith('/admin/doctors/')) {
                                    isChildActive = true
                                  }
                                  if (child.to === '/admin/reports/summary' && location.pathname === '/admin/reports') {
                                    isChildActive = true
                                  }

                                  return (
                                    <NavLink
                                      key={child.to}
                                      to={child.to}
                                      onClick={handleItemClick}
                                      className={`group flex items-center gap-2.5 rounded-lg py-2 px-2.5 text-[13.5px] leading-snug transition-all ${isChildActive
                                        ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-semibold shadow-2xs border border-slate-200/70 dark:border-slate-700/60'
                                        : 'text-slate-700 hover:text-slate-950 hover:bg-white/70 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/60 font-medium'
                                        }`}
                                    >
                                      {isChildActive ? (
                                        <span className="h-1.5 w-1.5 rounded-full border-2 border-blue-600 dark:border-blue-400 shrink-0 inline-block mr-1" />
                                      ) : (
                                        <span className="h-1 w-1 rounded-full bg-blue-300 dark:bg-slate-500 shrink-0 inline-block mr-1.5 ml-0.5 group-hover:bg-blue-500 transition-colors" />
                                      )}
                                      <span className="truncate">{child.label}</span>
                                    </NavLink>
                                  )
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )
                    }

                    const navLink = (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={(item as { end?: boolean }).end}
                        onClick={handleItemClick}
                        className={`group relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold transition-all duration-200 ${isMainActive
                          ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                          : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/50 font-medium'
                          } ${isEffectiveCollapsed ? 'justify-center' : ''}`}
                      >
                        {isMainActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                        )}
                        <Icon className={`relative z-10 h-4.5 w-4.5 shrink-0 transition-transform duration-200 ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200 group-hover:scale-105'}`} />
                        {!isEffectiveCollapsed && <span className="relative z-10 truncate text-[13px]">{item.label}</span>}
                      </NavLink>
                    )

                    if (isEffectiveCollapsed) {
                      return (
                        <Tooltip key={item.to}>
                          <TooltipTrigger asChild>
                            {navLink}
                          </TooltipTrigger>
                          <TooltipContent side="right" sideOffset={14} className="bg-slate-900 text-white border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-800">
                            {item.label}
                          </TooltipContent>
                        </Tooltip>
                      )
                    }

                    return navLink
                  })}
                </div>
              </div>
            ))}

            <div className="mt-6 mb-3 border-t border-slate-100 dark:border-slate-800/60 pt-3">
              <p className={`mb-2 pl-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${isEffectiveCollapsed ? 'hidden' : 'block'}`}>
                Account
              </p>
              <div className="space-y-1">
                {isEffectiveCollapsed ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={async () => { await logout(); navigate('/login') }}
                        className="w-full group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 text-slate-600 hover:text-rose-600 hover:bg-rose-50 dark:text-rose-400/80 dark:hover:text-rose-200 dark:hover:bg-rose-950/50 justify-center cursor-pointer"
                        aria-label="Log Out"
                      >
                        <LogOut className="relative z-10 h-5 w-5 transition-transform duration-200 group-hover:scale-110" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={14} className="bg-rose-950 text-rose-100 border-rose-700/40">
                      Log Out
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <button
                    onClick={async () => { await logout(); navigate('/login') }}
                    className="w-full group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 text-slate-700 hover:text-rose-600 hover:bg-rose-50 dark:text-rose-400/80 dark:hover:text-rose-200 dark:hover:bg-rose-950/50 cursor-pointer"
                  >
                    <LogOut className="relative z-10 h-5 w-5 transition-transform duration-200 group-hover:scale-110 text-slate-500 group-hover:text-rose-600 dark:text-rose-400" />
                    <span className="relative z-10 truncate font-semibold">Log Out</span>
                  </button>
                )}
              </div>
            </div>
          </nav>
        </motion.aside>
      </div>
    </TooltipProvider>
  )
}

// ─── Mobile Nav ─────────────────────────────────────────────────────
function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can, canAny } = useCan()
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const { isEnabled } = usePageVisibility()
  const location = useLocation()
  const landing = landingForRole(user?.role_name)
  const adminUser = isAdminRole(user?.role_name)
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({})

  const visibleSections = getVisibleSections(adminUser, landing, can, canAny, isEnabled, user?.role_name)

  useEffect(() => {
    visibleSections.forEach(section => {
      section.items.forEach(item => {
        if (item.children && location.pathname.startsWith(item.to)) {
          setExpandedMenus(prev => ({ ...prev, [item.label]: true }))
        }
      })
    })
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Navigation menu" className="fixed inset-0 z-50 md:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-foreground/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="absolute left-0 top-0 flex h-full w-64 max-w-[85vw] flex-col bg-white dark:bg-[#0B1120] border-r border-slate-200/90 dark:border-slate-800/80 shadow-2xl"
          >
            <div className="flex h-16 items-center justify-between px-6 border-b border-slate-100 dark:border-slate-800/60">
              <div className="flex items-center gap-3">
                <HospitalLogoIcon className="h-8 w-8" />
                <div className="flex flex-col">
                  <span className="text-base font-extrabold text-slate-900 dark:text-white tracking-wide leading-none">AHMS</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-teal-400 uppercase tracking-widest mt-1">Maitri Hospital</span>
                </div>
              </div>
              <button onClick={onClose} aria-label="Close navigation menu" className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav data-lenis-prevent className="flex-1 overflow-y-auto p-4 space-y-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {visibleSections.map((section) => (
                <div key={section.label}>
                  <p className="mb-2 pl-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {section.label}
                  </p>
                  <div className="space-y-1">
                    {section.items.map((item) => {
                      const Icon = item.icon
                      const hasChildren = Boolean(item.children && item.children.length > 0)
                      const isMainActive = isMainItemActive(item, location.pathname, location.search)

                      if (hasChildren) {
                        const isExpanded = Boolean(expandedMenus[item.label])
                        return (
                          <div key={item.to} className="space-y-1">
                            <div
                              onClick={() => setExpandedMenus(prev => ({ ...prev, [item.label]: !isExpanded }))}
                              className={`group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer ${isMainActive
                                ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                                : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-800/60 dark:hover:text-white'
                                }`}
                            >
                              {isMainActive && (
                                <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                              )}
                              <div className="flex items-center gap-3">
                                <Icon className={`h-5 w-5 ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`} />
                                <span className="truncate">{item.label}</span>
                              </div>
                              <ChevronDown
                                className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-0' : '-rotate-90'} ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                                  }`}
                              />
                            </div>
                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: 'auto' }}
                                  exit={{ opacity: 0, height: 0 }}
                                  className="overflow-hidden bg-slate-100/80 dark:bg-slate-900/70 rounded-2xl p-2 my-1.5 ml-1 mr-1 space-y-1 border border-slate-200/60 dark:border-slate-800/50"
                                >
                                  {visibleChildren(item, can, user?.role_name).map((child) => {
                                    let isChildActive = false
                                    if (child.to.includes('?')) {
                                      isChildActive = location.pathname + location.search === child.to
                                    } else {
                                      isChildActive = location.pathname === child.to && !location.search.includes('tab=') && !location.search.includes('mode=edit') && !location.search.includes('action=')
                                    }
                                    if (child.to.includes('tab=profile') && location.pathname.startsWith('/admin/patients/') && location.pathname !== '/admin/patients/new') {
                                      isChildActive = true
                                    }
                                    if (child.to.includes('tab=profile') && location.pathname.startsWith('/admin/doctors/')) {
                                      isChildActive = true
                                    }
                                    if (child.to === '/admin/reports/summary' && location.pathname === '/admin/reports') {
                                      isChildActive = true
                                    }

                                    return (
                                      <NavLink
                                        key={child.to}
                                        to={child.to}
                                        onClick={onClose}
                                        className={`group flex items-center gap-2.5 rounded-xl py-2 px-3 text-sm transition-all ${isChildActive
                                          ? 'bg-slate-200/90 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-semibold shadow-2xs'
                                          : 'text-slate-800 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white font-medium'
                                          }`}
                                      >
                                        {isChildActive ? (
                                          <span className="h-2 w-2 rounded-full border-2 border-blue-600 dark:border-blue-400 shrink-0 inline-block mr-1" />
                                        ) : (
                                          <span className="h-1.5 w-1.5 rounded-full bg-blue-300 dark:bg-slate-500 shrink-0 inline-block mr-1.5 ml-0.5 group-hover:bg-blue-500 transition-colors" />
                                        )}
                                        <span className="truncate">{child.label}</span>
                                      </NavLink>
                                    )
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )
                      }

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={(item as { end?: boolean }).end}
                          onClick={onClose}
                          className={({ isActive }) =>
                            `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${isActive
                              ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                              : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-800/60 dark:hover:text-white font-medium'
                            }`
                          }
                        >
                          {location.pathname === item.to && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                          )}
                          <Icon className={`h-5 w-5 ${location.pathname.startsWith(item.to) ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      )
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800/60">
              <button
                onClick={async () => { onClose(); await logout(); navigate('/login') }}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all text-slate-700 hover:text-rose-600 hover:bg-rose-50 dark:text-rose-400/80 dark:hover:bg-rose-950/50 cursor-pointer"
              >
                <LogOut className="h-5 w-5 text-slate-500 group-hover:text-rose-600" />
                <span>Log Out</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

// ─── Topbar ─────────────────────────────────────────────────────────
function Topbar({ onMenuClick, notifications }: { onMenuClick: () => void, notifications: any[] }) {
  const { user, logout } = useAuth()
  const { can, canAny } = useCan()
  const { isEnabled } = usePageVisibility()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ patients: any[]; referrals: any[]; bills: any[] }>({ patients: [], referrals: [], bills: [] })
  const [showResults, setShowResults] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [profileOpen, setProfileOpen] = useState(false)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const timerRef = useRef<any>(undefined)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const profileBoxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!query.trim()) {
      setResults({ patients: [], referrals: [], bills: [] });
      return
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      try {
        const { data } = await api.get('/search', { params: { q: query } })
        const raw = data.data || {}
        setResults({ patients: raw.patients || [], referrals: raw.referrals || [], bills: raw.bills || [] })
      } catch { /* ignore */ }
    }, 300)
    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  }, [query])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query, results])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setShowResults(false)
      if (profileBoxRef.current && !profileBoxRef.current.contains(e.target as Node)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        setShowResults(true)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  const availablePages = navSections
    .flatMap(section => section.items)
    .filter(item => isNavItemVisible(item, can, canAny, isEnabled, user?.role_name))

  const filteredPages = query.trim() === ''
    ? availablePages
    : availablePages.filter(p => p.label.toLowerCase().includes(query.toLowerCase()))

  const allOptions = [
    ...filteredPages.map(p => ({ type: 'page' as const, data: p })),
    ...results.patients.map(p => ({ type: 'patient' as const, data: p })),
    ...results.referrals.map(r => ({ type: 'referral' as const, data: r })),
    ...results.bills.map(b => ({ type: 'bill' as const, data: b }))
  ]

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showResults && e.key !== 'k') return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => Math.min(prev + 1, Math.max(0, allOptions.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && allOptions[selectedIndex]) {
      e.preventDefault();
      const opt = allOptions[selectedIndex];
      if (opt.type === 'page') goTo((opt.data as NavMainItem).to);
      else if (opt.type === 'patient') goTo(`/admin/patients/${opt.data.id}`);
      else if (opt.type === 'referral') goTo('/admin/referrals');
      else if (opt.type === 'bill') goTo('/admin/billing');
    }
  }

  useEffect(() => {
    if (showResults && dropdownRef.current) {
      const el = document.getElementById(`search-opt-${selectedIndex}`);
      const container = dropdownRef.current;
      if (el && container) {
        const elTop = el.offsetTop;
        const elBottom = elTop + el.offsetHeight;
        const containerTop = container.scrollTop;
        const containerBottom = containerTop + container.clientHeight;

        if (elTop < containerTop) {
          container.scrollTop = elTop - 8;
        } else if (elBottom > containerBottom) {
          container.scrollTop = elBottom - container.clientHeight + 8;
        }
      }
    }
  }, [selectedIndex, showResults]);

  const goTo = (path: string) => { setShowResults(false); setMobileSearchOpen(false); setQuery(''); setSelectedIndex(0); navigate(path) }
  const total = results.patients.length + results.referrals.length + results.bills.length

  const initials = user?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'A'

  let currentIndex = 0;

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-3.5 sm:px-4 md:px-8 backdrop-blur-md shadow-xs">
      {/* Mobile hamburger & brand */}
      <div className="flex items-center gap-2.5 md:hidden min-w-0">
        <button onClick={onMenuClick} className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl p-2 text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-all active:scale-95 cursor-pointer shrink-0" aria-label="Open mobile navigation">
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-1.5 min-w-0">
          <HospitalLogoIcon className="h-6 w-6 shrink-0" />
          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">AHMS</span>
        </div>
      </div>

      {/* Search */}
      <div ref={searchBoxRef} className="relative hidden flex-1 max-w-xs md:block">
        <div className="group relative flex items-center">
          <Search className="absolute left-3.5 h-4 w-4 text-slate-400 transition-colors group-focus-within:text-[#25388c]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onFocus={() => setShowResults(true)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search"
            className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 pr-10 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 shadow-xs transition-all focus:border-[#25388c] focus:outline-none focus:ring-2 focus:ring-[#25388c]/10"
          />
          <div className="absolute right-3 flex items-center opacity-60 pointer-events-none">
            <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">⌘</kbd>
          </div>
        </div>

        <AnimatePresence>
          {showResults && (
            <motion.div
              ref={dropdownRef}
              data-lenis-prevent
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 5 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 top-[calc(100%+8px)] z-50 w-full max-h-[26rem] overflow-y-auto rounded-2xl border border-border bg-card p-2 shadow-2xl"
            >
              {total > 0 || filteredPages.length > 0 ? (
                <>
                  {filteredPages.length > 0 && (
                    <div className="mb-2">
                      <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-500">Navigation Pages</p>
                      {filteredPages.map(p => {
                        const Icon = p.icon
                        const idx = currentIndex++;
                        const isSelected = selectedIndex === idx;
                        return (
                          <button id={`search-opt-${idx}`} key={p.to} onClick={() => goTo(p.to)} className={`group flex w-full items-center gap-4 rounded-xl px-3 py-2.5 text-left transition-all hover:bg-muted/50 focus:outline-none ${isSelected ? 'bg-muted/50 ring-1 ring-emerald-500/20' : ''}`}>
                            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${isSelected ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 group-hover:bg-emerald-100 group-hover:text-emerald-600'}`}>
                              <Icon className="h-4 w-4" />
                            </div>
                            <span className={`font-semibold text-sm ${isSelected ? 'text-emerald-700 dark:text-emerald-400' : 'text-foreground'}`}>{p.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {results.patients.length > 0 && (
                    <div className="mb-2 border-t border-border pt-2">
                      <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-emerald-600/70">Patients</p>
                      {results.patients.map(p => {
                        const idx = currentIndex++;
                        const isSelected = selectedIndex === idx;
                        return (
                          <button id={`search-opt-${idx}`} key={p.id} onClick={() => goTo(`/admin/patients/${p.id}`)} className={`group flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition-all hover:bg-muted/50 focus:outline-none ${isSelected ? 'bg-muted/50 ring-1 ring-emerald-500/20' : ''}`}>
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 group-hover:bg-blue-100">
                              <Users className="h-5 w-5" />
                            </div>
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground">{p.full_name}</span>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                <span className="font-mono bg-muted px-1.5 py-0.5 rounded text-[10px]">{p.uh_id}</span>
                                <span>•</span>
                                <span>{p.mobile}</span>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {results.referrals.length > 0 && (
                    <div className="mb-2 border-t border-border pt-2">
                      <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-orange-600/70">Referrals</p>
                      {results.referrals.map(r => {
                        const idx = currentIndex++;
                        const isSelected = selectedIndex === idx;
                        return (
                          <button id={`search-opt-${idx}`} key={r.id} onClick={() => goTo('/admin/referrals')} className={`group flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition-all hover:bg-muted/50 focus:outline-none ${isSelected ? 'bg-muted/50 ring-1 ring-emerald-500/20' : ''}`}>
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600 group-hover:bg-orange-100">
                              <ArrowLeftRight className="h-5 w-5" />
                            </div>
                            <div className="flex flex-col flex-1">
                              <span className="font-semibold text-foreground">{r.patient_name}</span>
                              <span className="text-xs text-muted-foreground mt-0.5">{r.from_department_name}</span>
                            </div>
                            <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[11px] font-bold text-orange-700">{r.status}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {results.bills.length > 0 && (
                    <div className="border-t border-border pt-2">
                      <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-purple-600/70">Bills</p>
                      {results.bills.map(b => {
                        const idx = currentIndex++;
                        const isSelected = selectedIndex === idx;
                        return (
                          <button id={`search-opt-${idx}`} key={b.id} onClick={() => goTo('/admin/billing')} className={`group flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition-all hover:bg-muted/50 focus:outline-none ${isSelected ? 'bg-muted/50 ring-1 ring-emerald-500/20' : ''}`}>
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-600 group-hover:bg-purple-100">
                              <Receipt className="h-5 w-5" />
                            </div>
                            <div className="flex flex-col flex-1">
                              <span className="font-semibold text-foreground">{b.bill_no}</span>
                              <span className="text-xs text-muted-foreground mt-0.5">{b.patient_name}</span>
                            </div>
                            <span className="text-sm font-bold text-foreground">₹{b.total_amount}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted/30 text-muted-foreground mb-3">
                    <Search className="h-8 w-8" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">No results found</p>
                  <p className="text-xs text-muted-foreground mt-1">We couldn't find anything matching "{query}"</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Right section (Top bar actions) */}
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2 md:gap-2.5 shrink-0">
        {/* Mobile Search toggle */}
        <button
          type="button"
          onClick={() => { setMobileSearchOpen(v => !v); setShowResults(true); setTimeout(() => searchInputRef.current?.focus(), 60) }}
          className="flex md:hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          aria-label="Search pages, patients, bills"
          aria-expanded={mobileSearchOpen}
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Appointments Calendar shortcut (hidden on small mobile; available in profile menu) */}
        <button
          onClick={() => navigate('/admin/appointments')}
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          title="Appointments Calendar"
          aria-label="Appointments Calendar"
        >
          <Calendar className="h-4 w-4" />
        </button>

        {/* Settings shortcut (hidden on small mobile; available in profile menu) */}
        <button
          onClick={() => navigate('/admin/profile')}
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Theme Toggle (Moon/Sun) */}
        <ThemeToggle />

        {/* Notification button - navigates to Notifications page */}
        <button
          onClick={() => navigate('/admin/notifications')}
          className="relative flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          title="Notifications Center"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {notifications.filter((n: any) => !n.read).length > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
              {notifications.filter((n: any) => !n.read).length > 9 ? '9+' : notifications.filter((n: any) => !n.read).length}
            </span>
          )}
        </button>

        {/* Profile Avatar Icon */}
        <div ref={profileBoxRef} className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            aria-label="User profile menu"
            aria-expanded={profileOpen}
            className="flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-indigo-100 to-teal-100 dark:from-slate-800 dark:to-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs shadow-xs hover:ring-2 hover:ring-[#25388c]/20 transition-all cursor-pointer"
            title={user?.full_name || 'User Profile'}
          >
              {initials}
            </button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-[calc(100%+12px)] z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-2 shadow-2xl origin-top-right"
                >
                  <div className="flex items-center gap-3 border-b border-border px-3 pb-3 pt-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 to-teal-100 dark:from-slate-800 dark:to-slate-700 text-sm font-bold text-slate-800 dark:text-slate-200">
                      {initials}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-bold text-foreground text-sm">{user?.full_name}</span>
                      <span className="text-xs font-medium text-emerald-600">{user?.role_name}</span>
                    </div>
                  </div>

                  <div className="py-2">
                    <button onClick={() => { setProfileOpen(false); navigate('/admin/appointments') }} className="flex sm:hidden w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted/30 hover:text-emerald-600 transition-colors">
                      <Calendar className="h-4 w-4" />
                      Appointments
                    </button>
                    <button onClick={() => { setProfileOpen(false); navigate('/admin/profile') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted/30 hover:text-emerald-600 transition-colors">
                      <UserIcon className="h-4 w-4" />
                      My Profile
                    </button>
                    <button onClick={() => { setProfileOpen(false); navigate('/admin/profile') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted/30 hover:text-emerald-600 transition-colors">
                      <Settings className="h-4 w-4" />
                      Account Settings
                    </button>
                  </div>

                  <div className="border-t border-border pt-2">
                    <button
                      onClick={async () => { setProfileOpen(false); await logout(); navigate('/login') }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      Log Out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Mobile Expandable Search Panel */}
        {mobileSearchOpen && (
          <div className="md:hidden fixed inset-x-0 top-16 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-3 shadow-lg backdrop-blur-md">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <Search className="absolute left-3 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  autoFocus
                  onChange={e => { setQuery(e.target.value); setShowResults(true) }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Search pages, patients, bills..."
                  className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 text-base text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:border-[#25388c] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => { setMobileSearchOpen(false); setShowResults(false) }}
                aria-label="Close search"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {showResults && (
              <div className="mt-2 max-h-[60dvh] overflow-y-auto rounded-xl border border-border bg-card p-1.5 space-y-1">
                {filteredPages.slice(0, 6).map(p => (
                  <button key={p.to} onClick={() => goTo(p.to)} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-muted/60">
                    <p.icon className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="truncate">{p.label}</span>
                  </button>
                ))}
                {results.patients.slice(0, 5).map(p => (
                  <button key={p.id} onClick={() => goTo(`/admin/patients/${p.id}`)} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-muted/60">
                    <span className="font-semibold truncate">{p.full_name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground shrink-0">{p.uh_id}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
    </header>
  )
}

// ─── Main Layout ────────────────────────────────────────────────────
export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ahms_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('ahms_sidebar_collapsed', String(sidebarCollapsed))
    } catch {
      // ignore
    }
  }, [sidebarCollapsed])

  const [notifications, setNotifications] = useState<any[]>(() => getStoredNotifications())

  useEffect(() => {
    const list = getStoredNotifications()
    setNotifications(list)

    const runSync = () => {
      syncNotificationsFromBackend().then((res) => setNotifications(res)).catch(() => { })
    }

    // First paint: load immediately. Then poll as a safety net in case the
    // WebSocket is unavailable (proxy restart, flaky network, etc.).
    runSync()
    const interval = window.setInterval(runSync, 15000)

    const handleNotifUpdate = () => setNotifications(getStoredNotifications())
    const handleHospitalEvent = () => runSync()
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') runSync()
    }

    window.addEventListener('notification_updated', handleNotifUpdate)
    window.addEventListener('appointment_updated', handleHospitalEvent)
    window.addEventListener('encounter_updated', handleHospitalEvent)
    window.addEventListener('billing_updated', handleHospitalEvent)
    window.addEventListener('admission_updated', handleHospitalEvent)
    window.addEventListener('patient_updated', handleHospitalEvent)
    window.addEventListener('focus', handleHospitalEvent)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('notification_updated', handleNotifUpdate)
      window.removeEventListener('appointment_updated', handleHospitalEvent)
      window.removeEventListener('encounter_updated', handleHospitalEvent)
      window.removeEventListener('billing_updated', handleHospitalEvent)
      window.removeEventListener('admission_updated', handleHospitalEvent)
      window.removeEventListener('patient_updated', handleHospitalEvent)
      window.removeEventListener('focus', handleHospitalEvent)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])
  const { user } = useAuth()

  const staffRole = user?.role_name

  useEffect(() => {
    // Every staff role gets the live operational stream. Patients use the
    // separate patient portal and never mount this layout.
    if (!staffRole || staffRole === 'PATIENT') return

    let ws: WebSocket | null = null
    let reconnectTimer: number | undefined
    let disposed = false
    let attempt = 0

    const playChime = () => {
      try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(800, ctx.currentTime)
        osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1)
        gain.gain.setValueAtTime(0.35, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start()
        osc.stop(ctx.currentTime + 0.2)
      } catch {
        // Browsers may block audio until the user interacts; ignore.
      }
    }

    // Which page-level refresh event a backend event should trigger.
    const pageEvents: Record<string, string> = {
      NEW_APPOINTMENT: 'appointment_updated',
      appointment_updated: 'appointment_updated',
      encounter_created: 'encounter_updated',
      encounter_updated: 'encounter_updated',
      PATIENT_REGISTERED: 'patient_updated',
      PATIENT_ADMITTED: 'admission_updated',
      BED_TRANSFERRED: 'admission_updated',
      PATIENT_DISCHARGED: 'admission_updated',
      ADMISSION_UPDATED: 'admission_updated',
      BILL_CREATED: 'billing_updated',
      BILL_PAYMENT: 'billing_updated',
      BILL_REFUND: 'billing_updated',
    }

    const connect = () => {
      if (disposed) return

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      // Token travels in the Sec-WebSocket-Protocol subprotocol header instead
      // of the URL query string, so the JWT never lands in access logs.
      const socket = new WebSocket(`${wsProto}//${window.location.host}/ws`)
      ws = socket

      socket.onopen = () => {
        attempt = 0
        // Nothing is lost while disconnected: the hub replays its short
        // backlog on connect, and this sync backfills anything the current
        // role is allowed to read from the database.
        syncNotificationsFromBackend().catch(() => { })
      }

      socket.onmessage = (event) => {
        // Defensive: tolerate batched payloads from older server builds by
        // handling every newline-separated JSON object in the frame.
        const frames = String(event.data).split('\n').filter((line) => line.trim() !== '')

        for (const frame of frames) {
          let data: any
          try {
            data = JSON.parse(frame)
          } catch (e) {
            console.error('WebSocket parse error:', e)
            continue
          }

          // The hub replays its recent backlog on every (re)connect so the
          // bell can backfill whatever this tab missed. Those frames are
          // history, not "new": storing them is useful, but popping a toast
          // for each one is what made old alerts appear again and again on
          // login, refresh and every socket reconnect.
          const isReplay = data?.replay === true
          const notification = pushRealtimeNotification(data)
          if (notification && !isReplay) {
            playChime()
            // Stable sonner id: the same stored notification can never stack
            // up as two toasts (e.g. two tabs or a re-delivered event).
            toast.success(notification.title, { id: notification.id, description: notification.message })
          }

          const pageEvent = pageEvents[data?.type]
          if (pageEvent) {
            window.dispatchEvent(new CustomEvent(pageEvent))
          }
        }
      }

      socket.onclose = () => {
        if (disposed || ws !== socket) return
        // Back off 1s → 30s so a backend restart does not cause a
        // reconnect storm from every open tab.
        const delay = Math.min(1000 * 2 ** attempt, 30000)
        attempt += 1
        reconnectTimer = window.setTimeout(connect, delay)
      }

      socket.onerror = () => {
        try {
          socket.close()
        } catch {
          // ignore
        }
      }
    }

    connect()

    return () => {
      disposed = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      // React StrictMode mounts this effect twice in development. The first
      // socket is usually still CONNECTING when cleanup runs; leaving it
      // alone kept it alive with its handlers attached, so every hospital
      // event was delivered to the page twice (and could toast twice).
      const socket = ws
      ws = null
      if (socket) {
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        if (socket.readyState === WebSocket.OPEN) {
          try {
            socket.close()
          } catch {
            // ignore
          }
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => {
            try {
              socket.close()
            } catch {
              // ignore
            }
          }
        }
      }
    }
  }, [staffRole])

  return (
    <div className="flex h-screen h-[100dvh] overflow-hidden bg-[#f8fafc] dark:bg-slate-950 admin-portal safe-area-px" data-lenis-prevent>
      <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(v => !v)} />
      <MobileNav open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col relative">
        <div className="absolute top-0 inset-x-0 h-64 bg-gradient-to-b from-white to-transparent pointer-events-none -z-10" />
        <Topbar onMenuClick={() => setMenuOpen(v => !v)} notifications={notifications} />
        <main data-lenis-prevent className="flex-1 overflow-y-auto p-3.5 sm:p-5 md:p-8 scroll-smooth">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export function AdminProtected({ children }: { children: React.ReactNode }) {
  const { user, verifying } = useAuth()
  if (verifying) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user?.role_name === 'PATIENT') return <Navigate to="/portal" replace />
  if (user?.must_change_password) return <ForceChangePassword />
  return <>{children}</>
}
