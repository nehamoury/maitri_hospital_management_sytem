import { useCallback, useEffect, useMemo, useState } from 'react'
import { dietApi } from '@/lib/api'
import { Button } from '@/components/ui'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Coffee,
  Cookie,
  Copy,
  Loader2,
  Moon,
  Plus,
  Save,
  Sun,
  Trash2,
} from 'lucide-react'
import type { DietFoodGroup, DietPlan, DietPlanMenu } from '../types'

interface Props {
  plan: DietPlan
  canEdit: boolean
  onSaved?: () => void
}

interface Entry {
  key: string
  foodItemId?: string
  text: string
}

type GroupCell = Record<string, Entry[]>
type MealCell = Record<string, GroupCell>
type DayCell = Record<number, MealCell>

const MEALS: { type: string; label: string; icon: typeof Sun; tint: string }[] = [
  { type: 'BREAKFAST', label: 'Breakfast', icon: Coffee, tint: 'text-amber-600' },
  { type: 'LUNCH', label: 'Lunch', icon: Sun, tint: 'text-blue-600' },
  { type: 'DINNER', label: 'Dinner', icon: Moon, tint: 'text-indigo-600' },
  { type: 'SNACKS', label: 'Snacks (optional)', icon: Cookie, tint: 'text-orange-600' },
]

interface GroupMeta {
  id: string
  code: string
  name: string
  sort: number
  active: boolean
}

function dateLabel(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

function emptyDay(): MealCell {
  return {}
}

export function DietMenuBuilder({ plan, canEdit, onSaved }: Props) {
  const [groups, setGroups] = useState<DietFoodGroup[]>([])
  const [menu, setMenu] = useState<DietPlanMenu | null>(null)
  const [days, setDays] = useState<DayCell>({})
  const [selectedDay, setSelectedDay] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [customText, setCustomText] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [groupRes, menuRes] = await Promise.all([
        dietApi.listFoodGroups(false),
        dietApi.getDietPlanMenu(plan.id),
      ])
      if (groupRes.data.success) setGroups(groupRes.data.data ?? [])
      if (menuRes.data.success) {
        const data: DietPlanMenu = menuRes.data.data
        setMenu(data)
        const next: DayCell = {}
        for (const day of data.days ?? []) {
          for (const meal of day.meals ?? []) {
            for (const group of meal.groups ?? []) {
              for (const item of group.items ?? []) {
                next[day.day_no] = next[day.day_no] ?? {}
                next[day.day_no][meal.meal_type] = next[day.day_no][meal.meal_type] ?? {}
                next[day.day_no][meal.meal_type][group.group_id] =
                  next[day.day_no][meal.meal_type][group.group_id] ?? []
                next[day.day_no][meal.meal_type][group.group_id].push({
                  key: item.food_item_id ?? `custom:${item.text.toLowerCase()}`,
                  foodItemId: item.food_item_id,
                  text: item.text,
                })
              }
            }
          }
        }
        setDays(next)
        if (data.days?.length) setSelectedDay(data.days[0].day_no)
      }
    } catch {
      toast.error('Failed to load the food master or the saved menu')
    } finally {
      setLoading(false)
    }
  }, [plan.id])

  useEffect(() => { load() }, [load])

  const groupMeta = useMemo(() => {
    const map = new Map<string, GroupMeta>()
    for (const g of groups) {
      map.set(g.id, { id: g.id, code: g.code, name: g.name, sort: g.sort_order, active: g.is_active })
    }
    // Keep groups that exist only in the saved chart (renamed/deactivated later).
    for (const day of menu?.days ?? []) {
      for (const meal of day.meals ?? []) {
        for (const group of meal.groups ?? []) {
          if (!map.has(group.group_id)) {
            map.set(group.group_id, {
              id: group.group_id,
              code: group.group_code,
              name: group.group_name,
              sort: 999,
              active: false,
            })
          }
        }
      }
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code))
  }, [groups, menu])

  const dayNumbers = useMemo(() => menu?.days?.map(d => d.day_no) ?? [1], [menu])

  const dayDate = useCallback(
    (dayNo: number) => menu?.days?.find(d => d.day_no === dayNo)?.date ?? plan.start_date?.slice(0, 10) ?? '',
    [menu, plan.start_date],
  )

  const cellEntries = (dayNo: number, mealType: string, groupId: string): Entry[] =>
    days[dayNo]?.[mealType]?.[groupId] ?? []

  const configuredMeals = (dayNo: number) =>
    Object.values(days[dayNo] ?? {}).filter(groupsForMeal =>
      Object.values(groupsForMeal).some(items => items.length > 0),
    ).length

  const toggleItem = (dayNo: number, mealType: string, groupId: string, entry: Entry) => {
    if (!canEdit) return
    setDays(prev => {
      const next: DayCell = { ...prev }
      const day: MealCell = { ...(next[dayNo] ?? {}) }
      const groupsForMeal: GroupCell = { ...(day[mealType] ?? {}) }
      const current = [...(groupsForMeal[groupId] ?? [])]
      const index = current.findIndex(e => e.key === entry.key)
      if (index >= 0) current.splice(index, 1)
      else current.push(entry)
      if (current.length === 0) delete groupsForMeal[groupId]
      else groupsForMeal[groupId] = current
      if (Object.keys(groupsForMeal).length === 0) delete day[mealType]
      else day[mealType] = groupsForMeal
      if (Object.keys(day).length === 0) delete next[dayNo]
      else next[dayNo] = day
      return next
    })
  }

  const addCustom = (dayNo: number, mealType: string, groupId: string) => {
    const key = `${dayNo}|${mealType}|${groupId}`
    const text = (customText[key] ?? '').trim()
    if (!text) return
    toggleItem(dayNo, mealType, groupId, { key: `custom:${text.toLowerCase()}`, text })
    setCustomText(prev => ({ ...prev, [key]: '' }))
  }

  const addAllInGroup = (dayNo: number, mealType: string, groupId: string, catalog: any[]) => {
    if (!canEdit) return
    setDays(prev => {
      const next: DayCell = { ...prev }
      const day: MealCell = { ...(next[dayNo] ?? {}) }
      const groupsForMeal: GroupCell = { ...(day[mealType] ?? {}) }
      const current = [...(groupsForMeal[groupId] ?? [])]
      const existingKeys = new Set(current.map(e => e.key))
      catalog.forEach(item => {
        if (item.is_active && !existingKeys.has(item.id)) {
          current.push({ key: item.id, foodItemId: item.id, text: item.name })
        }
      })
      groupsForMeal[groupId] = current
      day[mealType] = groupsForMeal
      next[dayNo] = day
      return next
    })
    toast.success('Added all active items in group')
  }

  const clearGroup = (dayNo: number, mealType: string, groupId: string) => {
    if (!canEdit) return
    setDays(prev => {
      const next: DayCell = { ...prev }
      const day: MealCell = { ...(next[dayNo] ?? {}) }
      const groupsForMeal: GroupCell = { ...(day[mealType] ?? {}) }
      delete groupsForMeal[groupId]
      if (Object.keys(groupsForMeal).length === 0) delete day[mealType]
      else day[mealType] = groupsForMeal
      if (Object.keys(day).length === 0) delete next[dayNo]
      else next[dayNo] = day
      return next
    })
  }

  const applyMealPreset = (dayNo: number, mealType: string, presetNames: string[]) => {
    if (!canEdit) return
    setDays(prev => {
      const next: DayCell = { ...prev }
      const day: MealCell = { ...(next[dayNo] ?? {}) }
      const groupsForMeal: GroupCell = { ...(day[mealType] ?? {}) }

      groups.forEach(g => {
        const matching = (g.items || []).filter(item =>
          presetNames.some(p => item.name.toLowerCase().includes(p.toLowerCase()))
        )
        if (matching.length > 0) {
          const current = [...(groupsForMeal[g.id] ?? [])]
          const existingKeys = new Set(current.map(e => e.key))
          matching.forEach(item => {
            if (!existingKeys.has(item.id)) {
              current.push({ key: item.id, foodItemId: item.id, text: item.name })
            }
          })
          groupsForMeal[g.id] = current
        }
      })

      day[mealType] = groupsForMeal
      next[dayNo] = day
      return next
    })
    toast.success(`Applied ${presetNames.join(', ')}`)
  }

  const copyPreviousDay = (dayNo: number) => {
    if (dayNo <= 1) return
    setDays(prev => {
      const next: DayCell = { ...prev, [dayNo]: JSON.parse(JSON.stringify(prev[dayNo - 1] ?? emptyDay())) }
      if (Object.keys(next[dayNo]).length === 0) delete next[dayNo]
      return next
    })
    toast.success(`Copied the menu from day ${dayNo - 1}`)
  }

  const clearDay = (dayNo: number) => {
    setDays(prev => {
      const next = { ...prev }
      delete next[dayNo]
      return next
    })
  }

  const save = async () => {
    setSaving(true)
    try {
      const payload = {
        days: Object.entries(days)
          .map(([dayNo, meals]) => ({
            day_no: Number(dayNo),
            meals: Object.entries(meals)
              .map(([mealType, groupsForMeal]) => ({
                meal_type: mealType,
                groups: Object.entries(groupsForMeal)
                  .filter(([, items]) => items.length > 0)
                  .map(([groupId, items]) => ({
                    group_id: groupId,
                    items: items.map(item =>
                      item.foodItemId ? { food_item_id: item.foodItemId } : { text: item.text },
                    ),
                  })),
              }))
              .filter(meal => meal.groups.length > 0),
          }))
          .filter(day => day.meals.length > 0),
      }
      const res = await dietApi.saveDietPlanMenu(plan.id, payload)
      if (res.data.success) {
        toast.success('Day-wise diet menu saved')
        setMenu(res.data.data)
        onSaved?.()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save the day-wise menu')
    } finally {
      setSaving(false)
    }
  }

  const currentDay = days[selectedDay] ?? {}
  const currentGroups = groupMeta.filter(meta => {
    if (!meta.active) {
      return MEALS.some(m => cellEntries(selectedDay, m.type, meta.id).length > 0)
    }
    return true
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
        <span className="flex items-start gap-2">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          Menu is selected manually. The kitchen creates meal orders only for slots configured here; leave Snacks empty if not prescribed.
        </span>
        {canEdit && (
          <Button variant="primary" onClick={save} disabled={saving} className="shrink-0">
            {saving ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Save size={14} className="mr-1.5" />}
            {saving ? 'Saving...' : 'Save Menu'}
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-16 text-sm text-muted-foreground">
          <Loader2 size={18} className="mr-2 animate-spin" /> Loading day-wise menu...
        </div>
      ) : (
        <div className="mt-4 grid min-h-0 flex-1 gap-4 lg:grid-cols-[220px_1fr]">
          {/* Day list */}
          <div className="max-h-[52vh] overflow-y-auto rounded-xl border border-border bg-muted/20 p-2">
            <p className="px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Plan days
            </p>
            <div className="space-y-1">
              {dayNumbers.map(dayNo => {
                const configured = configuredMeals(dayNo)
                const active = selectedDay === dayNo
                return (
                  <button
                    key={dayNo}
                    type="button"
                    onClick={() => setSelectedDay(dayNo)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      active ? 'bg-teal-600 text-white shadow-sm' : 'hover:bg-card text-foreground'
                    }`}
                  >
                    <span>
                      <span className="block font-bold">Day {dayNo}</span>
                      <span className={active ? 'text-teal-50' : 'text-muted-foreground'}>{dateLabel(dayDate(dayNo))}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        configured > 0
                          ? active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700'
                          : active ? 'bg-white/10 text-teal-100' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {configured > 0 ? `${configured}/4` : 'None'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Day editor */}
          <div className="min-h-0 max-h-[52vh] overflow-y-auto rounded-xl border border-border p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground">Day {selectedDay} menu</h4>
                <p className="text-xs text-muted-foreground">{dateLabel(dayDate(selectedDay))} · select items for each meal</p>
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => copyPreviousDay(selectedDay)} disabled={selectedDay <= 1}>
                    <Copy size={12} className="mr-1" /> Copy previous
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-7 px-2 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => clearDay(selectedDay)}
                  >
                    <Trash2 size={12} className="mr-1" /> Clear day
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {MEALS.map(meal => {
                const Icon = meal.icon
                const entriesForMeal = currentDay[meal.type] ?? {}
                const count = Object.values(entriesForMeal).reduce((sum, items) => sum + items.length, 0)
                return (
                  <div key={meal.type} className="rounded-xl border border-border bg-card p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        <Icon size={14} className={meal.tint} />
                        <span className="text-xs font-bold uppercase tracking-wide text-foreground">{meal.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            {meal.type === 'BREAKFAST' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'BREAKFAST', ['Poha', 'Chai'])}
                                  className="text-[10px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Poha + Chai"
                                >
                                  ⚡ Poha+Tea
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'BREAKFAST', ['Upma', 'Dudh'])}
                                  className="text-[10px] font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Upma + Milk"
                                >
                                  ⚡ Upma+Milk
                                </button>
                              </>
                            )}
                            {meal.type === 'LUNCH' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'LUNCH', ['Dal', 'Chawal', 'Roti', 'Sabji'])}
                                  className="text-[10px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Full Ayurvedic Thali"
                                >
                                  ⚡ Full Thali (Dal, Rice, Roti, Sabji)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'LUNCH', ['Khichdi', 'Curd'])}
                                  className="text-[10px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Khichdi + Curd"
                                >
                                  ⚡ Khichdi+Curd
                                </button>
                              </>
                            )}
                            {meal.type === 'DINNER' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'DINNER', ['Roti', 'Sabji', 'Dal'])}
                                  className="text-[10px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Light Dinner"
                                >
                                  ⚡ Light Dinner (Roti, Sabji, Dal)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'DINNER', ['Khichdi'])}
                                  className="text-[10px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Khichdi"
                                >
                                  ⚡ Khichdi
                                </button>
                              </>
                            )}
                            {meal.type === 'SNACKS' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'SNACKS', ['Fruits', 'Chai'])}
                                  className="text-[10px] font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Fruits + Tea"
                                >
                                  ⚡ Fruits+Tea
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyMealPreset(selectedDay, 'SNACKS', ['Salad', 'Juice'])}
                                  className="text-[10px] font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded px-1.5 py-0.5"
                                  title="Quick Add Salad + Juice"
                                >
                                  ⚡ Salad+Juice
                                </button>
                              </>
                            )}
                          </div>
                        )}
                        <span className={`text-[10px] font-semibold ${count > 0 ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                          {count > 0 ? `${count} item${count === 1 ? '' : 's'}` : 'Not configured'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {currentGroups.map(group => {
                        const selected = entriesForMeal[group.id] ?? []
                        const selectedKeys = new Set(selected.map(e => e.key))
                        const catalog = groups.find(g => g.id === group.id)?.items ?? []
                        const customEntries = selected.filter(e => !catalog.some(item => item.id === e.key))
                        const hasAnything = catalog.length > 0 || customEntries.length > 0
                        if (!hasAnything && !group.active) return null
                        const cellKey = `${selectedDay}|${meal.type}|${group.id}`
                        return (
                          <div key={group.id} className="rounded-lg bg-muted/20 px-2.5 py-2 border border-border/40">
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-teal-600/10 px-1.5 py-0.5 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                  Group {group.code}
                                </span>
                                <span className="text-[11px] font-semibold text-foreground">{group.name}</span>
                                <span className="text-[10px] text-muted-foreground">
                                  ({selected.length}{catalog.length > 0 ? `/${catalog.length}` : ''} selected)
                                </span>
                                {!group.active && (
                                  <span className="rounded bg-rose-50 px-1 py-0.5 text-[9px] font-bold uppercase text-rose-600">Inactive</span>
                                )}
                              </div>
                              {canEdit && catalog.length > 0 && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => addAllInGroup(selectedDay, meal.type, group.id, catalog)}
                                    className="text-[10px] font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 px-2 py-0.5 rounded border border-teal-200 transition-colors"
                                  >
                                    + Add Group
                                  </button>
                                  {selected.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => clearGroup(selectedDay, meal.type, group.id)}
                                      className="text-[10px] font-semibold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200 transition-colors"
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {catalog.map(item => {
                                const isSelected = selectedKeys.has(item.id)
                                const entry: Entry = { key: item.id, foodItemId: item.id, text: item.name }
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    disabled={!canEdit || (!item.is_active && !isSelected)}
                                    onClick={() => toggleItem(selectedDay, meal.type, group.id, entry)}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                                      isSelected
                                        ? 'border-teal-600 bg-teal-600 text-white'
                                        : item.is_active
                                          ? 'border-border bg-card text-foreground hover:border-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30'
                                          : 'cursor-not-allowed border-dashed border-border text-muted-foreground/60'
                                    }`}
                                  >
                                    {isSelected && <Check size={10} />}
                                    {item.name}
                                  </button>
                                )
                              })}
                              {customEntries.map(entry => (
                                <button
                                  key={entry.key}
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() => toggleItem(selectedDay, meal.type, group.id, entry)}
                                  className="inline-flex items-center gap-1 rounded-full border border-teal-600 bg-teal-600 px-2.5 py-1 text-[11px] text-white"
                                  title="Custom item — click to remove"
                                >
                                  <Check size={10} /> {entry.text}
                                </button>
                              ))}
                            </div>
                            {canEdit && (
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <input
                                  value={customText[cellKey] ?? ''}
                                  onChange={e => setCustomText(prev => ({ ...prev, [cellKey]: e.target.value }))}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      addCustom(selectedDay, meal.type, group.id)
                                    }
                                  }}
                                  placeholder="Other item..."
                                  className="h-7 w-32 rounded-md border border-border bg-card px-2 text-[11px] outline-none focus:border-teal-400"
                                />
                                <button
                                  type="button"
                                  onClick={() => addCustom(selectedDay, meal.type, group.id)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                                >
                                  <Plus size={11} /> Add
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                      {currentGroups.length === 0 && (
                        <p className="px-1 text-[11px] text-muted-foreground">
                          No food groups yet. Add groups and items from the Food Master.
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="mt-3 flex items-center gap-1 text-[10px] text-muted-foreground">
              <ChevronRight size={11} /> Existing meal orders keep their recorded menu even if this chart is edited later.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
