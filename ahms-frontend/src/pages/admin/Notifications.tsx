import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell, CheckCheck, RefreshCw, Trash2, Calendar, Clock,
  Users, Receipt, AlertCircle, Search, Check,
  ArrowRight, ArrowLeftRight, BedDouble, ChevronDown,
} from 'lucide-react'
import type { SystemNotification } from '../../lib/notifications'
import {
  getStoredNotifications,
  syncNotificationsFromBackend,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearAllNotifications,
} from '../../lib/notifications'
import { toast } from 'sonner'

export default function Notifications() {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<SystemNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | 'unread' | 'appointment' | 'queue' | 'patient' | 'referral' | 'billing' | 'admission'>('all')
  const [visibleCount, setVisibleCount] = useState(20)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markAllBusy, setMarkAllBusy] = useState(false)
  const [clearBusy, setClearBusy] = useState(false)

  const loadNotifications = () => {
    setError('')
    setNotifications(getStoredNotifications())
  }

  const handleSync = async () => {
    setLoading(true)
    setError('')
    try {
      const synced = await syncNotificationsFromBackend()
      setNotifications(synced)
      toast.success('Notifications synced', {
        description: `Loaded ${synced.length} real-time hospital alerts from backend.`,
      })
    } catch {
      setError('Failed to sync notifications')
      toast.error('Failed to sync notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadNotifications()

    // Live feed: the WebSocket pushes new events instantly; this sync is a
    // safety net (and backfills anything missed while the tab was closed).
    const runSync = () => {
      syncNotificationsFromBackend().then(() => loadNotifications()).catch(() => {})
    }
    runSync()
    const interval = window.setInterval(runSync, 15000)

    const onUpdate = () => loadNotifications()
    const onHospitalEvent = () => runSync()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runSync()
    }

    window.addEventListener('notification_updated', onUpdate)
    window.addEventListener('notification_new', onUpdate)
    window.addEventListener('appointment_updated', onHospitalEvent)
    window.addEventListener('encounter_updated', onHospitalEvent)
    window.addEventListener('billing_updated', onHospitalEvent)
    window.addEventListener('admission_updated', onHospitalEvent)
    window.addEventListener('patient_updated', onHospitalEvent)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('notification_updated', onUpdate)
      window.removeEventListener('notification_new', onUpdate)
      window.removeEventListener('appointment_updated', onHospitalEvent)
      window.removeEventListener('encounter_updated', onHospitalEvent)
      window.removeEventListener('billing_updated', onHospitalEvent)
      window.removeEventListener('admission_updated', onHospitalEvent)
      window.removeEventListener('patient_updated', onHospitalEvent)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  // Calculations
  const totalCount = notifications.length
  const unreadCount = notifications.filter((n) => !n.read).length
  const appointmentCount = notifications.filter((n) => n.category === 'appointment').length
  const queueCount = notifications.filter((n) => n.category === 'queue').length
  const patientCount = notifications.filter((n) => n.category === 'patient').length
  const referralCount = notifications.filter((n) => n.category === 'referral').length
  const billingCount = notifications.filter((n) => n.category === 'billing').length
  const admissionCount = notifications.filter((n) => n.category === 'admission').length

  // Filtering
  const filtered = notifications.filter((n) => {
    if (activeCategory === 'unread' && n.read) return false
    if (activeCategory !== 'all' && activeCategory !== 'unread' && n.category !== activeCategory) return false

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase()
      const matchTitle = n.title.toLowerCase().includes(q)
      const matchMsg = n.message.toLowerCase().includes(q)
      if (!matchTitle && !matchMsg) return false
    }
    return true
  })

  const visible = filtered.slice(0, visibleCount)

  const formatNotificationTime = (isoString: string) => {
    try {
      const date = new Date(isoString)
      if (isNaN(date.getTime())) return isoString

      const now = new Date()
      const diffMs = now.getTime() - date.getTime()
      const diffMins = Math.floor(diffMs / 60000)

      if (diffMins < 2) return 'Just now'
      if (diffMins < 60) return `${diffMins} min ago`

      const diffHours = Math.floor(diffMins / 60)
      if (diffHours < 24 && date.toDateString() === now.toDateString()) {
        return `Today at ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      }

      return date.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return isoString
    }
  }

  const getCategoryConfig = (cat: SystemNotification['category']) => {
    switch (cat) {
      case 'appointment':
        return {
          label: 'Appointment',
          icon: Calendar,
          badgeBg: 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200/60 dark:border-teal-800',
          iconBg: 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
        }
      case 'queue':
        return {
          label: 'OPD Queue',
          icon: Clock,
          badgeBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/60 dark:border-amber-800',
          iconBg: 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300',
        }
      case 'patient':
        return {
          label: 'Patient',
          icon: Users,
          badgeBg: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/60 dark:border-blue-800',
          iconBg: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
        }
      case 'billing':
        return {
          label: 'Billing',
          icon: Receipt,
          badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800',
          iconBg: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300',
        }
      case 'admission':
        return {
          label: 'IPD Admission',
          icon: BedDouble,
          badgeBg: 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200/60 dark:border-violet-800',
          iconBg: 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300',
        }
      case 'referral':
        return {
          label: 'Referral',
          icon: ArrowLeftRight,
          badgeBg: 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200/60 dark:border-cyan-800',
          iconBg: 'bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300',
        }
      default:
        return {
          label: 'System Alert',
          icon: Bell,
          badgeBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/60 dark:border-indigo-800',
          iconBg: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
        }
    }
  }

  // Toggle read state. Backend rows go through the REST API with optimistic
  // update + rollback; local synthetic rows stay in storage.
  const handleToggleRead = async (id: string, read: boolean) => {
    setBusyId(id)
    const ok = await markNotificationAsRead(id, read)
    setBusyId(null)
    if (!ok) {
      toast.error('Could not update notification')
    }
    loadNotifications()
  }

  const handleMarkAllRead = async () => {
    setMarkAllBusy(true)
    const ok = await markAllNotificationsAsRead()
    setMarkAllBusy(false)
    if (ok) {
      toast.success('All marked as read')
    } else {
      toast.error('Could not mark all as read')
    }
    loadNotifications()
  }

  const handleDelete = async (id: string) => {
    setBusyId(id)
    const ok = await deleteNotification(id)
    setBusyId(null)
    if (!ok) {
      toast.error('Could not delete notification')
    }
    loadNotifications()
  }

  const handleClearAll = async () => {
    if (!window.confirm('Are you sure you want to clear all notifications?')) return
    setClearBusy(true)
    const ok = await clearAllNotifications()
    setClearBusy(false)
    if (ok) {
      toast.success('All notifications cleared')
    } else {
      toast.error('Could not clear notifications')
    }
    loadNotifications()
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100">
              Notifications Center
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-500/20">
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Live alerts for Appointments, OPD Queue, Patient Registration, OPD → IPD Admission & Billing.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleSync}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 shadow-xs transition-all cursor-pointer disabled:opacity-40"
            title="Fetch latest hospital events from backend database"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-teal-600 dark:text-teal-400 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Syncing...' : 'Sync Live'}</span>
          </button>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              disabled={markAllBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-40"
            >
              <CheckCheck className={`h-3.5 w-3.5 ${markAllBusy ? 'animate-pulse' : ''}`} />
              <span>{markAllBusy ? 'Marking...' : 'Mark All Read'}</span>
            </button>
          )}

          {totalCount > 0 && (
            <button
              onClick={handleClearAll}
              disabled={clearBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer disabled:opacity-40"
              title="Clear all notification history"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{clearBusy ? 'Clearing...' : 'Clear All'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button
            onClick={handleSync}
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* 2. Stat Overview Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Card */}
        <div
          onClick={() => setActiveCategory('all')}
          className={`cursor-pointer rounded-xl border p-3.5 sm:p-4 transition-all shadow-2xs ${
            activeCategory === 'all'
              ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/20 ring-1 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Alerts</span>
            <div className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Bell className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{totalCount}</p>
          <span className="text-[11px] text-slate-400">Hospital notifications</span>
        </div>

        {/* Unread Card */}
        <div
          onClick={() => setActiveCategory('unread')}
          className={`cursor-pointer rounded-xl border p-3.5 sm:p-4 transition-all shadow-2xs ${
            activeCategory === 'unread'
              ? 'border-rose-500 bg-rose-50/20 dark:bg-rose-950/20 ring-1 ring-rose-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Unread</span>
            <div className="h-7 w-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertCircle className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{unreadCount}</span>
            {unreadCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </div>
          <span className="text-[11px] text-slate-400">Require attention</span>
        </div>

        {/* Appointments Card */}
        <div
          onClick={() => setActiveCategory('appointment')}
          className={`cursor-pointer rounded-xl border p-3.5 sm:p-4 transition-all shadow-2xs ${
            activeCategory === 'appointment'
              ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/20 ring-1 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Appointments</span>
            <div className="h-7 w-7 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Calendar className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{appointmentCount}</p>
          <span className="text-[11px] text-slate-400">Bookings & status</span>
        </div>

        {/* Queue Tokens Card */}
        <div
          onClick={() => setActiveCategory('queue')}
          className={`cursor-pointer rounded-xl border p-3.5 sm:p-4 transition-all shadow-2xs ${
            activeCategory === 'queue'
              ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 ring-1 ring-amber-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">OPD Queue</span>
            <div className="h-7 w-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="h-3.5 w-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{queueCount}</p>
          <span className="text-[11px] text-slate-400">Active tokens issued</span>
        </div>
      </div>

      {/* 3. Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'all', label: 'All Alerts', count: totalCount },
            { id: 'unread', label: 'Unread', count: unreadCount },
            { id: 'appointment', label: 'Appointments', count: appointmentCount },
            { id: 'queue', label: 'OPD Queue', count: queueCount },
            { id: 'patient', label: 'Patients', count: patientCount },
            { id: 'referral', label: 'Referrals', count: referralCount },
            { id: 'admission', label: 'IPD', count: admissionCount },
            { id: 'billing', label: 'Billing', count: billingCount },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id as any)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                activeCategory === tab.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  activeCategory === tab.id
                    ? 'bg-teal-800 text-teal-100'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search notifications..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>
      </div>

      {/* 4. Notification Items List (Standard clean list, not card bubbles) */}
      <div>
        {loading && visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin text-teal-600 dark:text-teal-400" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Loading notifications...</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 mb-3">
              <CheckCheck className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">All Caught Up!</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
              {searchTerm
                ? 'No notifications match your search term. Try another keyword.'
                : activeCategory === 'unread'
                ? 'You have read all your operational notifications.'
                : 'There are no notifications in this category right now.'}
            </p>
            <button
              onClick={handleSync}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-1.5 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync from Hospital Database</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
            {visible.map((item) => {
              const cfg = getCategoryConfig(item.category)
              const Icon = cfg.icon

              return (
                <div
                  key={item.id}
                  className={`group px-4 py-3 sm:px-5 sm:py-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !item.read
                      ? 'bg-teal-50/30 dark:bg-teal-950/15 hover:bg-teal-50/60 dark:hover:bg-teal-950/25'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  }`}
                >
                  {/* Left: Unread Indicator + Icon + Content */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    {/* Unread indicator dot */}
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 mt-1 sm:mt-0 ${
                        !item.read ? 'bg-teal-600' : 'bg-transparent'
                      }`}
                      title={!item.read ? 'Unread notification' : undefined}
                    />

                    {/* Category Icon */}
                    <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${cfg.iconBg}`}>
                      <Icon className="h-4 w-4" />
                    </div>

                    {/* Notification Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold border ${cfg.badgeBg}`}>
                          {cfg.label}
                        </span>
                        {item.priority === 'urgent' && (
                          <span className="rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-bold">
                            Urgent
                          </span>
                        )}
                        <h4 className={`text-xs sm:text-sm truncate ${!item.read ? 'font-semibold text-slate-900 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
                          {item.title}
                        </h4>
                        <span className="text-[11px] text-slate-400 font-normal ml-auto sm:ml-0 whitespace-nowrap">
                          • {formatNotificationTime(item.time)}
                        </span>
                      </div>

                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-normal truncate">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 justify-end self-end sm:self-center pl-8 sm:pl-0">
                    {item.link && (
                      <button
                        onClick={() => {
                          if (!item.read) handleToggleRead(item.id, true)
                          navigate(item.link)
                        }}
                        className="inline-flex items-center gap-1 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
                        title="View details in AHMS"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}

                    <button
                      onClick={() => handleToggleRead(item.id, !item.read)}
                      disabled={busyId === item.id}
                      aria-label={item.read ? 'Mark as Unread' : 'Mark as Read'}
                      className="rounded-lg p-2 sm:p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center text-slate-400 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
                      title={item.read ? 'Mark as Unread' : 'Mark as Read'}
                    >
                      <Check className={`h-4 w-4 ${item.read ? 'text-slate-300 dark:text-slate-600' : 'text-teal-600'}`} />
                    </button>

                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={busyId === item.id}
                      aria-label="Delete notification"
                      className="rounded-lg p-2 sm:p-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer disabled:opacity-40"
                      title="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}

            {filtered.length > visibleCount && (
              <div className="flex justify-center p-3 bg-slate-50/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setVisibleCount((c) => c + 20)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Load More ({filtered.length - visibleCount} remaining)</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
