import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BedDouble, Hospital, HeartPulse, ChefHat, ClipboardList } from 'lucide-react'
import { api, dietApi, errorMessage } from '../../lib/api'
import { StatCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray } from '../../components/dashboard/dashboardHelpers'
import { Card } from '../../components/ui'
import { cn } from '../../lib/utils'

export default function NurseDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [admissions, setAdmissions] = useState<any[]>([])
  const [wardOccupancy, setWardOccupancy] = useState<any[]>([])
  const [meals, setMeals] = useState<any[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (admissions.length === 0 && wardOccupancy.length === 0) setLoading(true)
      else setRefreshing(true)

      const [admRes, occRes, mealRes] = await Promise.allSettled([
        api.get('/admissions'),
        api.get('/wards/occupancy'),
        dietApi.getKitchenSheet(),
      ])

      if (admRes.status === 'fulfilled') setAdmissions(extractArray(admRes.value.data))
      if (occRes.status === 'fulfilled') setWardOccupancy(extractArray(occRes.value.data))
      if (mealRes.status === 'fulfilled') setMeals(extractArray(mealRes.value.data))
    } catch (err) {
      setError(errorMessage(err, 'Failed to load nursing station metrics'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const activeAdmissions = admissions.filter((a) => a.status === 'ADMITTED')
  const bedTotal = wardOccupancy.reduce((acc, w) => acc + (w.total_beds || 0), 0)
  const bedOccupied = wardOccupancy.reduce((acc, w) => acc + (w.occupied_beds || 0), 0)
  const bedAvailable = Math.max(0, bedTotal - bedOccupied)
  const bedPct = bedTotal > 0 ? Math.round((bedOccupied / bedTotal) * 100) : 0
  const pendingMeals = meals.filter((m) => m.status !== 'SERVED' && m.status !== 'CANCELLED')

  const bedDonut = useMemo(() => [
    { name: 'Occupied', value: bedOccupied, color: '#f59e0b' },
    { name: 'Available', value: bedAvailable, color: '#10b981' },
  ], [bedOccupied, bedAvailable])

  if (loading && admissions.length === 0 && wardOccupancy.length === 0) {
    return <DashboardLoading label="Loading Nursing Station..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Nursing Station Dashboard"
        subtitle="Admitted IPD patients, vitals & care notes, ward occupancy, and meal schedules"
        badge="Nursing Care"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'IPD Admissions', to: '/admin/admissions', icon: BedDouble, perm: 'admission.view', variant: 'primary' },
          { label: 'Wards & Beds', to: '/admin/wards', icon: Hospital, perm: 'ward.view' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Admitted Patients"
          value={activeAdmissions.length}
          subtitle="currently under IPD care"
          icon={HeartPulse}
          accent="blue"
          badge="Active IPD"
          to="/admin/admissions"
        />
        <StatCard
          title="Ward Bed Occupancy"
          value={`${bedOccupied}/${bedTotal}`}
          subtitle={`${bedAvailable} beds currently free`}
          icon={Hospital}
          accent="amber"
          badge={`${bedPct}% Occupied`}
          to="/admin/wards"
        />
        <StatCard
          title="Diet & Meal Schedule"
          value={pendingMeals.length}
          subtitle={`${meals.length} total meal orders today`}
          icon={ChefHat}
          accent="teal"
          badge={pendingMeals.length > 0 ? 'Pending Serve' : 'Completed'}
          badgeActive={pendingMeals.length > 0}
          to="/admin/admissions"
        />
        <StatCard
          title="Total IPD Records"
          value={admissions.length}
          subtitle="active & discharged admissions"
          icon={ClipboardList}
          accent="emerald"
          badge="Care Logs"
          to="/admin/admissions"
        />
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-foreground text-sm">IPD Medication Chart (MAR)</h3>
            <p className="text-xs text-muted-foreground">Open the nurse medication chart for admitted patients</p>
          </div>
          <Link to="/admin/admissions" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
            All Admissions →
          </Link>
        </div>
        {activeAdmissions.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">No patients currently admitted</div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activeAdmissions.slice(0, 9).map((a: any) => (
              <Link
                key={a.id}
                to={`/admin/nurse-medication-chart/${a.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 px-3 py-2.5 text-sm hover:border-teal-300 dark:hover:border-teal-700 transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-foreground truncate">{a.patient_name}</div>
                  <div className="text-xs text-muted-foreground truncate">{a.admission_no} · {a.ward_name || 'Ward'} {a.bed_no ? `· Bed ${a.bed_no}` : ''}</div>
                </div>
                <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">Open Chart →</span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardDonutCard
          title="Ward Bed Status"
          subtitle="Occupied vs available beds"
          centerValue={`${bedPct}%`}
          centerLabel="Occupied"
          items={bedDonut}
        />

        <div className="lg:col-span-2 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-foreground text-sm">Ward Occupancy Breakdown</h3>
              <p className="text-xs text-muted-foreground">Live bed availability by ward</p>
            </div>
            <Link to="/admin/wards" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              Open Wards →
            </Link>
          </div>
          <div className="space-y-3.5">
            {wardOccupancy.length > 0 ? (
              wardOccupancy.map((w) => {
                const pct = w.total_beds > 0 ? Math.round((w.occupied_beds / w.total_beds) * 100) : 0
                const color = pct >= 80 ? 'bg-rose-500' : pct >= 50 ? 'bg-amber-500' : 'bg-emerald-500'
                return (
                  <div key={w.ward_id} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-foreground">{w.ward_name}</span>
                      <span className="font-bold text-muted-foreground">{w.occupied_beds}/{w.total_beds} ({pct}%)</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={cn('h-full rounded-full transition-all duration-500', color)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="py-8 text-center text-xs text-muted-foreground">No ward occupancy data available</div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Admitted IPD Patients (Vitals & Notes)"
          subtitle="Open patient chart to record vitals, nursing notes, or diet orders"
          viewAllTo="/admin/admissions"
          viewAllLabel="All Admissions →"
          emptyTitle="No patients currently admitted"
          items={activeAdmissions.slice(0, 6).map((a) => ({
            id: a.id,
            badgeText: a.bed_no || 'IPD',
            title: `${a.patient_name} (${a.admission_no})`,
            subtitle: `${a.ward_name || 'Ward'} · Dr. ${a.doctor_name || 'Attending'}`,
            status: a.status,
            to: `/admin/admissions/${a.id}`,
          }))}
        />

        <ActivityFeed
          title="Today's Patient Meal Schedule"
          subtitle="Pathya / therapeutic meals for admitted patients"
          viewAllTo="/admin/admissions"
          viewAllLabel="IPD Charts →"
          emptyTitle="No meal orders scheduled today"
          items={meals.slice(0, 6).map((m) => ({
            id: m.id,
            badgeText: (m.meal_type || 'ML').slice(0, 3).toUpperCase(),
            title: m.patient_name || 'Admitted Patient',
            subtitle: `${m.ward_name || 'Ward'} · ${m.diet_type || m.special_instructions || 'Prescribed Diet'}`,
            status: m.status || 'PENDING',
          }))}
        />
      </div>
    </div>
  )
}

