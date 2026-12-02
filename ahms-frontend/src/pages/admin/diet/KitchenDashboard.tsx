import { useState, useEffect, useCallback } from 'react'
import { dietApi, openDocPrint, api } from '@/lib/api'
import type { MealOrder, WardOption, KitchenAdmission, DietPlan, DietFoodGroup } from './types'
import { MEAL_STATUS_CONFIG, MEAL_TYPE_CONFIG } from './types'
import { Input, Button } from '@/components/ui'
import { toast } from 'sonner'
import { Can } from '@/lib/can'
import FoodMaster from './FoodMaster'
import { PrescribeDietModal } from './components/PrescribeDietModal'
import { DietChart } from './components/DietChart'
import {
  ChefHat,
  RefreshCw,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Play,
  Plus,
  Ban,
  X,
  AlertCircle,
  Salad,
  ClipboardList,
  Bed,
  UtensilsCrossed,
  Search,
  Eye,
  Sparkles,
} from 'lucide-react'

interface ManualMealForm {
  admission_id: string
  meal_type: string
  scheduled_date: string
  special_instructions: string
}

export default function KitchenDashboard() {
  const [view, setView] = useState<'sheet' | 'plans' | 'master'>('sheet')
  const [meals, setMeals] = useState<MealOrder[]>([])
  const [plansSearch, setPlansSearch] = useState('')
  const [activePlanModal, setActivePlanModal] = useState<{ admissionId: string; patientId: string; plan?: DietPlan } | null>(null)
  const [chartModalPlan, setChartModalPlan] = useState<DietPlan | null>(null)
  const [allAdmissionsList, setAllAdmissionsList] = useState<any[]>([])
  const [foodGroups, setFoodGroups] = useState<DietFoodGroup[]>([])
  const [selectedItemsForMeal, setSelectedItemsForMeal] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)

  // Filters
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [mealType, setMealType] = useState<string>('')
  const [wardFilter, setWardFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')

  // Dynamic ward options (real wards with active admissions)
  const [wards, setWards] = useState<WardOption[]>([])
  const [wardLoading, setWardLoading] = useState(false)

  // Manual meal modal
  const [showAddMeal, setShowAddMeal] = useState(false)
  const [addMealForm, setAddMealForm] = useState<ManualMealForm>({
    admission_id: '',
    meal_type: 'BREAKFAST',
    scheduled_date: new Date().toISOString().split('T')[0],
    special_instructions: '',
  })
  const [admissions, setAdmissions] = useState<KitchenAdmission[]>([])
  const [submittingMeal, setSubmittingMeal] = useState(false)

  // Cancel meal modal
  const [cancelTarget, setCancelTarget] = useState<MealOrder | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = { date }
      if (mealType) params.meal_type = mealType
      if (wardFilter) params.ward_id = wardFilter
      const res = await dietApi.getKitchenSheet(params)
      if (res.data.success) {
        setMeals(res.data.data ?? [])
      }
    } catch {
      toast.error('Failed to load kitchen sheet')
    } finally {
      setLoading(false)
    }
  }, [date, mealType, wardFilter])

  useEffect(() => { load() }, [load])

  const loadWards = useCallback(async () => {
    setWardLoading(true)
    try {
      const res = await dietApi.getWardList()
      if (res.data.success) setWards(res.data.data ?? [])
    } catch {
      // Non-fatal: the sheet still loads; fall back to wards derived from data.
    } finally {
      setWardLoading(false)
    }
  }, [])

  useEffect(() => { loadWards() }, [loadWards])

  const loadAdmissionsAndPlans = useCallback(async () => {
    try {
      const [admRes, ipdRes] = await Promise.all([
        dietApi.getKitchenAdmissions(),
        api.get('/admissions?status=ADMITTED'),
      ])
      if (admRes.data.success) setAdmissions(admRes.data.data ?? [])
      if (ipdRes.data.success) setAllAdmissionsList(ipdRes.data.data?.admissions ?? [])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    loadAdmissionsAndPlans()
  }, [loadAdmissionsAndPlans])

  // Fallback ward options derived from the loaded sheet (by name).
  const fallbackWards: WardOption[] = meals
    .filter((m, i, arr) => arr.findIndex(x => x.ward_name === m.ward_name) === i)
    .map(m => ({ id: m.ward_name, code: m.ward_name, name: m.ward_name }))
  const wardOptions = wards.length > 0 ? wards : fallbackWards

  const openAddMeal = async () => {
    setShowAddMeal(true)
    setAddMealForm(f => ({ ...f, scheduled_date: date }))
    setSelectedItemsForMeal({})
    try {
      const [res, groupRes] = await Promise.all([
        dietApi.getKitchenAdmissions(),
        dietApi.listFoodGroups(true),
      ])
      if (res.data.success) setAdmissions(res.data.data ?? [])
      if (groupRes.data.success) setFoodGroups(groupRes.data.data ?? [])
    } catch {
      setAdmissions([])
      toast.error('Failed to load admissions for manual ordering')
    }
  }

  const loadPrescribedMenuForSelectedMeal = async () => {
    if (!addMealForm.admission_id) {
      toast.error('Please select a patient first')
      return
    }
    const adm = admissions.find(a => a.admission_id === addMealForm.admission_id)
    if (!adm || !adm.diet_plan_id) {
      toast.info('No active diet plan found for this patient')
      return
    }
    try {
      const res = await dietApi.getDietPlanMenu(adm.diet_plan_id)
      if (res.data.success && res.data.data?.days?.length > 0) {
        const todayMenu = res.data.data.days[0]
        const mealMenu = todayMenu.meals?.find((m: any) => m.meal_type === addMealForm.meal_type)
        if (mealMenu && mealMenu.groups?.length > 0) {
          const itemNames: string[] = []
          const nextSelected: Record<string, boolean> = {}
          mealMenu.groups.forEach((g: any) => {
            (g.items || []).forEach((it: any) => {
              if (it.text) {
                itemNames.push(it.text)
                nextSelected[it.text] = true
              }
            })
          })
          setSelectedItemsForMeal(nextSelected)
          setAddMealForm(f => ({
            ...f,
            special_instructions: `Prescribed: ${itemNames.join(', ')}`
          }))
          toast.success(`Loaded ${itemNames.length} items from prescribed diet plan`)
          return
        }
      }
      toast.info(`No specific menu recorded for ${addMealForm.meal_type}`)
    } catch {
      toast.error('Could not load prescribed menu')
    }
  }

  const openConfigureMeals = async (admId: string, patId: string) => {
    try {
      const res = await dietApi.getActiveDietPlan(admId)
      if (res.data.success && res.data.data) {
        setActivePlanModal({
          admissionId: admId,
          patientId: patId,
          plan: res.data.data,
        })
      } else {
        setActivePlanModal({
          admissionId: admId,
          patientId: patId,
        })
      }
    } catch {
      setActivePlanModal({
        admissionId: admId,
        patientId: patId,
      })
    }
  }

  const openViewChart = async (admId: string) => {
    try {
      const res = await dietApi.getActiveDietPlan(admId)
      if (res.data.success && res.data.data) {
        setChartModalPlan(res.data.data)
      } else {
        toast.error('Could not load active diet plan for this patient')
      }
    } catch {
      toast.error('Could not load diet chart')
    }
  }

  const submitManualMeal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addMealForm.admission_id) {
      toast.error('Select a patient/admission')
      return
    }
    setSubmittingMeal(true)
    try {
      const res = await dietApi.createManualMeal({
        admission_id: addMealForm.admission_id,
        meal_type: addMealForm.meal_type,
        scheduled_date: addMealForm.scheduled_date || undefined,
        special_instructions: addMealForm.special_instructions || undefined,
      })
      if (res.data.success) {
        toast.success('Meal order added')
        setShowAddMeal(false)
        load()
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Failed to add meal order'
      toast.error(msg)
    } finally {
      setSubmittingMeal(false)
    }
  }

  const confirmCancelMeal = async () => {
    if (!cancelTarget) return
    if (!cancelReason.trim()) {
      toast.error('Cancellation reason is required')
      return
    }
    setCancelling(true)
    try {
      const res = await dietApi.cancelMeal(cancelTarget.id, cancelReason.trim())
      if (res.data.success) {
        toast.success('Meal order cancelled')
        setCancelTarget(null)
        setCancelReason('')
        load()
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Failed to cancel meal'
      toast.error(msg)
    } finally {
      setCancelling(false)
    }
  }

  const triggerGeneration = async () => {
    setGenerating(true)
    try {
      const res = await dietApi.generateDailyMeals(date)
      if (res.data.success) {
        toast.success(`Generated ${res.data.data.count} meal orders for ${date}`)
        load()
        loadWards()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to trigger meal orders generation')
    } finally {
      setGenerating(false)
    }
  }

  const updateStatus = async (id: string, status: string) => {
    try {
      await dietApi.updateMealStatus(id, status)
      toast.success(`Meal marked as ${status.toLowerCase()}`)
      load()
    } catch (err: any) {
      const msg = err.response?.data?.error || `Failed to mark as ${status.toLowerCase()}`
      toast.error(msg)
    }
  }

  // Local status view filter
  const filteredMeals = statusFilter
    ? meals.filter(m => m.status === statusFilter)
    : meals

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
            <ChefHat size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Kitchen & Diet Dashboard</h1>
            <p className="text-sm text-muted-foreground">Manage active IPD meals, schedules, and serving logs.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Can permission="diet.serve">
            <Button variant="secondary" onClick={openAddMeal}>
              <Plus size={14} className="mr-1.5 text-teal-600" />
              Add Meal
            </Button>
          </Can>
          <Can permission="diet.manage">
            <Button variant="secondary" onClick={triggerGeneration} disabled={generating}>
              <Play size={14} className="mr-1.5 text-orange-600" />
              {generating ? 'Generating...' : 'Generate Daily Meals'}
            </Button>
          </Can>
          <Button variant="ghost" onClick={load}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </Button>
        </div>
      </div>

      {/* Module tabs: kitchen operations vs diet plans vs food master */}
      <div className="flex gap-2 border-b border-border pb-1 overflow-x-auto whitespace-nowrap scrollbar-none">
        <button
          type="button"
          onClick={() => setView('sheet')}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-bold transition-colors ${
            view === 'sheet' ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200 border-b-2 border-teal-600' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <ClipboardList size={14} /> Kitchen Sheet
        </button>
        <button
          type="button"
          onClick={() => { setView('plans'); loadAdmissionsAndPlans() }}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-bold transition-colors ${
            view === 'plans' ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200 border-b-2 border-teal-600' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <UtensilsCrossed size={14} /> Diet Plans & Regimens
        </button>
        <button
          type="button"
          onClick={() => setView('master')}
          className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-bold transition-colors ${
            view === 'master' ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200 border-b-2 border-teal-600' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Salad size={14} /> Food Master
        </button>
      </div>

      {view === 'master' ? <FoodMaster /> : view === 'plans' ? (
        <div className="space-y-5">
          {/* Diet Plans Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <UtensilsCrossed size={18} className="text-teal-600" /> Patient Diet Plans & Group-Wise Menus
              </h2>
              <p className="text-xs text-muted-foreground">
                Prescribe Ayurvedic diet regimens, configure day-wise meals (Breakfast, Lunch, Dinner with Group A/B/C/D), and monitor active patient nutrition.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={loadAdmissionsAndPlans} title="Refresh">
                <RefreshCw size={14} />
              </Button>
              {allAdmissionsList.length > 0 && (
                <Button
                  variant="primary"
                  onClick={() => {
                    const first = allAdmissionsList[0]
                    setActivePlanModal({
                      admissionId: first.id,
                      patientId: first.patient_id,
                    })
                  }}
                >
                  <Plus size={14} className="mr-1.5" /> Prescribe Diet Plan
                </Button>
              )}
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Total Admitted Patients</span>
                <Bed size={16} className="text-blue-600" />
              </div>
              <p className="text-2xl font-bold text-foreground mt-2">{Math.max(allAdmissionsList.length, admissions.length)}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">Currently occupying IPD beds</p>
            </div>
            <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-teal-800 dark:text-teal-300">Active Diet Regimens</span>
                <UtensilsCrossed size={16} className="text-teal-600" />
              </div>
              <p className="text-2xl font-bold text-teal-800 dark:text-teal-200 mt-2">{admissions.length}</p>
              <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">With configured diet plan & schedule</p>
            </div>
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 dark:border-amber-900 dark:bg-amber-950/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-800 dark:text-amber-300">Food Master Groups</span>
                <Salad size={16} className="text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-800 dark:text-amber-200 mt-2">4 Active</p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">Group A (Main), B (Drinks), C (Snacks), D (Supplements)</p>
            </div>
          </div>

          {/* Search bar */}
          <div className="flex items-center gap-3 bg-card border border-border rounded-xl p-2.5">
            <Search size={15} className="text-muted-foreground ml-1" />
            <input
              type="text"
              value={plansSearch}
              onChange={e => setPlansSearch(e.target.value)}
              placeholder="Search by patient name, UHID, ward, bed no, or diet type..."
              className="bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none flex-1"
            />
            {plansSearch && (
              <button onClick={() => setPlansSearch('')} className="text-xs text-muted-foreground hover:text-foreground">
                <X size={14} />
              </button>
            )}
          </div>

          {/* Patients with Diet Plans Table */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Bed & Ward</th>
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Patient</th>
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Active Diet Regimen</th>
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Pathya & Instructions</th>
                    <th className="px-4 py-3 font-semibold text-muted-foreground text-right">Group Meals & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {admissions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-muted-foreground">
                        <UtensilsCrossed size={32} className="mx-auto mb-2 text-muted-foreground/40" />
                        <p className="font-medium">No active diet plans found</p>
                        <p className="text-xs">Prescribe an Ayurvedic diet regimen for an admitted patient above.</p>
                      </td>
                    </tr>
                  ) : (
                    admissions
                      .filter(adm => {
                        if (!plansSearch.trim()) return true
                        const q = plansSearch.toLowerCase()
                        return (
                          adm.patient_name?.toLowerCase().includes(q) ||
                          adm.patient_uhid?.toLowerCase().includes(q) ||
                          adm.bed_no?.toLowerCase().includes(q) ||
                          adm.ward_name?.toLowerCase().includes(q) ||
                          adm.diet_type?.toLowerCase().includes(q)
                        )
                      })
                      .map(adm => (
                        <tr key={adm.admission_id} className="hover:bg-muted/10 transition-colors">
                          <td className="px-4 py-3 font-mono">
                            <span className="font-bold text-teal-700 dark:text-teal-400">{adm.bed_no}</span>
                            <span className="block text-[10px] text-muted-foreground">{adm.ward_name}</span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-foreground">{adm.patient_name}</p>
                            <p className="text-[10px] text-muted-foreground">{adm.patient_uhid} · {adm.admission_no}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold text-[11px] border border-teal-200 dark:border-teal-900">
                              {adm.diet_type}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-[280px]">
                            {adm.pathya && (
                              <p className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                                <span className="font-semibold text-emerald-700">Pathya:</span> {adm.pathya}
                              </p>
                            )}
                            {adm.special_instructions && (
                              <p className="text-[10px] text-muted-foreground italic truncate">
                                Note: {adm.special_instructions}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                className="h-7 px-2.5 text-xs text-teal-700 border-teal-200 hover:bg-teal-50"
                                onClick={() => openViewChart(adm.admission_id)}
                                title="View Day-Wise Diet Chart"
                              >
                                <Eye size={12} className="mr-1" /> View Chart
                              </Button>
                              <Button
                                variant="primary"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => openConfigureMeals(adm.admission_id, adm.patient_id)}
                                title="Configure Group-Wise Meals (Breakfast, Lunch, Dinner)"
                              >
                                <Sparkles size={12} className="mr-1" /> Configure Group Meals
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
      <>
      {/* Filters Bar */}
      <div className="bg-card rounded-2xl border border-border p-4 flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Date</label>
          <div className="relative">
            <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="pl-9 w-40" />
          </div>
        </div>
        <div className="min-w-[140px]">
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Meal Session</label>
          <select
            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm"
            value={mealType}
            onChange={e => setMealType(e.target.value)}
          >
            <option value="">All Meals</option>
            {Object.keys(MEAL_TYPE_CONFIG).map(t => (
              <option key={t} value={t}>{MEAL_TYPE_CONFIG[t].label}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[200px]">
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Ward Filter {wardLoading && '(loading...)'}</label>
          <select
            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm"
            value={wardFilter}
            onChange={e => setWardFilter(e.target.value)}
          >
            <option value="">All Wards</option>
            {wardOptions.map(w => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[140px]">
          <label className="block text-xs font-semibold text-muted-foreground mb-1">Status</label>
          <select
            className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            {Object.keys(MEAL_STATUS_CONFIG).map(s => (
              <option key={s} value={s}>{MEAL_STATUS_CONFIG[s as MealOrder['status']].label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Ward-wise Kitchen Sheet */}
      <div className="space-y-6">
        {loading ? (
          <div className="text-center py-20 text-muted-foreground">Loading kitchen sheet...</div>
        ) : meals.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-16 text-center text-muted-foreground flex flex-col items-center gap-2">
            <ChefHat size={36} className="text-muted-foreground/40" />
            <h3 className="text-base font-semibold text-foreground">No meal orders found</h3>
            <p className="text-sm">Meal orders are created only for menu slots configured in the diet plan. Configure the day-wise menu, then generate meals.</p>
          </div>
        ) : (
          [...new Set(filteredMeals.map(m => m.ward_name))].map(wardName => {
            const wardMeals = filteredMeals.filter(m => m.ward_name === wardName)
            if (wardMeals.length === 0) return null
            return (
              <div key={wardName} className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="px-6 py-3.5 bg-gradient-to-r from-muted/40 via-muted/20 to-transparent border-b border-border flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-100/80 dark:border-teal-900/40">
                      <Bed size={17} />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-foreground tracking-tight font-sans flex items-center gap-2">
                        {wardName}
                      </h2>
                      <p className="text-[11px] text-muted-foreground font-normal">Inpatient ward meal orders</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-100 dark:border-teal-900/30">
                    <UtensilsCrossed size={12} className="text-teal-600 dark:text-teal-400" />
                    <span>{wardMeals.length} {wardMeals.length === 1 ? 'meal' : 'meals'}</span>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50/95 dark:bg-slate-900/95 border-b border-border">
                      <tr>
                        {['Bed', 'Patient', 'Session', 'Diet Type', "Today's Menu", 'Instructions', 'Status', 'Actions'].map(h => (
                          <th key={h} className="px-3 py-3 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {wardMeals.map(meal => {
                        const mcfg = MEAL_STATUS_CONFIG[meal.status]
                        const tcfg = MEAL_TYPE_CONFIG[meal.meal_type]
                        const hasAllergy = !!meal.patient_allergies
                        return (
                          <tr
                            key={meal.id}
                            className={`align-top transition-colors ${hasAllergy ? 'bg-rose-50/60 hover:bg-rose-50 dark:bg-rose-950/20' : 'hover:bg-muted/20'}`}
                          >
                            <td className="px-3 py-3.5 font-mono font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap">{meal.bed_no}</td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <p className="font-semibold text-foreground">{meal.patient_name}</p>
                              <p className="text-[11px] font-mono text-muted-foreground">{meal.patient_uhid}</p>
                              {hasAllergy && (
                                <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-rose-100 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  <AlertCircle size={11} /> ALLERGY: {meal.patient_allergies}
                                </p>
                              )}
                              {!!meal.patient_chronic_diseases && (
                                <p className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-400">Chronic: {meal.patient_chronic_diseases}</p>
                              )}
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <span className={`text-xs font-bold ${tcfg?.color}`}>{tcfg?.label}</span>
                              <p className="text-[11px] text-muted-foreground">{tcfg?.time}</p>
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <span className="inline-block px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 text-[11px] font-semibold">
                                {meal.diet_type}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 max-w-[220px]">
                              {meal.menu_text ? (
                                <p className="whitespace-pre-line text-xs font-medium leading-relaxed text-slate-800 dark:text-slate-200">
                                  {meal.menu_text}
                                </p>
                              ) : (
                                <span className="text-[11px] text-slate-400">No menu recorded</span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 max-w-[280px]">
                              {meal.pathya && <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed"><span className="font-semibold text-emerald-700 dark:text-emerald-400">Pathya:</span> {meal.pathya}</p>}
                              {meal.special_instructions && <p className="text-xs text-slate-500 dark:text-slate-400 italic mt-0.5 leading-relaxed">Notes: {meal.special_instructions}</p>}
                              {meal.status === 'CANCELLED' && meal.cancellation_reason && (
                                <p className="text-[10px] text-rose-600 mt-0.5">Reason: {meal.cancellation_reason}</p>
                              )}
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wide px-2 py-0.5 text-[10px] ${mcfg.bg} ${mcfg.text}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${mcfg.dot}`} />
                                {mcfg.label}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {meal.status === 'PENDING' && (
                                  <>
                                    <Button variant="secondary" onClick={() => updateStatus(meal.id, 'PREPARING')} className="px-2.5 py-1 text-xs cursor-pointer">
                                      <ChefHat size={12} className="mr-1" /> Prepare
                                    </Button>
                                    <Button variant="ghost" className="px-2 py-1 text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer" onClick={() => updateStatus(meal.id, 'HELD')}>
                                      <AlertTriangle size={12} className="mr-1" /> Hold
                                    </Button>
                                    <Button variant="ghost" className="px-2 py-1 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer" onClick={() => setCancelTarget(meal)}>
                                      <Ban size={12} className="mr-1" /> Cancel
                                    </Button>
                                  </>
                                )}
                                {meal.status === 'PREPARING' && (
                                  <>
                                    <Button variant="primary" onClick={() => updateStatus(meal.id, 'READY')} className="px-2.5 py-1 text-xs cursor-pointer">
                                      <CheckCircle2 size={12} className="mr-1" /> Ready
                                    </Button>
                                    <Button variant="ghost" className="px-2 py-1 text-xs text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer" onClick={() => updateStatus(meal.id, 'HELD')}>
                                      <AlertTriangle size={12} className="mr-1" /> Hold
                                    </Button>
                                  </>
                                )}
                                {meal.status === 'READY' && (
                                  <Button variant="primary" onClick={() => updateStatus(meal.id, 'SERVED')} className="px-2.5 py-1 text-xs cursor-pointer">
                                    <CheckCircle2 size={12} className="mr-1" /> Serve
                                  </Button>
                                )}
                                {meal.status === 'HELD' && (
                                  <Button variant="secondary" onClick={() => updateStatus(meal.id, 'PENDING')} className="px-2.5 py-1 text-xs cursor-pointer">
                                    Reopen
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })
        )}
      </div>

      </> )}
      {/* Manual Add Meal Modal */}
      {showAddMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-card rounded-2xl border border-border w-full max-w-lg shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-muted/40 via-muted/10 to-transparent">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-100 dark:border-teal-900/40">
                  <UtensilsCrossed size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground tracking-tight font-sans">
                    Add Manual Meal Order
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Schedule an ad-hoc diet meal for an admitted patient
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddMeal(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={submitManualMeal} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground/85 mb-1.5">
                  Patient (admission with active diet plan) <span className="text-rose-500">*</span>
                </label>
                <select
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-colors"
                  value={addMealForm.admission_id}
                  onChange={e => setAddMealForm(f => ({ ...f, admission_id: e.target.value }))}
                  required
                >
                  <option value="">Select patient</option>
                  {admissions.map(a => (
                    <option key={a.admission_id} value={a.admission_id}>
                      {a.patient_name} ({a.patient_uhid}) — {a.ward_name} / {a.bed_no} • {a.diet_type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-foreground/85 mb-1.5">
                    Meal Session <span className="text-rose-500">*</span>
                  </label>
                  <select
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-colors"
                    value={addMealForm.meal_type}
                    onChange={e => setAddMealForm(f => ({ ...f, meal_type: e.target.value }))}
                  >
                    {Object.keys(MEAL_TYPE_CONFIG).map(t => (
                      <option key={t} value={t}>{MEAL_TYPE_CONFIG[t].label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground/85 mb-1.5">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={addMealForm.scheduled_date}
                    onChange={e => setAddMealForm(f => ({ ...f, scheduled_date: e.target.value }))}
                    className="h-10 text-sm"
                  />
                </div>
              </div>

              {/* Group-Wise Food Item Selector */}
              <div className="space-y-2 border-t border-border/70 pt-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Salad size={14} className="text-teal-600" />
                    Select Food Items to Prepare (Group-Wise)
                  </label>
                  <button
                    type="button"
                    onClick={loadPrescribedMenuForSelectedMeal}
                    className="text-[10px] font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded transition-colors"
                  >
                    ⚡ Load Prescribed Menu
                  </button>
                </div>
                
                <div className="max-h-40 overflow-y-auto space-y-2 rounded-xl border border-border bg-muted/20 p-2.5">
                  {foodGroups.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground text-center py-2">Loading food groups...</p>
                  ) : (
                    foodGroups.map(group => (
                      <div key={group.id} className="space-y-1">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-foreground/80">
                          <span className="rounded bg-teal-600/10 px-1 py-0.2 text-[9px] font-bold text-teal-700">
                            Group {group.code}
                          </span>
                          <span>{group.name}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {(group.items || []).filter(i => i.is_active).map(item => {
                            const isSelected = !!selectedItemsForMeal[item.name]
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setSelectedItemsForMeal(prev => {
                                    const next = { ...prev, [item.name]: !prev[item.name] }
                                    const chosen = Object.keys(next).filter(k => next[k])
                                    setAddMealForm(f => ({
                                      ...f,
                                      special_instructions: chosen.length > 0
                                        ? `Menu: ${chosen.join(', ')}`
                                        : ''
                                    }))
                                    return next
                                  })
                                }}
                                className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                                  isSelected
                                    ? 'border-teal-600 bg-teal-600 text-white font-medium shadow-xs'
                                    : 'border-border bg-background text-foreground hover:bg-teal-50 hover:border-teal-300'
                                }`}
                              >
                                {isSelected ? '✓ ' : '+ '}{item.name}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground/85 mb-1.5">
                  Special Instructions / Menu Summary <span className="text-xs text-muted-foreground font-normal">(optional)</span>
                </label>
                <textarea
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm min-h-[65px] focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 transition-colors"
                  value={addMealForm.special_instructions}
                  onChange={e => setAddMealForm(f => ({ ...f, special_instructions: e.target.value }))}
                  placeholder="e.g., Menu items or special preparation notes"
                />
              </div>

              <div className="pt-3 border-t border-border flex justify-end items-center gap-2.5">
                <Button variant="ghost" type="button" onClick={() => setShowAddMeal(false)} className="rounded-xl px-4 text-xs font-medium">
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={submittingMeal} className="rounded-xl px-5 text-xs font-medium">
                  {submittingMeal ? 'Adding...' : 'Add Meal'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Meal Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-card rounded-2xl border border-border w-full max-w-md shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Cancel Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-rose-50/40 via-muted/10 to-transparent">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 border border-rose-100 dark:border-rose-900/40">
                  <Ban size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground tracking-tight font-sans">
                    Cancel Meal Order
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Record clinical reason for cancellation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setCancelTarget(null); setCancelReason('') }}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border/80 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{cancelTarget.patient_name}</span>
                  <span className="font-mono text-teal-700 dark:text-teal-400 font-bold">{cancelTarget.bed_no}</span>
                </div>
                <div className="text-muted-foreground">
                  {MEAL_TYPE_CONFIG[cancelTarget.meal_type]?.label} • {new Date(cancelTarget.scheduled_date).toLocaleDateString()}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground/85 mb-1.5">
                  Cancellation Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm min-h-[75px] focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-colors"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder="e.g., Patient NPO before procedure / Discharged"
                />
              </div>

              <div className="pt-3 border-t border-border flex justify-end items-center gap-2.5">
                <Button variant="ghost" onClick={() => { setCancelTarget(null); setCancelReason('') }} className="rounded-xl px-4 text-xs font-medium">
                  Back
                </Button>
                <Button variant="danger" onClick={confirmCancelMeal} disabled={cancelling} className="rounded-xl px-5 text-xs font-medium">
                  {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prescribe / Edit Diet Regimen & Group Menu Modal */}
      {activePlanModal && (
        <PrescribeDietModal
          admissionId={activePlanModal.admissionId}
          patientId={activePlanModal.patientId}
          plan={activePlanModal.plan}
          onClose={() => setActivePlanModal(null)}
          onDone={() => {
            setActivePlanModal(null)
            loadAdmissionsAndPlans()
            load()
          }}
        />
      )}

      {/* Diet Chart Modal */}
      {chartModalPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-card rounded-2xl border border-border w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-gradient-to-r from-teal-50/40 via-muted/10 to-transparent">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-100 dark:border-teal-900/40">
                  <UtensilsCrossed size={18} />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground tracking-tight">
                    Day-Wise Diet Chart — {chartModalPlan.diet_type}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Scheduled Group-Wise Meals (Breakfast, Lunch, Dinner, Snacks)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChartModalPlan(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <DietChart
                plan={chartModalPlan}
                onPrint={() => {
                  openDocPrint(`/admissions/${chartModalPlan.admission_id}/diet-chart`).catch(() => {
                    toast.error('Print service unavailable')
                  })
                }}
              />
            </div>
            <div className="px-6 py-3 border-t border-border flex justify-end">
              <Button variant="ghost" onClick={() => setChartModalPlan(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
