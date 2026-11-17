export function getTodayStr(): string {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isTodayDate(dateStr?: string | null): boolean {
  if (!dateStr) return false
  const todayStr = getTodayStr()
  if (dateStr.startsWith(todayStr)) return true
  const d = new Date(dateStr)
  return !Number.isNaN(d.getTime()) && d.toDateString() === new Date().toDateString()
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`
}

export function extractArray<T = any>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[]
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    if (Array.isArray(obj.data)) return obj.data as T[]
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>
      if (Array.isArray(inner.data)) return inner.data as T[]
    }
  }
  return []
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'COMPLETED':
    case 'PAID':
    case 'OPTIMAL':
    case 'VERIFIED':
    case 'DOCTOR_REVIEWED':
    case 'RESULT_AVAILABLE':
    case 'DISPENSED':
    case 'SERVED':
    case 'ACTIVE':
    case 'APPROVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/30 dark:text-emerald-400'
    case 'IN_CONSULTATION':
    case 'IN_PROGRESS':
    case 'PARTIAL':
    case 'PROCESSING':
    case 'SAMPLE_COLLECTED':
    case 'ACCEPTED':
    case 'RECEIVED':
    case 'ADMITTED':
    case 'PREPARED':
      return 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/30 dark:text-blue-400'
    case 'WAITING':
    case 'REGISTERED':
    case 'SCHEDULED':
    case 'ORDERED':
    case 'PENDING':
    case 'LOW STOCK':
    case 'STABLE':
      return 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/30 dark:text-amber-400'
    case 'CANCELLED':
    case 'UNPAID':
    case 'CRITICAL':
    case 'OUT OF STOCK':
    case 'STAT':
    case 'URGENT':
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/30 dark:text-rose-400'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
  }
}

