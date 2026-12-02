import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Bed,
  BriefcaseMedical,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Pill,
  Receipt,
  Repeat,
  Stethoscope,
  Utensils,
} from 'lucide-react'
import { Card } from '@/components/ui'
import { cn } from '@/lib/utils'
import type { SummaryReport } from '../types'
import { ReportTable } from './ReportTable'

interface SummaryOverviewProps {
  summary: SummaryReport
}

function formatCurrency(val?: number) {
  return `₹${(val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function pct(part: number, total: number) {
  if (!total || total <= 0) return 0
  return Math.min(100, Math.round((part / total) * 100))
}

export function SummaryOverview({ summary }: SummaryOverviewProps) {
  const [showRawTable, setShowRawTable] = useState(false)

  const opdTotal = summary.opd_encounters ?? 0
  const opdCompleted = summary.completed_opd ?? 0
  const opdCompletionRate = pct(opdCompleted, opdTotal)

  const netAmount = summary.net_amount ?? 0
  const paidAmount = summary.paid_amount ?? 0
  const dueAmount = summary.due_amount ?? 0
  const collectionRate = pct(paidAmount, netAmount)

  const bedTotal = summary.bed_total ?? 0
  const bedOccupied = summary.bed_occupied ?? 0
  const bedAvailable = Math.max(0, bedTotal - bedOccupied)
  const bedOccupancyRate = pct(bedOccupied, bedTotal)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. Clinical & Patient Operations */}
        <Card className="border-border shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Clinical & Patient Flow</h3>
                <p className="text-[11px] text-muted-foreground">OPD, visits, appointments & referrals</p>
              </div>
            </div>
            <Link
              to="/admin/reports/department-distribution"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Details <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {/* OPD Completion Progress */}
            <div className="rounded-xl bg-muted/40 border border-border/70 p-3.5">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-foreground">OPD Completion Rate</span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                  {opdCompleted} / {opdTotal} ({opdCompletionRate}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-500"
                  style={{ width: `${opdCompletionRate}%` }}
                />
              </div>
            </div>

            {/* 2x2 Mini Stat Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <CalendarCheck className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Appointments</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.appointments ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Activity className="w-3.5 h-3.5 text-teal-500" />
                  <span>Visiting Patients</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.visiting_patients ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Repeat className="w-3.5 h-3.5 text-amber-500" />
                  <span>Referrals Created</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.referrals_created ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>Pending Referrals</span>
                  {(summary.pending_referrals ?? 0) > 0 && (
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                  )}
                </div>
                <p
                  className={cn(
                    'text-lg font-bold mt-1',
                    (summary.pending_referrals ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground',
                  )}
                >
                  {summary.pending_referrals ?? 0}
                </p>
              </div>
            </div>
          </div>
        </Card>

        {/* 2. Financial Summary */}
        <Card className="border-border shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <IndianRupee className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Financial Summary</h3>
                <p className="text-[11px] text-muted-foreground">Billing, discounts & collections</p>
              </div>
            </div>
            <Link
              to="/admin/reports/revenue"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Trends <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="p-5 space-y-4 flex-1">
            {/* Collection Progress */}
            <div className="rounded-xl bg-muted/40 border border-border/70 p-3.5">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-foreground">Collection Rate</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{collectionRate}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-500"
                  style={{ width: `${collectionRate}%` }}
                />
              </div>
            </div>

            {/* Clean Ledger Rows */}
            <div className="divide-y divide-border/70 text-sm">
              <div className="py-2 flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5" /> Bills Issued
                </span>
                <span className="font-semibold text-foreground font-mono">{summary.bills ?? 0}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-muted-foreground">Gross Amount</span>
                <span className="font-semibold text-foreground font-mono">{formatCurrency(summary.total_amount)}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-medium text-amber-600 dark:text-amber-400 font-mono">
                  - {formatCurrency(summary.discount)}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-medium text-foreground">Net Billed</span>
                <span className="font-bold text-foreground font-mono">{formatCurrency(netAmount)}</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-muted-foreground">Collected</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                  {formatCurrency(paidAmount)}
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between">
                <span className="text-muted-foreground">Outstanding</span>
                <span
                  className={cn(
                    'font-bold font-mono',
                    dueAmount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground',
                  )}
                >
                  {formatCurrency(dueAmount)}
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 3. Bed Utilization & Care Delivery */}
        <Card className="border-border shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-border bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400">
                <Bed className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Bed & Care Utilization</h3>
                <p className="text-[11px] text-muted-foreground">Ward capacity, therapies & pharmacy</p>
              </div>
            </div>
            <Link
              to="/admin/reports/panchakarma"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Therapies <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="p-5 space-y-5 flex-1">
            {/* Bed Occupancy Bar */}
            <div className="rounded-xl bg-muted/40 border border-border/70 p-3.5">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-foreground">Bed Occupancy</span>
                <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                  {bedOccupied} / {bedTotal} ({bedOccupancyRate}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    bedOccupancyRate >= 85
                      ? 'bg-rose-500'
                      : bedOccupancyRate >= 60
                        ? 'bg-amber-500'
                        : 'bg-teal-600 dark:bg-teal-500',
                  )}
                  style={{ width: `${bedOccupancyRate}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  Occupied: <strong className="text-foreground">{bedOccupied}</strong>
                </span>
                <span>
                  Available: <strong className="text-emerald-600 dark:text-emerald-400">{bedAvailable}</strong>
                </span>
              </div>
            </div>

            {/* Care & Support Services */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <BriefcaseMedical className="w-3.5 h-3.5 text-amber-500" />
                  <span>Treatment Plans</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.treatment_plans ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Activity className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Sessions Done</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.sessions_completed ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Pill className="w-3.5 h-3.5 text-blue-500" />
                  <span>Rx Dispensed</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.dispensed_prescriptions ?? 0}</p>
              </div>
              <div className="rounded-xl border border-border/80 p-3 bg-card">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                  <Utensils className="w-3.5 h-3.5 text-purple-500" />
                  <span>Diet Orders</span>
                </div>
                <p className="text-lg font-bold text-foreground mt-1">{summary.diet_orders ?? 0}</p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Collapsible Raw Metric Table */}
      {summary.table && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowRawTable((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer shadow-xs"
          >
            {showRawTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>{showRawTable ? 'Hide Detailed Metric Table' : 'Show Detailed Metric Table'}</span>
          </button>
          {showRawTable && <ReportTable table={summary.table} />}
        </div>
      )}
    </div>
  )
}
