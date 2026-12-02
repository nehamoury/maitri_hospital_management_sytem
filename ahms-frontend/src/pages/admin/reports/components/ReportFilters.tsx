import { Input, Select } from '@/components/ui'
import { Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ReportFiltersProps {
  filters: {
    from?: string
    to?: string
    department_id?: string
    group_by?: string
    expiry_days?: number
  }
  setFilters: (f: any) => void
  showDepartment?: boolean
  showGroupBy?: boolean
  departments?: { id: string; name: string }[]
}

export function ReportFilters({
  filters,
  setFilters,
  showDepartment = false,
  showGroupBy = false,
  departments = [],
}: ReportFiltersProps) {
  const getTodayStr = () => {
    const d = new Date()
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const todayStr = getTodayStr()

  const applyPreset = (preset: 'today' | 'yesterday' | 'week' | 'month' | 'month30' | 'all') => {
    const now = new Date()
    if (preset === 'today') {
      setFilters({ ...filters, from: todayStr, to: todayStr })
    } else if (preset === 'yesterday') {
      const y = new Date(now)
      y.setDate(y.getDate() - 1)
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
      setFilters({ ...filters, from: yStr, to: yStr })
    } else if (preset === 'week') {
      const w = new Date(now)
      w.setDate(w.getDate() - 7)
      const wStr = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`
      setFilters({ ...filters, from: wStr, to: todayStr })
    } else if (preset === 'month') {
      const mStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
      setFilters({ ...filters, from: mStr, to: todayStr })
    } else if (preset === 'month30') {
      const d30 = new Date(now)
      d30.setDate(d30.getDate() - 30)
      const d30Str = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, '0')}-${String(d30.getDate()).padStart(2, '0')}`
      setFilters({ ...filters, from: d30Str, to: todayStr })
    } else if (preset === 'all') {
      setFilters({ ...filters, from: '2026-01-01', to: todayStr })
    }
  }

  const isPresetActive = (preset: string) => {
    if (preset === 'today') return filters.from === todayStr && filters.to === todayStr
    if (preset === 'all') return filters.from === '2026-01-01' && filters.to === todayStr
    return false
  }

  return (
    <div className="space-y-3 mb-6 p-4 bg-muted/20 rounded-2xl border border-border">
      {/* Quick Date Presets Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 mr-1">
          <Calendar className="h-3.5 w-3.5 text-[#25388c]" />
          Range Presets:
        </span>
        {[
          { id: 'today', label: 'Today (Live)' },
          { id: 'yesterday', label: 'Yesterday' },
          { id: 'week', label: 'Last 7 Days' },
          { id: 'month', label: 'This Month' },
          { id: 'month30', label: 'Last 30 Days' },
          { id: 'all', label: 'All Time' },
        ].map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id as any)}
            className={cn(
              'px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border',
              isPresetActive(p.id)
                ? 'bg-[#25388c] border-[#25388c] text-white shadow-xs font-bold'
                : 'bg-white dark:bg-slate-800 border-border text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Date Pickers & Scope Filters */}
      <div className="flex flex-wrap items-end gap-3 sm:gap-4 pt-1">
        <div className="flex flex-col gap-1.5 w-full sm:w-auto">
          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">From Date</label>
          <Input
            type="date"
            value={filters.from || ''}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            className="w-full sm:w-40"
          />
        </div>
        
        <div className="flex flex-col gap-1.5 w-full sm:w-auto">
          <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">To Date</label>
          <Input
            type="date"
            value={filters.to || ''}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            className="w-full sm:w-40"
          />
        </div>

        {showDepartment && (
          <div className="flex flex-col gap-1.5 w-full sm:w-auto">
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Department</label>
            <Select
              value={filters.department_id || ''}
              onChange={(e) => setFilters({ ...filters, department_id: e.target.value })}
              className="w-full sm:w-48"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
        )}

        {showGroupBy && (
          <div className="flex flex-col gap-1.5 w-full sm:w-auto">
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Group By</label>
            <Select
              value={filters.group_by || 'day'}
              onChange={(e) => setFilters({ ...filters, group_by: e.target.value })}
              className="w-full sm:w-40"
            >
              <option value="day">Day</option>
              <option value="department">Department</option>
              <option value="service">Service</option>
            </Select>
          </div>
        )}
      </div>
    </div>
  )
}
