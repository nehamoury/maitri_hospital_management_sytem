import { useState, useEffect, useMemo, useRef } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import PharmacistDashboard from '../../dashboards/PharmacistDashboard'
import type { ReportFilters as Filters } from '@/lib/api'
import { reportsApi, api } from '@/lib/api'
import { ReportFilters } from './components/ReportFilters'
import { SummaryCards } from './components/SummaryCards'
import { SummaryOverview } from './components/SummaryOverview'
import { RevenueChart } from './components/RevenueChart'
import { DepartmentDistribution } from './components/DepartmentDistribution'
import { ReportTable } from './components/ReportTable'
import { ExportButtons } from './components/ExportButtons'
import {
  Loader2,
  ShieldAlert,
  Pill,
  AlertTriangle,
  Users,
  Stethoscope,
  BriefcaseMedical,
  ArrowLeftRight,
  PackageCheck,
  IndianRupee,
  Activity,
  CheckCircle2,
  Layers,
  RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, Card } from '@/components/ui'
import { cn } from '@/lib/utils'

const TABS = [
  { id: 'summary', label: 'Summary Overview', desc: 'Overall hospital clinical volumes, financial totals, and bed utilization.' },
  { id: 'department-distribution', label: 'Department Distribution', desc: 'Clinical workload and patient footfall across Ayurvedic departments.' },
  { id: 'revenue', label: 'Revenue Trends', desc: 'Financial collections, billings, discounts, and receivables by time period.' },
  { id: 'pharmacy-dispensing', label: 'Pharmacy Dispensing', desc: 'Audit log of medicines prescribed vs dispensed to patients.' },
  { id: 'pharmacy-stock', label: 'Pharmacy Stock Ledger', desc: 'Inventory status, batch numbers, low stock alerts, and expiration tracking.' },
  { id: 'doctors', label: 'Practitioner Performance', desc: 'Doctor clinical consultations, patient volumes, and revenue contribution.' },
  { id: 'patients', label: 'Patient Demographics', desc: 'Patient registrations, visit patterns, gender distribution, and age categories.' },
  { id: 'panchakarma', label: 'Panchakarma Cycles', desc: 'Ayurvedic therapy plans, session completions, and therapist workload.' },
  { id: 'referrals', label: 'Referrals & Affiliates', desc: 'Internal and external patient referrals, department pathways, and fulfillment status.' },
  { id: 'pharmacy-purchase', label: 'Purchase Register', desc: 'Supplier purchase lines with batch, quantity, unit cost and line totals.' },
  { id: 'pharmacy-sales', label: 'Sales Register', desc: 'Completed dispensing lines with revenue, weighted cost and margin.' },
  { id: 'pharmacy-valuation', label: 'Stock Valuation', desc: 'Live batch stock valued at weighted cost and retail, with unrealised margin.' },
]

// Reports a pharmacist may open. The sidebar hides the rest, and this list
// keeps a direct URL from rendering a hospital-wide report.
const PHARMACY_REPORT_IDS = new Set([
  'pharmacy-dispensing',
  'pharmacy-stock',
  'pharmacy-purchase',
  'pharmacy-sales',
  'pharmacy-valuation',
])

export default function Reports() {
  const { reportType } = useParams<{ reportType?: string }>()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const isPharmacist = user?.role_name === 'PHARMACIST'

  const tabs = useMemo(
    () => (isPharmacist ? TABS.filter((t) => PHARMACY_REPORT_IDS.has(t.id)) : TABS),
    [isPharmacist],
  )
  const defaultTab = tabs[0]?.id ?? 'summary'

  // Determine active tab from URL param (:reportType) or query (?tab=) or the
  // first tab this role is allowed to see.
  const activeTab = useMemo(() => {
    if (reportType && tabs.some((t) => t.id === reportType)) {
      return reportType
    }
    const queryTab = searchParams.get('tab')
    if (queryTab && tabs.some((t) => t.id === queryTab)) {
      return queryTab
    }
    return defaultTab
  }, [reportType, searchParams, tabs, defaultTab])

  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState<any>(null)
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([])
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const fetchRef = useRef<(silent?: boolean) => Promise<void>>(async () => {})

  // Set default dates: Last 30 days
  const [filters, setFilters] = useState<Filters>(() => {
    const today = new Date()
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(today.getDate() - 30)
    return {
      from: thirtyDaysAgo.toISOString().split('T')[0],
      to: today.toISOString().split('T')[0],
      group_by: 'day',
      expiry_days: 30,
    }
  })

  const sanitizedFilters = useMemo(() => {
    const copy = { ...filters }
    if (!['department-distribution', 'doctors'].includes(activeTab)) {
      delete copy.department_id
    }
    return copy
  }, [filters, activeTab])

  useEffect(() => {
    api
      .get('/departments')
      .then((res) => {
        if (res.data?.data) {
          setDepartments(res.data.data)
        }
      })
      .catch(console.error)
  }, [])

  useEffect(() => {
    fetchReport()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, filters.from, filters.to, filters.department_id, filters.group_by, filters.expiry_days])

  const fetchReport = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      let data
      switch (activeTab) {
        case 'summary':
          data = await reportsApi.getSummary(sanitizedFilters)
          break
        case 'department-distribution':
          data = await reportsApi.getDepartmentDistribution(sanitizedFilters)
          break
        case 'revenue':
          data = await reportsApi.getRevenue(sanitizedFilters)
          break
        case 'pharmacy-dispensing':
          data = await reportsApi.getPharmacyDispensing(sanitizedFilters)
          break
        case 'pharmacy-stock':
          data = await reportsApi.getPharmacyStock(sanitizedFilters)
          break
        case 'doctors':
          data = await reportsApi.getDoctors(sanitizedFilters)
          break
        case 'patients':
          data = await reportsApi.getPatients(sanitizedFilters)
          break
        case 'panchakarma':
          data = await reportsApi.getPanchakarma(sanitizedFilters)
          break
        case 'referrals':
          data = await reportsApi.getReferrals(sanitizedFilters)
          break
        case 'pharmacy-purchase':
          data = await reportsApi.getPurchaseRegister(sanitizedFilters)
          break
        case 'pharmacy-sales':
          data = await reportsApi.getSalesRegister(sanitizedFilters)
          break
        case 'pharmacy-valuation':
          data = await reportsApi.getStockValuation(sanitizedFilters)
          break
      }
      setReportData(data?.data || null)
      setLastUpdated(new Date())
    } catch (err: any) {
      if (!silent) toast.error('Failed to load report data')
      console.error(err)
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // Keep the newest fetchReport in a ref so the live-refresh loop below never
  // captures a stale activeTab / date range.
  useEffect(() => {
    fetchRef.current = fetchReport
  })

  // Live refresh: re-fetch the active report every 20s while the tab is
  // visible, and immediately when the user returns to the tab/window.
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void fetchRef.current(true)
    }
    const timer = window.setInterval(refreshIfVisible, 20000)
    window.addEventListener('focus', refreshIfVisible)
    document.addEventListener('visibilitychange', refreshIfVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshIfVisible)
      document.removeEventListener('visibilitychange', refreshIfVisible)
    }
  }, [])

  if (activeTab === 'pharmacy-sales') {
    return <PharmacistDashboard />
  }

  const currentTabInfo = tabs.find((t) => t.id === activeTab) || tabs[0] || TABS[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title={currentTabInfo.label}
        subtitle={currentTabInfo.desc}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span
              title="Auto-refreshes every 20 seconds while this page is open (and immediately when you return to the tab)"
              className="flex h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>Live</span>
              {lastUpdated && (
                <span className="font-normal text-emerald-600/80 dark:text-emerald-500/80">
                  {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </span>
            <button
              onClick={() => fetchReport()}
              disabled={loading}
              className="flex h-9 items-center gap-1.5 px-3 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-xs disabled:opacity-50"
              title="Refresh Report Data"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin text-primary')} />
              <span>Refresh</span>
            </button>
            {reportData && (
              <ExportButtons reportType={activeTab} filters={sanitizedFilters} />
            )}
          </div>
        }
      />

      {/* Report Filters */}
      <ReportFilters
        filters={filters}
        setFilters={setFilters}
        showDepartment={['department-distribution', 'doctors'].includes(activeTab)}
        showGroupBy={activeTab === 'revenue'}
        departments={departments}
      />

      {loading && !reportData ? (
        <div className="flex items-center justify-center p-16 bg-card rounded-2xl border border-border shadow-sm">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : reportData ? (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* TAB 1: SUMMARY OVERVIEW */}
          {activeTab === 'summary' && (
            <>
              <SummaryCards summary={reportData} />
              <SummaryOverview summary={reportData} />
            </>
          )}

              {/* TAB 2: DEPARTMENT DISTRIBUTION */}
              {activeTab === 'department-distribution' && (
                <>
                  <DepartmentDistribution report={reportData} />
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 3: REVENUE TRENDS */}
              {activeTab === 'revenue' && (
                <>
                  <RevenueChart report={reportData} />
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 4: PHARMACY DISPENSING */}
              {activeTab === 'pharmacy-dispensing' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <Pill size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Prescribed Items</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.total_items ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <PackageCheck size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Dispensed Quantity</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.total_qty ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                          <Activity size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Dispense Records</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.table?.rows?.length ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 5: PHARMACY STOCK LEDGER */}
              {activeTab === 'pharmacy-stock' && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                    <Card className="p-3.5 shadow-sm border-border">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Catalog Items</p>
                      <p className="text-xl font-bold text-foreground mt-1">{reportData.total ?? 0}</p>
                    </Card>
                    <Card className="p-3.5 shadow-sm border-amber-200 bg-amber-50/30 dark:bg-amber-950/20">
                      <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Low Stock</p>
                      <p className="text-xl font-bold text-amber-700 dark:text-amber-300 mt-1">{reportData.low ?? 0}</p>
                    </Card>
                    <Card className="p-3.5 shadow-sm border-red-200 bg-red-50/30 dark:bg-red-950/20">
                      <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-400">Out of Stock</p>
                      <p className="text-xl font-bold text-red-700 dark:text-red-300 mt-1">{reportData.out_of_stock ?? 0}</p>
                    </Card>
                    <Card className="p-3.5 shadow-sm border-amber-200 bg-amber-50/30 dark:bg-amber-950/20">
                      <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Near Expiry (30d)</p>
                      <p className="text-xl font-bold text-amber-700 dark:text-amber-300 mt-1">{reportData.near_expiry ?? 0}</p>
                    </Card>
                    <Card className="p-3.5 shadow-sm border-red-200 bg-red-50/30 dark:bg-red-950/20">
                      <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-400">Expired Medicines</p>
                      <p className="text-xl font-bold text-red-700 dark:text-red-300 mt-1">{reportData.expired ?? 0}</p>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 6: PRACTITIONER PERFORMANCE */}
              {activeTab === 'doctors' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400">
                          <Stethoscope size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Doctors Evaluated</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.rows?.length ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <Activity size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">OPD Consultations</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.total?.total_opd ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                          <Layers size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Procedures / IPD</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">
                            {(reportData.total?.total_ipd ?? 0) + (reportData.total?.total_procedures ?? 0)}
                          </p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <IndianRupee size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Doctor Revenue</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">
                            ₹{(reportData.total?.total_revenue ?? 0).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 7: PATIENT DEMOGRAPHICS */}
              {activeTab === 'patients' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <Users size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">New Registrations</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.new_registrations ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <Activity size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Visiting Patients</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.visiting_patients ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                          <CheckCircle2 size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Footfall</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">
                            {(reportData.new_registrations ?? 0) + (reportData.visiting_patients ?? 0)}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 8: PANCHAKARMA CYCLES */}
              {activeTab === 'panchakarma' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400">
                          <BriefcaseMedical size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Therapy Plans Created</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.plans_created ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <CheckCircle2 size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Sessions Completed</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.sessions_completed ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
                          <Layers size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Therapy Modalities</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">
                            {reportData.by_procedure?.length ?? 0}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 9: REFERRALS & AFFILIATES */}
              {activeTab === 'referrals' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                    <Card className="p-3.5 sm:p-4 shadow-sm border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-blue-50/70 to-card dark:from-blue-950/30 dark:to-card">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-900/60 dark:text-blue-300 shrink-0">
                          <ArrowLeftRight size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-blue-700/80 dark:text-blue-300/80 truncate">Total Referrals</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.created ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-3.5 sm:p-4 shadow-sm border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-amber-50/70 to-card dark:from-amber-950/30 dark:to-card">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-900/60 dark:text-amber-300 shrink-0">
                          <AlertTriangle size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-amber-700/80 dark:text-amber-300/80 truncate">Pending Review</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.pending ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-3.5 sm:p-4 shadow-sm border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-emerald-50/70 to-card dark:from-emerald-950/30 dark:to-card col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/60 dark:text-emerald-300 shrink-0">
                          <CheckCircle2 size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-emerald-700/80 dark:text-emerald-300/80 truncate">Completed Referrals</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.completed ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 10: PURCHASE REGISTER */}
              {activeTab === 'pharmacy-purchase' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <PackageCheck size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Purchase Lines</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.rows?.length ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <IndianRupee size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Total Purchase Value</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">₹{(reportData.total_value ?? 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 11: SALES REGISTER */}
              {activeTab === 'pharmacy-sales' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <Pill size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Sales Lines</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.rows?.length ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <IndianRupee size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Revenue</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">₹{(reportData.total_revenue ?? 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                          <Activity size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Margin</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">₹{(reportData.total_margin ?? 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}

              {/* TAB 12: STOCK VALUATION */}
              {activeTab === 'pharmacy-valuation' && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
                          <Layers size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Medicines In Stock</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">{reportData.rows?.length ?? 0}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
                          <IndianRupee size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Cost Value</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">₹{(reportData.total_cost ?? 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </Card>
                    <Card className="p-4 shadow-sm border-border col-span-2 md:col-span-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <IndianRupee size={20} />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-muted-foreground">Retail Value</p>
                          <p className="text-xl font-bold text-foreground mt-0.5">₹{(reportData.total_retail ?? 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </Card>
                  </div>
                  <ReportTable table={reportData.table} />
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-16 bg-card rounded-2xl border border-border shadow-sm text-center">
              <ShieldAlert className="h-10 w-10 text-muted-foreground/60 mb-2" />
              <p className="text-sm font-semibold text-foreground">Select a report</p>
              <p className="text-xs text-muted-foreground mt-1">
                Please select an analytics category from the sidebar navigation panel.
              </p>
            </div>
          )}
    </div>
  )
}
