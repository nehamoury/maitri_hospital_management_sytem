import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell, CheckCheck, RefreshCw, Trash2, Calendar, Clock,
  Users, Receipt, AlertCircle, Search, Check,
  ArrowRight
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
  const [searchTerm, setSearchTerm] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | 'unread' | 'appointment' | 'queue' | 'patient' | 'billing'>('all')

  const loadNotifications = () => {
    const list = getStoredNotifications()
    setNotifications(list)
  }

  const handleSync = async () => {
    setLoading(true)
    try {
      const synced = await syncNotificationsFromBackend()
      setNotifications(synced)
      toast.success('Notifications synced', {
        description: `Loaded ${synced.length} real-time hospital alerts from backend.`,
      })
    } catch {
      toast.error('Failed to sync notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadNotifications()
    // Auto-sync if empty on mount
    const stored = getStoredNotifications()
    if (stored.length === 0) {
      handleSync()
    }

    const onUpdate = () => loadNotifications()
    window.addEventListener('notification_updated', onUpdate)
    return () => window.removeEventListener('notification_updated', onUpdate)
  }, [])

  // Calculations
  const totalCount = notifications.length
  const unreadCount = notifications.filter((n) => !n.read).length
  const appointmentCount = notifications.filter((n) => n.category === 'appointment').length
  const queueCount = notifications.filter((n) => n.category === 'queue').length
  const patientCount = notifications.filter((n) => n.category === 'patient').length
  const billingCount = notifications.filter((n) => n.category === 'billing').length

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
      default:
        return {
          label: 'System Alert',
          icon: Bell,
          badgeBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/60 dark:border-indigo-800',
          iconBg: 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
        }
    }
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
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-500/20">
                {unreadCount} Unread
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time operational alerts for Appointments, OPD Queue, Registrations & Billing.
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
              onClick={() => {
                markAllNotificationsAsRead()
                toast.success('All marked as read')
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Mark All Read</span>
            </button>
          )}

          {totalCount > 0 && (
            <button
              onClick={() => {
                if (window.confirm('Are you sure you want to clear all notifications?')) {
                  clearAllNotifications()
                  toast.success('All notifications cleared')
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
              title="Clear all notification history"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Stat Overview Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Card */}
        <div
          onClick={() => setActiveCategory('all')}
          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
            activeCategory === 'all'
              ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/20 ring-1 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Alerts</span>
            <div className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Bell className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{totalCount}</p>
          <span className="text-[11px] text-slate-400">Hospital notifications</span>
        </div>

        {/* Unread Card */}
        <div
          onClick={() => setActiveCategory('unread')}
          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
            activeCategory === 'unread'
              ? 'border-rose-500 bg-rose-50/20 dark:bg-rose-950/20 ring-1 ring-rose-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Unread</span>
            <div className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{unreadCount}</span>
            {unreadCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </div>
          <span className="text-[11px] text-slate-400">Require attention</span>
        </div>

        {/* Appointments Card */}
        <div
          onClick={() => setActiveCategory('appointment')}
          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
            activeCategory === 'appointment'
              ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/20 ring-1 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Appointments</span>
            <div className="h-8 w-8 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{appointmentCount}</p>
          <span className="text-[11px] text-slate-400">Bookings & status</span>
        </div>

        {/* Queue Tokens Card */}
        <div
          onClick={() => setActiveCategory('queue')}
          className={`cursor-pointer rounded-2xl border p-4 transition-all ${
            activeCategory === 'queue'
              ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 ring-1 ring-amber-500/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">OPD Queue</span>
            <div className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 font-mono">{queueCount}</p>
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

      {/* 4. Notification Items List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 mb-3">
              <CheckCheck className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">All Caught Up!</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
              {searchTerm
                ? 'No notifications match your search term. Try another keyword.'
                : activeCategory === 'unread'
                ? 'You have read all your operational notifications.'
                : 'There are no notifications in this category right now.'}
            </p>
            <button
              onClick={handleSync}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync from Hospital Database</span>
            </button>
          </div>
        ) : (
          filtered.map((item) => {
            const cfg = getCategoryConfig(item.category)
            const Icon = cfg.icon

            return (
              <div
                key={item.id}
                className={`group relative rounded-2xl border transition-all p-4 ${
                  !item.read
                    ? 'border-teal-200/90 dark:border-teal-900/60 bg-white dark:bg-slate-900 shadow-xs border-l-4 border-l-teal-600'
                    : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/40 opacity-85 hover:opacity-100 hover:bg-white dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  {/* Left: Icon + Content */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${cfg.iconBg}`}>
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-medium ${cfg.badgeBg}`}>
                          {cfg.label}
                        </span>
                        {item.priority === 'urgent' && (
                          <span className="rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-bold">
                            Urgent
                          </span>
                        )}
                        {!item.read && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-700 dark:text-teal-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-pulse" />
                            New
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400 ml-auto sm:ml-0 font-medium">
                          {formatNotificationTime(item.time)}
                        </span>
                      </div>

                      <h4 className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 sm:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800 justify-end">
                    {/* View Details Link */}
                    {item.link && (
                      <button
                        onClick={() => {
                          if (!item.read) markNotificationAsRead(item.id, true)
                          navigate(item.link)
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer"
                        title="View details in AHMS"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {/* Toggle Read */}
                    <button
                      onClick={() => markNotificationAsRead(item.id, !item.read)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer"
                      title={item.read ? 'Mark as Unread' : 'Mark as Read'}
                    >
                      <Check className={`h-4 w-4 ${item.read ? 'text-slate-400' : 'text-teal-600 font-bold'}`} />
                    </button>

                    {/* Delete */}
                    <button
                      onClick={() => deleteNotification(item.id)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-all cursor-pointer"
                      title="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
