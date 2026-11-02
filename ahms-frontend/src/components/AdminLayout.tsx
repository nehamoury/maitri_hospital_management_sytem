import { NavLink, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../lib/auth'
import { useCan } from '../lib/can'
import { usePageVisibility } from '../lib/pageVisibility'
import { api } from '../lib/api'
import {
  LayoutDashboard, Users, Calendar, Stethoscope, ArrowLeftRight,
  Pill, Receipt, UserCog, Building2, FileText, Search, Bell, LogOut,
  Menu, X, ChevronRight, ChevronDown, Settings, User as UserIcon,
  Leaf, CalendarClock, ShieldCheck, MonitorPlay, BedDouble, Hospital,
  FlaskConical, ChefHat, Sparkles, ClipboardList
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { ThemeToggle } from './ThemeToggle'
import ForceChangePassword from './ForceChangePassword'
import { toast } from 'sonner'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from './ui/tooltip'

// ─── Hospital Logo Icon (Maitri / Medical Cross & Droplet Emblem) ────
export function HospitalLogoIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
      <svg viewBox="0 0 36 38" fill="none" className="w-full h-full drop-shadow-xs">
        {/* Blue base curve / cradle */}
        <path
          d="M 5 32 C 11 37.5, 25 37.5, 31 32"
          stroke="#2563EB"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Red medical teardrop */}
        <path
          d="M 18 2.5 C 18 2.5, 7.5 15, 7.5 23.5 C 7.5 29.3, 12.2 34, 18 34 C 23.8 34, 28.5 29.3, 28.5 23.5 C 28.5 15, 18 2.5, 18 2.5 Z"
          fill="#DC2626"
        />
        {/* Inner white circle */}
        <circle cx="18" cy="23.5" r="5.5" fill="#FFFFFF" />
        {/* Inner red medical cross */}
        <path
          d="M 18 20.2 V 26.8 M 14.7 23.5 H 21.3"
          stroke="#DC2626"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}

// ─── Navigation Config ──────────────────────────────────────────────
export interface NavSubItem {
  to: string
  label: string
  perm?: string
}

export interface NavMainItem {
  to: string
  label: string
  icon: any
  end?: boolean
  perm?: string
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
        children: [
          { to: '/admin/appointments', label: 'Appointments' },
          { to: '/admin/appointments/new', label: 'New Appointment', perm: 'appointment.create' },
          { to: '/admin/appointments?tab=calendar', label: 'Calendar' },
          { to: '/admin/appointments?tab=kanban', label: 'Kanban View' },
          { to: '/admin/appointments?tab=requests', label: 'Appointment Requests' },
        ],
      },
      { to: '/admin/encounters', label: 'OPD', icon: Stethoscope, perm: 'encounter.view', pageKey: 'opd' },
      { to: '/admin/token-board', label: 'Token Board', icon: MonitorPlay, perm: 'encounter.view', pageKey: 'token_board' },
      { to: '/admin/referrals', label: 'Referrals', icon: ArrowLeftRight, perm: 'referral.view' },
      { to: '/admin/treatment-plans', label: 'Treatment Plans', icon: Leaf, perm: 'treatment.view' },
      { to: '/admin/treatment-sessions', label: 'Therapist Sessions', icon: CalendarClock, perm: 'treatment.session' },
      { to: '/admin/admissions', label: 'IPD Admissions', icon: BedDouble, perm: 'admission.view' },
      { to: '/admin/wards', label: 'Wards & Beds', icon: Hospital, perm: 'ward.view' },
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
        to: '/admin/records/birth',
        label: 'Records',
        icon: ClipboardList,
        perm: 'record.view',
        children: [
          { to: '/admin/records/birth', label: 'Birth Records' },
          { to: '/admin/records/death', label: 'Death Records' },
        ],
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/admin/pharmacy', label: 'Pharmacy', icon: Pill, perm: 'pharmacy.view' },
      { to: '/admin/diet', label: 'Diet & Kitchen', icon: ChefHat, perm: 'diet.manage' },
      { to: '/admin/billing', label: 'Billing', icon: Receipt, perm: 'billing.view' },
      {
        to: '/admin/reports',
        label: 'Reports',
        icon: FileText,
        perm: 'reports.view',
        pageKey: 'reports',
        children: [
          { to: '/admin/reports/summary', label: 'Summary Overview' },
          { to: '/admin/reports/department-distribution', label: 'Department Distribution' },
          { to: '/admin/reports/revenue', label: 'Revenue Trends' },
          { to: '/admin/reports/pharmacy-dispensing', label: 'Pharmacy Dispensing' },
          { to: '/admin/reports/pharmacy-stock', label: 'Pharmacy Stock Ledger' },
          { to: '/admin/reports/doctors', label: 'Practitioner Performance' },
          { to: '/admin/reports/patients', label: 'Patient Demographics' },
          { to: '/admin/reports/panchakarma', label: 'Panchakarma Cycles' },
          { to: '/admin/reports/referrals', label: 'Referrals & Affiliates' },
          { to: '/admin/reports/pharmacy-purchase', label: 'Purchase Register' },
          { to: '/admin/reports/pharmacy-sales', label: 'Sales Register' },
          { to: '/admin/reports/pharmacy-valuation', label: 'Stock Valuation' },
        ],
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
        children: [
          { to: '/admin/doctors', label: 'All Doctors' },
          { to: '/admin/doctors/new', label: 'Add Doctor', perm: 'doctor.create' },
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
      { to: '/admin/roles', label: 'Roles & Permissions', icon: ShieldCheck, perm: 'role.manage' },
      { to: '/admin/page-management', label: 'Page Management', icon: Settings, perm: 'config.manage' },
      { to: '/admin/audit', label: 'Audit Logs', icon: FileText, perm: 'audit.view' },
    ],
  },
]

const PAGE_KEY_BY_PATH: Record<string, string> = {
  '/admin': 'dashboard',
  '/admin/patients': 'patients',
  '/admin/appointments': 'appointments',
  '/admin/encounters': 'opd',
  '/admin/token-board': 'token_board',
  '/admin/referrals': 'referrals',
  '/admin/treatment-plans': 'treatment_plans',
  '/admin/treatment-sessions': 'treatment_sessions',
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
}

function pageKeyForPath(to: string): string | undefined {
  const base = to.split('?')[0]
  if (base.startsWith('/admin/reports')) return 'reports'
  return PAGE_KEY_BY_PATH[base]
}

// ─── Sidebar ────────────────────────────────────────────────────────
function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const location = useLocation()
  const { can } = useCan()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { isEnabled } = usePageVisibility()
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({})

  const visibleSections = navSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (item.perm && !can(item.perm)) return false
        const pk = item.pageKey || pageKeyForPath(item.to)
        if (pk && pk !== 'page_management' && !isEnabled(pk as any)) return false
        return true
      }),
    }))
    .filter((section) => section.items.length > 0)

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
      <motion.aside
        animate={{ width: collapsed ? 80 : 280 }}
        className="hidden flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B1120] md:flex shadow-xs dark:shadow-2xl relative z-40 transition-colors duration-200"
      >
        {/* Logo & Toggle Header */}
        <div className={`flex h-16 shrink-0 items-center border-b border-slate-100 dark:border-slate-800/60 ${
          collapsed ? 'flex-col justify-center px-2 py-1 gap-1' : 'justify-between px-5'
        }`}>
          {collapsed ? (
            <div className="flex flex-col items-center justify-center w-full group">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={onToggle}
                    className="flex items-center justify-center p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all cursor-pointer group"
                    aria-label="Expand sidebar"
                  >
                    <HospitalLogoIcon className="h-8 w-8 transition-transform group-hover:scale-105" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12} className="bg-slate-900 text-white border-slate-800">
                  <p className="font-bold text-xs">Maitri Hospital (AHMS)</p>
                  <p className="text-[10px] text-slate-300">Click to expand sidebar</p>
                </TooltipContent>
              </Tooltip>
              <button
                onClick={onToggle}
                className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-0.5 rounded transition-colors cursor-pointer -mt-0.5"
                title="Expand sidebar"
              >
                <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 overflow-hidden">
                <HospitalLogoIcon className="h-8 w-8" />
                <div className="flex flex-col">
                  <span className="text-base font-extrabold text-slate-900 dark:text-white tracking-wide leading-none">AHMS</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-teal-400 uppercase tracking-widest mt-1">Maitri Hospital</span>
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={onToggle}
                    className="rounded-xl p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                    aria-label="Collapse sidebar"
                  >
                    <ChevronRight className="h-4 w-4 rotate-180" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={12} className="bg-slate-900 text-white border-slate-800">
                  Collapse sidebar
                </TooltipContent>
              </Tooltip>
            </>
          )}
        </div>

        {/* Navigation */}
        <nav data-lenis-prevent className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {visibleSections.map((section) => (
            <div key={section.label}>
              {!collapsed && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mb-2 pl-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  {section.label}
                </motion.p>
              )}
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon
                  const hasChildren = Boolean(item.children && item.children.length > 0)
                  const isMainActive = (item as { end?: boolean }).end
                    ? location.pathname === item.to
                    : location.pathname.startsWith(item.to) && location.pathname !== '/admin'

                  // If item has expandable children and sidebar is not collapsed
                  if (hasChildren && !collapsed) {
                    const isExpanded = Boolean(expandedMenus[item.label])
                    return (
                      <div key={item.to} className="space-y-1">
                        <div
                          onClick={() => setExpandedMenus(prev => ({ ...prev, [item.label]: !isExpanded }))}
                          className={`group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-200 cursor-pointer ${
                            isMainActive
                              ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                              : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/50'
                          }`}
                        >
                          {/* Left vertical accent bar for active item */}
                          {isMainActive && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                          )}
                          <div className="flex items-center gap-3">
                            <Icon className={`relative z-10 h-5 w-5 transition-transform duration-200 ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200 group-hover:scale-105'}`} />
                            <span className="relative z-10 truncate">{item.label}</span>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-0' : '-rotate-90'} ${
                              isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-300'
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
                              className="overflow-hidden bg-slate-100/80 dark:bg-slate-900/70 rounded-2xl p-2 my-1.5 ml-1 mr-1 space-y-1 border border-slate-200/60 dark:border-slate-800/50"
                            >
                              {item.children?.filter((c) => !c.perm || can(c.perm)).map((child) => {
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
                                    className={`group flex items-center gap-2.5 rounded-xl py-2 px-3 text-sm transition-all ${
                                      isChildActive
                                        ? 'bg-slate-200/90 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-semibold shadow-2xs'
                                        : 'text-slate-800 hover:text-slate-950 hover:bg-slate-200/60 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/60 font-medium'
                                    }`}
                                  >
                                    {isChildActive ? (
                                      /* Open / Hollow ring dot for active page */
                                      <span className="h-2 w-2 rounded-full border-2 border-blue-600 dark:border-blue-400 shrink-0 inline-block mr-1" />
                                    ) : (
                                      /* Solid light-blue / slate dot for inactive page */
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

                  const navLink = (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={(item as { end?: boolean }).end}
                      className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-200 ${
                        isMainActive
                          ? 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs'
                          : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800/50 font-medium'
                      } ${collapsed ? 'justify-center' : ''}`}
                    >
                      {isMainActive && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-blue-600 dark:bg-blue-500 rounded-r-full" />
                      )}
                      <Icon className={`relative z-10 h-5 w-5 transition-transform duration-200 ${isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 group-hover:text-slate-800 dark:text-slate-400 dark:group-hover:text-slate-200 group-hover:scale-105'}`} />
                      {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
                    </NavLink>
                  )

                  if (collapsed) {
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
            <p className={`mb-2 pl-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${collapsed ? 'hidden' : 'block'}`}>
              Account
            </p>
            <div className="space-y-1">
              {collapsed ? (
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
    </TooltipProvider>
  )
}

// ─── Mobile Nav ─────────────────────────────────────────────────────
function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useCan()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { isEnabled } = usePageVisibility()
  const location = useLocation()
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({})

  const visibleSections = navSections
    .map((section) => ({ ...section, items: section.items.filter((item) => {
      if (item.perm && !can(item.perm)) return false
      const pk = item.pageKey || pageKeyForPath(item.to)
      if (pk && pk !== 'page_management' && !isEnabled(pk as any)) return false
      return true
    }) }))
    .filter((section) => section.items.length > 0)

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
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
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
            className="absolute left-0 top-0 flex h-full w-72 flex-col bg-white dark:bg-[#0B1120] border-r border-slate-200/90 dark:border-slate-800/80 shadow-2xl"
          >
            <div className="flex h-16 items-center justify-between px-6 border-b border-slate-100 dark:border-slate-800/60">
              <div className="flex items-center gap-3">
                <HospitalLogoIcon className="h-8 w-8" />
                <div className="flex flex-col">
                  <span className="text-base font-extrabold text-slate-900 dark:text-white tracking-wide leading-none">AHMS</span>
                  <span className="text-[10px] font-bold text-blue-600 dark:text-teal-400 uppercase tracking-widest mt-1">Maitri Hospital</span>
                </div>
              </div>
              <button onClick={onClose} className="rounded-xl p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80 cursor-pointer">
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
                      const isMainActive = (item as { end?: boolean }).end
                        ? location.pathname === item.to
                        : location.pathname.startsWith(item.to) && location.pathname !== '/admin'

                      if (hasChildren) {
                        const isExpanded = Boolean(expandedMenus[item.label])
                        return (
                          <div key={item.to} className="space-y-1">
                            <div
                              onClick={() => setExpandedMenus(prev => ({ ...prev, [item.label]: !isExpanded }))}
                              className={`group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                                isMainActive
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
                                className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-0' : '-rotate-90'} ${
                                  isMainActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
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
                                  {item.children?.filter((c) => !c.perm || can(c.perm)).map((child) => {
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
                                        className={`group flex items-center gap-2.5 rounded-xl py-2 px-3 text-sm transition-all ${
                                          isChildActive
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
                            `group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                              isActive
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
function Topbar({ onMenuClick, notifications, setNotifications }: { onMenuClick: () => void, notifications: any[], setNotifications: React.Dispatch<React.SetStateAction<any[]>> }) {
  const { user, logout } = useAuth()
  const { can } = useCan()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ patients: any[]; referrals: any[]; bills: any[] }>({ patients: [], referrals: [], bills: [] })
  const [showResults, setShowResults] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const timerRef = useRef<any>(undefined)
  const searchBoxRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const profileBoxRef = useRef<HTMLDivElement>(null)
  const notifBoxRef = useRef<HTMLDivElement>(null)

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
      if (notifBoxRef.current && !notifBoxRef.current.contains(e.target as Node)) setNotifOpen(false)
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

  type NavItem = {
    to: string;
    label: string;
    icon: React.ElementType;
    perm?: string;
    end?: boolean;
  };

  const availablePages = navSections
    .flatMap(section => section.items as readonly NavItem[])
    .filter(item => !item.perm || can(item.perm as any))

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
      if (opt.type === 'page') goTo((opt.data as NavItem).to);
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

  const goTo = (path: string) => { setShowResults(false); setQuery(''); setSelectedIndex(0); navigate(path) }
  const total = results.patients.length + results.referrals.length + results.bills.length

  const initials = user?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'A'
  
  let currentIndex = 0;

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-4 md:px-8 backdrop-blur-md shadow-xs">
      {/* Mobile hamburger */}
      <div className="flex items-center gap-4 md:hidden">
        <button onClick={onMenuClick} className="rounded-xl p-2 text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs transition-all active:scale-95">
          <Menu className="h-5 w-5" />
        </button>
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
      <div className="ml-auto flex items-center gap-2 md:gap-2.5">
        {/* AI Assistance Button */}
        <button
          onClick={() => setAiModalOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#1c3066] to-[#0d9488] hover:from-[#162752] hover:to-[#0b7d72] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all cursor-pointer"
          title="AyurBot Clinical AI Assistance"
        >
          <Sparkles className="h-3.5 w-3.5 text-teal-300 animate-pulse" />
          <span className="hidden sm:inline">AI Assistance</span>
        </button>

        {/* Appointments Calendar shortcut */}
        <button
          onClick={() => navigate('/admin/appointments')}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          title="Appointments Calendar"
        >
          <Calendar className="h-4 w-4" />
        </button>

        {/* Settings shortcut */}
        <button
          onClick={() => navigate('/admin/profile')}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          title="Settings"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Theme Toggle (Moon/Sun) */}
        <ThemeToggle />

        {/* Notification bell with red dot */}
        <div ref={notifBoxRef} className="relative">
          <button
            onClick={() => {
              setNotifOpen(!notifOpen)
              if (!notifOpen) {
                setNotifications(prev => prev.map(n => ({ ...n, read: true })))
              }
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
          </button>
          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-[calc(100%+12px)] z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-0 shadow-2xl origin-top-right overflow-hidden flex flex-col max-h-[24rem]"
              >
                <div className="flex items-center justify-between border-b border-border bg-muted/30 px-4 py-3">
                  <span className="font-bold text-foreground">Notifications</span>
                  {notifications.length > 0 && (
                    <button onClick={() => setNotifications([])} className="text-xs font-medium text-emerald-600 hover:text-emerald-700">Clear All</button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto p-2">
                  {notifications.length === 0 ? (
                    <div className="py-8 text-center">
                      <p className="text-sm font-medium text-muted-foreground">No notifications</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {notifications.map((n) => (
                        <div key={n.id} className={`flex flex-col gap-1 rounded-xl p-3 text-sm transition-colors ${n.read ? 'bg-transparent' : 'bg-emerald-50/50 dark:bg-emerald-950/20'}`}>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">{n.title}</span>
                            <span className="text-[10px] text-muted-foreground">{new Date(n.time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                          </div>
                          <span className="text-xs text-muted-foreground leading-tight">{n.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Profile Avatar Icon */}
        <div ref={profileBoxRef} className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex h-9 w-9 items-center justify-center rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-indigo-100 to-teal-100 dark:from-slate-800 dark:to-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs shadow-xs hover:ring-2 hover:ring-[#25388c]/20 transition-all cursor-pointer"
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

      {/* AI Assistance Modal */}
      <AnimatePresence>
        {aiModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-xl rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1c3066] to-[#0d9488] text-white shadow-md">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-base">Ayurvedic Clinical AI Assistant</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">CCRAS protocols, Prakriti Pariksha & formulary intelligence</p>
                  </div>
                </div>
                <button
                  onClick={() => setAiModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Quick Clinical Guidance</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { title: 'Dosha Imbalance Matrix', desc: 'Identify Vata, Pitta, Kapha vikriti signs' },
                    { title: 'Panchakarma Protocols', desc: 'Pre-requisites for Vamana & Virechana' },
                    { title: 'Classical Rasayana Dosing', desc: 'Amalaki & Ashwagandha combinations' },
                    { title: 'OPD Queue Management', desc: 'Token routing by clinical urgency' },
                  ].map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => toast.info(`${item.title}: Active protocol loaded in consultation guidelines.`)}
                      className="flex flex-col text-left p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-teal-50 dark:hover:bg-teal-950/30 hover:border-teal-200 transition-all cursor-pointer group"
                    >
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300">{item.title}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Ask AyurBot anything (e.g. Shirodhara oil temperature, Triphala dosage)..."
                      className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-teal-600"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          toast.success('AyurBot Assistant:', {
                            description: 'According to Charaka Samhita, lukewarm Ksheerabala Taila (38°C) is indicated for Vataja Shiro-roga with 45-min duration.'
                          })
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        toast.success('AyurBot Assistant:', {
                          description: 'According to Charaka Samhita, lukewarm Ksheerabala Taila (38°C) is indicated for Vataja Shiro-roga with 45-min duration.'
                        })
                      }}
                      className="h-10 px-4 rounded-xl bg-[#25388c] hover:bg-[#1d2d73] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Ask
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </header>
  )
}

// ─── Main Layout ────────────────────────────────────────────────────
export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [notifications, setNotifications] = useState<any[]>(() => {
    try {
      const stored = localStorage.getItem('ahms_notifications')
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })
  const { token, user } = useAuth()

  useEffect(() => {
    try {
      localStorage.setItem('ahms_notifications', JSON.stringify(notifications))
    } catch {
      // ignore
    }
  }, [notifications])

  useEffect(() => {
    if (!token || !user) return

    // Only allow websocket connection for roles that handle live appointment notifications
    const allowedRoles = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST']
    if (!allowedRoles.includes(user.role_name)) return

    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    // Token travels in the Sec-WebSocket-Protocol subprotocol header instead
    // of the URL query string, so the JWT never lands in access logs.
    const wsUrl = `${wsProto}//${window.location.host}/ws`
    
    const ws = new WebSocket(wsUrl, [`ahms.${token}`])
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'NEW_APPOINTMENT') {
          try {
            const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'sine'
            osc.frequency.setValueAtTime(800, ctx.currentTime)
            osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1)
            gain.gain.setValueAtTime(0.5, ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2)
            osc.connect(gain)
            gain.connect(ctx.destination)
            osc.start()
            osc.stop(ctx.currentTime + 0.2)
          } catch (e) { /* ignore audio error */ }

          setNotifications(prev => [{
            id: Date.now(),
            title: 'New Appointment',
            message: `Token ${data.token_number} for ${data.patient_name} on ${data.appointment_date}`,
            time: new Date().toISOString(),
            read: false
          }, ...prev])

          toast.success(`New Appointment Booked`, {
            description: `Token ${data.token_number} for ${data.patient_name} on ${data.appointment_date}`,
          })
          window.dispatchEvent(new CustomEvent('appointment_updated'))
        } else if (data.type === 'appointment_updated') {
          window.dispatchEvent(new CustomEvent('appointment_updated'))
        } else if (data.type === 'encounter_created' || data.type === 'encounter_updated') {
          window.dispatchEvent(new CustomEvent('encounter_updated'))
        }
      } catch (e) {
        console.error('WebSocket parse error:', e)
      }
    }

    return () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING) {
        try {
          ws.close()
        } catch {
          // ignore
        }
      }
    }
  }, [token, user?.role_name])

  return (
    <div className="flex h-screen overflow-hidden bg-[#f8fafc] dark:bg-slate-950" data-lenis-prevent>
      <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(v => !v)} />
      <MobileNav open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col relative">
        <div className="absolute top-0 inset-x-0 h-64 bg-gradient-to-b from-white to-transparent pointer-events-none -z-10" />
        <Topbar onMenuClick={() => setMenuOpen(v => !v)} notifications={notifications} setNotifications={setNotifications} />
        <main data-lenis-prevent className="flex-1 overflow-y-auto p-4 md:p-8 scroll-smooth">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export function AdminProtected({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth()
  if (!token) return <Navigate to="/login" replace />
  if (user?.role_name === 'PATIENT') return <Navigate to="/portal" replace />
  if (user?.must_change_password) return <ForceChangePassword />
  return <>{children}</>
}
