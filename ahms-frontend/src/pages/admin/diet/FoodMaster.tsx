import { useCallback, useEffect, useState } from 'react'
import { dietApi } from '@/lib/api'
import { Button, Input } from '@/components/ui'
import { toast } from 'sonner'
import { Pencil, Plus, RefreshCw, Salad, X } from 'lucide-react'
import type { DietFoodGroup, DietFoodItem } from './types'
import { MEAL_TYPE_CONFIG } from './types'

const MEAL_OPTIONS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS']

interface GroupForm {
  code: string
  name: string
  description: string
  sort_order: string
  is_active: boolean
}

interface ItemForm {
  group_id: string
  name: string
  portion: string
  default_meals: string[]
  sort_order: string
  is_active: boolean
}

const emptyGroup: GroupForm = { code: '', name: '', description: '', sort_order: '', is_active: true }

export default function FoodMaster() {
  const [groups, setGroups] = useState<DietFoodGroup[]>([])
  const [loading, setLoading] = useState(false)

  const [groupModal, setGroupModal] = useState<{ id?: string } | null>(null)
  const [groupForm, setGroupForm] = useState<GroupForm>(emptyGroup)
  const [itemModal, setItemModal] = useState<{ id?: string; groupId: string } | null>(null)
  const [itemForm, setItemForm] = useState<ItemForm>({
    group_id: '',
    name: '',
    portion: '',
    default_meals: [],
    sort_order: '',
    is_active: true,
  })
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await dietApi.listFoodGroups(false)
      if (res.data.success) setGroups(res.data.data ?? [])
    } catch {
      toast.error('Failed to load the food master')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openGroup = (group?: DietFoodGroup) => {
    setGroupModal({ id: group?.id })
    setGroupForm(group ? {
      code: group.code,
      name: group.name,
      description: group.description ?? '',
      sort_order: String(group.sort_order),
      is_active: group.is_active,
    } : emptyGroup)
  }

  const submitGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!groupForm.name.trim()) {
      toast.error('Group name is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        code: groupForm.code.trim() || undefined,
        name: groupForm.name.trim(),
        description: groupForm.description.trim(),
        sort_order: groupForm.sort_order ? Number(groupForm.sort_order) : 0,
        is_active: groupForm.is_active,
      }
      if (groupModal?.id) {
        await dietApi.updateFoodGroup(groupModal.id, payload)
        toast.success('Food group updated')
      } else {
        await dietApi.createFoodGroup(payload)
        toast.success('Food group created')
      }
      setGroupModal(null)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save the food group')
    } finally {
      setSaving(false)
    }
  }

  const openItem = (groupId: string, item?: DietFoodItem) => {
    setItemModal({ id: item?.id, groupId })
    setItemForm(item ? {
      group_id: item.group_id,
      name: item.name,
      portion: item.portion ?? '',
      default_meals: item.default_meals ?? [],
      sort_order: String(item.sort_order),
      is_active: item.is_active,
    } : {
      group_id: groupId,
      name: '',
      portion: '',
      default_meals: [],
      sort_order: '',
      is_active: true,
    })
  }

  const toggleMeal = (meal: string) => {
    setItemForm(f => ({
      ...f,
      default_meals: f.default_meals.includes(meal)
        ? f.default_meals.filter(m => m !== meal)
        : [...f.default_meals, meal],
    }))
  }

  const submitItem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!itemForm.name.trim()) {
      toast.error('Food item name is required')
      return
    }
    setSaving(true)
    try {
      const payload = {
        group_id: itemForm.group_id,
        name: itemForm.name.trim(),
        portion: itemForm.portion.trim(),
        default_meals: itemForm.default_meals,
        sort_order: itemForm.sort_order ? Number(itemForm.sort_order) : 0,
        is_active: itemForm.is_active,
      }
      if (itemModal?.id) {
        await dietApi.updateFoodItem(itemModal.id, payload)
        toast.success('Food item updated')
      } else {
        await dietApi.createFoodItem(payload)
        toast.success('Food item added')
      }
      setItemModal(null)
      load()
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save the food item')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <Salad size={18} className="text-emerald-600" /> Food Groups & Items
          </h2>
          <p className="text-xs text-muted-foreground">
            Group A/B/C are seeded. Add D, E, ... as needed. Items can be renamed or deactivated without rewriting saved diet charts.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </Button>
          <Button variant="primary" onClick={() => openGroup()}>
            <Plus size={14} className="mr-1.5" /> Add Group
          </Button>
        </div>
      </div>

      {loading && groups.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
          Loading food master...
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map(group => (
            <div key={group.id} className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="flex items-start justify-between gap-2 border-b border-border bg-muted/20 px-4 py-3">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 rounded-lg bg-teal-600 px-2 py-1 text-xs font-bold text-white">{group.code}</span>
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      {group.name}
                      {!group.is_active && (
                        <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-600">Inactive</span>
                      )}
                    </p>
                    {group.description && <p className="text-[11px] text-muted-foreground">{group.description}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => openGroup(group)}>
                    <Pencil size={12} />
                  </Button>
                  <Button variant="secondary" className="h-7 px-2 text-xs" onClick={() => openItem(group.id)}>
                    <Plus size={12} className="mr-1" /> Item
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-border">
                {group.items.length === 0 ? (
                  <p className="px-4 py-5 text-center text-xs text-muted-foreground">No items in this group yet.</p>
                ) : (
                  group.items.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div>
                        <p className={`text-xs font-semibold ${item.is_active ? 'text-foreground' : 'text-muted-foreground line-through'}`}>
                          {item.name}
                          {item.portion && <span className="ml-1 font-normal text-muted-foreground">({item.portion})</span>}
                        </p>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {(item.default_meals ?? []).map(meal => (
                            <span key={meal} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {MEAL_TYPE_CONFIG[meal]?.label ?? meal}
                            </span>
                          ))}
                          {!item.is_active && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-600">Inactive</span>
                          )}
                        </div>
                      </div>
                      <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => openItem(group.id, item)}>
                        <Pencil size={12} />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Group modal */}
      {groupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-base font-semibold text-foreground tracking-tight">{groupModal.id ? 'Edit Food Group' : 'Add Food Group'}</h3>
              <button onClick={() => setGroupModal(null)} className="text-muted-foreground hover:text-foreground"><X size={17} /></button>
            </div>
            <form onSubmit={submitGroup} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Code (optional — auto A, B, C...)</label>
                <Input value={groupForm.code} onChange={e => setGroupForm(f => ({ ...f, code: e.target.value.toUpperCase() }))} maxLength={20} placeholder="D" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Name *</label>
                <Input value={groupForm.name} onChange={e => setGroupForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g., Supplements" required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Description</label>
                <textarea
                  value={groupForm.description}
                  onChange={e => setGroupForm(f => ({ ...f, description: e.target.value }))}
                  className="min-h-[60px] w-full rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Sort order</label>
                  <Input type="number" min={0} value={groupForm.sort_order} onChange={e => setGroupForm(f => ({ ...f, sort_order: e.target.value }))} placeholder="auto" />
                </div>
                <label className="flex items-end gap-2 pb-2 text-xs font-semibold text-foreground">
                  <input type="checkbox" checked={groupForm.is_active} onChange={e => setGroupForm(f => ({ ...f, is_active: e.target.checked }))} />
                  Active
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button variant="ghost" type="button" onClick={() => setGroupModal(null)}>Cancel</Button>
                <Button variant="primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Group'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Item modal */}
      {itemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-base font-semibold text-foreground tracking-tight">{itemModal.id ? 'Edit Food Item' : 'Add Food Item'}</h3>
              <button onClick={() => setItemModal(null)} className="text-muted-foreground hover:text-foreground"><X size={17} /></button>
            </div>
            <form onSubmit={submitItem} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Group</label>
                <select
                  value={itemForm.group_id}
                  onChange={e => setItemForm(f => ({ ...f, group_id: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm"
                >
                  {groups.map(g => <option key={g.id} value={g.id}>{g.code} — {g.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Item name *</label>
                <Input value={itemForm.name} onChange={e => setItemForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g., Dal" required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Portion (optional)</label>
                <Input value={itemForm.portion} onChange={e => setItemForm(f => ({ ...f, portion: e.target.value }))} placeholder="e.g., 1 bowl" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">Suggested meals</label>
                <div className="flex flex-wrap gap-1.5">
                  {MEAL_OPTIONS.map(meal => {
                    const active = itemForm.default_meals.includes(meal)
                    return (
                      <button
                        key={meal}
                        type="button"
                        onClick={() => toggleMeal(meal)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                          active ? 'border-teal-600 bg-teal-600 text-white' : 'border-border bg-card text-foreground'
                        }`}
                      >
                        {MEAL_TYPE_CONFIG[meal]?.label ?? meal}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground">Suggestions only; any item can be placed in any meal.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground">Sort order</label>
                  <Input type="number" min={0} value={itemForm.sort_order} onChange={e => setItemForm(f => ({ ...f, sort_order: e.target.value }))} placeholder="auto" />
                </div>
                <label className="flex items-end gap-2 pb-2 text-xs font-semibold text-foreground">
                  <input type="checkbox" checked={itemForm.is_active} onChange={e => setItemForm(f => ({ ...f, is_active: e.target.checked }))} />
                  Active
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button variant="ghost" type="button" onClick={() => setItemModal(null)}>Cancel</Button>
                <Button variant="primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Item'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
