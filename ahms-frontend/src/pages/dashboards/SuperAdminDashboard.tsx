import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Building2, Users, ShieldCheck, Settings, FileText, Activity,
  BarChart3, UserPlus, Sliders, Lock
} from 'lucide-react'
import { api, errorMessage, reportsApi } from '../../lib/api'
import { StatCard, CompactMetricCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray, formatINR } from '../../components/dashboard/dashboardHelpers'

interface AuditEntry {
  id: string
  user_name: string
  action: string
  entity_type: string
  entity_id?: string
  ip_address?: string
  created_at: string
}

interface PageSettingRow {
  page_key: string
  page_name: string
  category: string
  enabled: boolean
}

interface UserRow {
  id: string
  role_name: string
  is_active: boolean
}

interface RoleRow {
  id: string
  name: string
  display_name: string
  permissions?: { id: string; name: string }[]
}

export default function SuperAdminDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [dashSummary, setDashSummary] = useState<any>(null)
  const [users, setUsers] = useState<UserRow[]>([])
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [pageSettings, setPageSettings] = useState<PageSettingRow[]>([])
  const [reportSummary, setReportSummary] = useState<any>(null)

  const loadData = async () => {
    try {
      setError('')
      if (!dashSummary) setLoading(true)
      else setRefreshing(true)

      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const from = thirtyDaysAgo.toISOString().split('T')[0]
      const to = new Date().toISOString().split('T')[0]

      const [dashRes, usersRes, rolesRes, deptRes, auditRes, pagesRes, repRes] = await Promise.allSettled([
        api.get('/dashboard'),
        api.get('/users'),
        api.get('/roles'),
        api.get('/departments'),
        api.get('/audit-logs'),
        api.get('/page-settings'),
        reportsApi.getSummary({ from, to }),
      ])

      if (dashRes.status === 'fulfilled') setDashSummary(dashRes.value.data.data)
      if (usersRes.status === 'fulfilled') setUsers(extractArray<UserRow>(usersRes.value.data))
      if (rolesRes.status === 'fulfilled') setRoles(extractArray<RoleRow>(rolesRes.value.data))
      if (deptRes.status === 'fulfilled') setDepartments(extractArray(deptRes.value.data))
      if (auditRes.status === 'fulfilled') setAuditLogs(extractArray<AuditEntry>(auditRes.value.data))
      if (pagesRes.status === 'fulfilled') setPageSettings(extractArray<PageSettingRow>(pagesRes.value.data))
      if (repRes.status === 'fulfilled') setReportSummary(repRes.value.data || null)
    } catch (err) {
      setError(errorMessage(err, 'Failed to load system administration metrics'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const activeUsers = users.filter((u) => u.is_active).length
  const inactiveUsers = Math.max(0, users.length - activeUsers)
  const enabledPages = pageSettings.filter((p) => p.enabled).length
  const disabledPages = Math.max(0, pageSettings.length - enabledPages)
  const activeDepts = departments.filter((d) => d.is_active !== false).length

  const moduleStatusDonut = useMemo(() => [
    { name: 'Enabled Modules', value: enabledPages, color: '#10b981' },
    { name: 'Disabled Modules', value: disabledPages, color: '#ef4444' },
  ], [enabledPages, disabledPages])

  const auditActionDonut = useMemo(() => {
    const authCount = auditLogs.filter((l) => l.action.startsWith('auth')).length
    const createCount = auditLogs.filter((l) => l.action.includes('create')).length
    const updateCount = auditLogs.filter((l) => l.action.includes('update') || l.action.includes('status') || l.action.includes('payment')).length
    const otherCount = Math.max(0, auditLogs.length - authCount - createCount - updateCount)
    return [
      { name: 'Auth', value: authCount, color: '#6366f1' },
      { name: 'Creates', value: createCount, color: '#10b981' },
      { name: 'Updates', value: updateCount, color: '#25388c' },
      { name: 'Other', value: otherCount, color: '#94a3b8' },
    ]
  }, [auditLogs])

  if (loading && !dashSummary) {
    return <DashboardLoading label="Loading System Control Center..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Super Admin Control Center"
        subtitle="System-wide governance, user access, global configuration, and audit monitoring"
        badge="System Level"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: '+ Add Staff', to: '/admin/users/new', icon: UserPlus, perm: 'user.create', variant: 'primary' },
          { label: 'Roles & Permissions', to: '/admin/roles', icon: ShieldCheck, perm: 'role.manage' },
          { label: 'Page Management', to: '/admin/page-management', icon: Sliders, perm: 'config.manage' },
          { label: 'Audit Logs', to: '/admin/audit', icon: FileText, perm: 'audit.view' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Active Departments"
          value={activeDepts || dashSummary?.department_count || 0}
          subtitle={`${departments.length} total departments configured`}
          icon={Building2}
          accent="blue"
          badge="Hospital Units"
          to="/admin/departments"
        />
        <StatCard
          title="Staff Users"
          value={users.length}
          subtitle={`${activeUsers} active · ${inactiveUsers} inactive`}
          icon={Users}
          accent="emerald"
          badge={`${activeUsers} Active`}
          to="/admin/users"
        />
        <StatCard
          title="Enabled Modules"
          value={`${enabledPages}/${pageSettings.length}`}
          subtitle="Global page visibility toggles"
          icon={Settings}
          accent="amber"
          badge={disabledPages > 0 ? `${disabledPages} Hidden` : 'All Active'}
          badgeActive={disabledPages > 0}
          to="/admin/page-management"
        />
        <StatCard
          title="System Audit Events"
          value={auditLogs.length}
          subtitle="Recent tracked security & data actions"
          icon={Activity}
          accent="purple"
          badge="Live Trail"
          to="/admin/audit"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <CompactMetricCard label="System Roles" value={roles.length} icon={ShieldCheck} iconWrapClass="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" to="/admin/roles" />
        <CompactMetricCard label="Today Patients" value={dashSummary?.todays_patients_count ?? 0} icon={Users} iconWrapClass="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" to="/admin/patients" />
        <CompactMetricCard label="Today Appts" value={dashSummary?.todays_appointments_count ?? 0} icon={Activity} iconWrapClass="bg-blue-50 text-[#25388c] dark:bg-blue-950/40 dark:text-blue-300" to="/admin/appointments" />
        <CompactMetricCard label="Active Doctors" value={dashSummary?.active_doctors_count ?? 0} icon={Users} iconWrapClass="bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300" to="/admin/doctors" />
        <CompactMetricCard label="30d Revenue" value={formatINR(reportSummary?.total_revenue ?? 0)} icon={BarChart3} iconWrapClass="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" to="/admin/reports" />
        <CompactMetricCard label="Active IPD" value={reportSummary?.current_ipd ?? 0} icon={Building2} iconWrapClass="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" to="/admin/admissions" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardDonutCard
          title="Global Module Visibility"
          subtitle="Controlled via Page Management"
          centerValue={pageSettings.length}
          centerLabel="Modules"
          items={moduleStatusDonut}
          badge={
            <Link to="/admin/page-management" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              Configure →
            </Link>
          }
        />

        <DashboardDonutCard
          title="Audit Activity Breakdown"
          subtitle="Recent security & CRUD events"
          centerValue={auditLogs.length}
          centerLabel="Events"
          items={auditActionDonut}
          badge={
            <Link to="/admin/audit" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              View Trail →
            </Link>
          }
        />

        <ActivityFeed
          title="Role Governance"
          subtitle="Seeded access control roles"
          viewAllTo="/admin/roles"
          viewAllLabel="Manage Roles →"
          emptyIcon={<Lock className="h-6 w-6 text-slate-300" />}
          emptyTitle="No roles found"
          items={roles.slice(0, 5).map((r) => ({
            id: r.id,
            badgeText: r.name.slice(0, 2),
            title: r.display_name || r.name,
            subtitle: `${r.permissions?.length ?? 0} permissions assigned`,
            status: r.name === 'SUPER_ADMIN' ? 'ACTIVE' : undefined,
            to: '/admin/roles',
          }))}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Recent System Activity & Audit Logs"
          subtitle="Latest recorded actions across all modules"
          viewAllTo="/admin/audit"
          viewAllLabel="Open Audit Logs →"
          emptyTitle="No recent audit events"
          items={auditLogs.slice(0, 6).map((log) => ({
            id: log.id,
            badgeText: log.entity_type?.slice(0, 3).toUpperCase() || 'SYS',
            title: `${log.user_name || 'System'} — ${log.action}`,
            subtitle: `${log.entity_type}${log.ip_address ? ` · ${log.ip_address}` : ''} · ${new Date(log.created_at).toLocaleString()}`,
            status: log.action.startsWith('auth') ? 'PROCESSING' : 'COMPLETED',
          }))}
        />

        <ActivityFeed
          title="Global Configuration Status"
          subtitle="Module enablement & visibility state"
          viewAllTo="/admin/page-management"
          viewAllLabel="Page Management →"
          emptyTitle="No page settings loaded"
          items={pageSettings.slice(0, 6).map((p) => ({
            id: p.page_key,
            badgeText: p.enabled ? 'ON' : 'OFF',
            badgeClass: p.enabled
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
            title: p.page_name,
            subtitle: `${p.category} · ${p.page_key}`,
            status: p.enabled ? 'ACTIVE' : 'CANCELLED',
            to: '/admin/page-management',
          }))}
        />
      </div>
    </div>
  )
}

