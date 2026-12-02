import { api, USER_KEY } from './api'

export type NotificationCategory =
  | 'appointment'
  | 'queue'
  | 'patient'
  | 'referral'
  | 'billing'
  | 'admission'
  | 'system'

export interface SystemNotification {
  id: string
  title: string
  message: string
  category: NotificationCategory
  time: string // ISO string
  read: boolean
  link: string
  priority?: 'normal' | 'high' | 'urgent'
  meta?: Record<string, any>
  /** Where this notification came from. Backend rows are the source of
   *  truth and must only be mutated through the REST API. */
  source: 'backend' | 'local'
  /** Stable event id stamped by the WebSocket hub, used for dedupe. */
  event_id?: string
}

/** Raw notification row as persisted by the backend service. */
export interface BackendNotificationRow {
  id: string
  user_id: string
  event_type: string
  title: string
  message: string
  category: string
  link: string
  priority: string
  meta?: Record<string, any>
  created_at: string
  read_at?: string | null
}

function money(value: unknown): string {
  const n = Number(value || 0)
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

/**
 * Build a stable notification id for an event.
 *
 * The backend stamps every realtime payload with an `event_id`, so the same
 * event replayed from the socket backlog always maps to the same stored row
 * (no duplicate toasts after a reconnect). Older payloads fall back to the
 * domain ids plus a timestamp.
 */
function eventKey(event: any, ...parts: Array<string | number | undefined>): string {
  if (event?.event_id) return String(event.event_id)
  return [...parts, Date.now()].filter(Boolean).join('-')
}

/**
 * Storage keys are user-scoped so switching accounts in the same browser can
 * never leak one user's notification state into another's session.
 */
function currentUserScope(): string {
  try {
    const raw = localStorage.getItem(USER_KEY)
    const user = raw ? JSON.parse(raw) : null
    return String(user?.id || user?.email || 'anon')
  } catch {
    return 'anon'
  }
}

function STORAGE_KEY(): string {
  return `ahms_notifications_${currentUserScope()}`
}
function READ_SET_KEY(): string {
  return `ahms_read_notifications_${currentUserScope()}`
}
function DELETED_SET_KEY(): string {
  return `ahms_deleted_notifications_${currentUserScope()}`
}

function getSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return new Set()
    return new Set(JSON.parse(raw))
  } catch {
    return new Set()
  }
}

function saveSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)))
  } catch {
    // ignore
  }
}

// Monotonic version incremented on every local mutation (delete, clear all,
// mark read). Any syncNotificationsFromBackend() call that started before a
// mutation must not overwrite the newer local state when it resolves.
let mutationVersion = 0
let clearInFlight = false

/** Local (synthetic / module-derived) notifications only. */
export function getStoredNotifications(): SystemNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY())
    if (!raw) return []
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.map((n: any) => ({ ...n, source: (n.source as any) || 'local' }))
  } catch {
    return []
  }
}

export function saveNotifications(notifications: SystemNotification[]) {
  try {
    localStorage.setItem(STORAGE_KEY(), JSON.stringify(notifications))
    window.dispatchEvent(new CustomEvent('notification_updated'))
  } catch {
    // ignore
  }
}

export function addNotification(
  item: Omit<SystemNotification, 'id' | 'time' | 'read' | 'source'> & { id?: string; time?: string; read?: boolean }
): SystemNotification {
  const current = getStoredNotifications()
  const id = item.id || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
  const readSet = getSet(READ_SET_KEY())

  const newNotif: SystemNotification = {
    id,
    title: item.title,
    message: item.message,
    category: item.category,
    time: item.time || new Date().toISOString(),
    read: item.read !== undefined ? item.read : readSet.has(id),
    link: item.link,
    priority: item.priority || 'normal',
    meta: item.meta,
    source: 'local',
    event_id: item.event_id,
  }

  // Prepend new notification, avoid duplicates
  const filtered = current.filter((n) => n.id !== id)
  const updated = [newNotif, ...filtered]
  saveNotifications(updated)
  return newNotif
}

function toSystemNotification(n: BackendNotificationRow): SystemNotification {
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    category: (n.category as NotificationCategory) || 'system',
    time: n.created_at,
    read: Boolean(n.read_at),
    link: n.link || '/admin/notifications',
    priority: (n.priority as SystemNotification['priority']) || 'normal',
    meta: { ...(n.meta || {}), event_type: n.event_type },
    source: 'backend',
    event_id: (n.meta as any)?.event_id,
  }
}

/**
 * Convert one backend WebSocket event into a stored notification.
 *
 * Returns the created notification, or null when the event is unknown or
 * already present (the WebSocket push can race the periodic DB sync).
 * The new item is broadcast through `notification_new` so the bell, the
 * Notifications page and any open toast can react immediately.
 */
export function pushRealtimeNotification(event: any): SystemNotification | null {
  const type = String(event?.type || '')
  const requiredPermission = EVENT_PERMISSION[type]
  if (requiredPermission && !canView(requiredPermission)) {
    // Role cannot see this module; do not toast or store the event.
    return null
  }
  const now = new Date().toISOString()
  let item: Omit<SystemNotification, 'read'> | null = null

  switch (type) {
    case 'NEW_APPOINTMENT':
      item = {
        id: `appt-${event.appointment_id}`,
        title: 'New Appointment Booked',
        message: `Token ${event.token_number ?? '-'} · ${event.patient_name || 'Patient'} · ${event.appointment_date || 'today'}`,
        category: 'appointment',
        time: now,
        link: '/admin/appointments',
        priority: 'high',
        meta: { appointmentId: event.appointment_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'appointment_updated':
      item = {
        id: `evt-appointment-${eventKey(event, event.appointment_id, event.status)}`,
        title: 'Appointment Status Updated',
        message: `Appointment moved to ${event.status || 'updated'} status.`,
        category: 'appointment',
        time: now,
        link: '/admin/appointments',
        priority: 'normal',
        meta: { appointmentId: event.appointment_id, status: event.status },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'encounter_created':
      item = {
        id: `enc-${event.encounter_id}`,
        title: `Queue Token #${event.token_number ?? '-'} Issued`,
        message: `A new OPD queue token is now waiting for consultation.`,
        category: 'queue',
        time: now,
        link: '/admin/queue-management',
        priority: 'high',
        meta: { encounterId: event.encounter_id, token: event.token_number },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'encounter_updated':
      item = {
        id: `evt-encounter-${eventKey(event, event.encounter_id, event.status)}`,
        title: `Queue Token #${event.token_number ?? '-'} → ${event.status || 'updated'}`,
        message: `OPD queue status changed to ${event.status || 'updated'}.`,
        category: 'queue',
        time: now,
        link: '/admin/queue-management',
        priority: event.status === 'WAITING' ? 'high' : 'normal',
        meta: { encounterId: event.encounter_id, status: event.status },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'PATIENT_REGISTERED':
      item = {
        id: `pat-${event.patient_id}`,
        title: 'New Patient Registered',
        message: `${event.patient_name || 'Patient'} · UHID ${event.uhid || 'pending'}`,
        category: 'patient',
        time: now,
        link: `/admin/patients/${event.patient_id}`,
        priority: 'normal',
        meta: { patientId: event.patient_id, uhid: event.uhid },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'PATIENT_ADMITTED':
      item = {
        id: `adm-${event.admission_id}`,
        title: 'Patient Admitted (OPD → IPD)',
        message: `${event.patient_name || 'Patient'} · ${event.admission_no || 'Admission'} · ${event.ward_name || 'Ward'}${event.bed_no ? ` / Bed ${event.bed_no}` : ''}`,
        category: 'admission',
        time: now,
        link: '/admin/admissions',
        priority: 'high',
        meta: { admissionId: event.admission_id, status: event.status },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'BED_TRANSFERRED':
      item = {
        id: `evt-admission-transfer-${eventKey(event, event.admission_id, event.bed_no)}`,
        title: 'IPD Bed Transferred',
        message: `${event.patient_name || 'Patient'} shifted to ${event.ward_name || 'Ward'}${event.bed_no ? ` / Bed ${event.bed_no}` : ''}.`,
        category: 'admission',
        time: now,
        link: '/admin/admissions',
        priority: 'high',
        meta: { admissionId: event.admission_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'PATIENT_DISCHARGED':
      item = {
        id: `evt-admission-discharge-${eventKey(event, event.admission_id)}`,
        title: 'Patient Discharged',
        message: `${event.patient_name || 'Patient'} discharged from ${event.ward_name || 'IPD'} (${event.admission_no || 'admission'}).`,
        category: 'admission',
        time: now,
        link: '/admin/admissions',
        priority: 'normal',
        meta: { admissionId: event.admission_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'ADMISSION_UPDATED':
      item = {
        id: `evt-admission-update-${eventKey(event, event.admission_id, event.status)}`,
        title: 'IPD Admission Updated',
        message: `${event.patient_name || 'Patient'} · status ${event.status || 'updated'}.`,
        category: 'admission',
        time: now,
        link: '/admin/admissions',
        priority: 'normal',
        meta: { admissionId: event.admission_id, status: event.status },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'BILL_CREATED':
      item = {
        id: `bill-${event.bill_id}`,
        title: `New Bill ${event.bill_no || ''}`.trim(),
        message: `${event.patient_name || 'Patient'} · ${money(event.net_amount)} · ${event.payment_status || 'UNPAID'}`,
        category: 'billing',
        time: now,
        link: '/admin/billing',
        priority: event.payment_status === 'PAID' ? 'normal' : 'urgent',
        meta: { billId: event.bill_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'BILL_PAYMENT':
      item = {
        id: `pay-${eventKey(event, event.bill_id, event.amount)}`,
        title: 'Payment Received',
        message: `${money(event.amount)} from ${event.patient_name || 'patient'} · ${event.payment_status || 'recorded'} · Due ${money(event.due_amount)}`,
        category: 'billing',
        time: now,
        link: '/admin/billing',
        priority: 'normal',
        meta: { billId: event.bill_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'BILL_REFUND':
      item = {
        id: `refund-${eventKey(event, event.bill_id, event.amount)}`,
        title: 'Refund Recorded',
        message: `${money(event.amount)} refunded to ${event.patient_name || 'patient'}.`,
        category: 'billing',
        time: now,
        link: '/admin/billing',
        priority: 'urgent',
        meta: { billId: event.bill_id },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'REFERRAL_CREATED':
      item = {
        id: `ref-new-${eventKey(event, event.referral_id)}`,
        title: event.title || `New Referral${event.referral_no ? `: ${event.referral_no}` : ''}`,
        message:
          event.message ||
          `${event.patient_name || 'Patient'} • ${event.from_department || 'OPD'} → ${event.to_department || 'Receiving Dept'}`,
        category: 'referral',
        time: now,
        link: event.link || (event.referral_id ? `/admin/referrals/${event.referral_id}` : '/admin/referrals'),
        priority: event.priority === 'EMERGENCY' ? 'urgent' : event.priority === 'URGENT' ? 'high' : 'normal',
        meta: { referralId: event.referral_id, referralNo: event.referral_no },
        source: 'local',
        event_id: event.event_id,
      }
      break

    case 'REFERRAL_STATUS_UPDATED':
      item = {
        id: `ref-upd-${eventKey(event, event.referral_id, event.status)}`,
        title: event.title || `Referral ${event.status || 'Updated'}${event.referral_no ? `: ${event.referral_no}` : ''}`,
        message:
          event.message ||
          `${event.patient_name || 'Patient'} • ${event.from_department || ''} → ${event.to_department || ''}`,
        category: 'referral',
        time: now,
        link: event.link || (event.referral_id ? `/admin/referrals/${event.referral_id}` : '/admin/referrals'),
        priority: 'normal',
        meta: { referralId: event.referral_id, status: event.status },
        source: 'local',
        event_id: event.event_id,
      }
      break

    default:
      return null
  }

  if (!item) return null

  // Skip if the periodic DB sync already stored this exact event.
  if (getStoredNotifications().some((n) => n.id === item!.id)) {
    return null
  }

  const saved = addNotification({ ...item, read: false, time: now })
  window.dispatchEvent(new CustomEvent('notification_new', { detail: saved }))
  return saved
}

/**
 * Mark one notification read/unread. Backend-persisted rows go through the
 * REST API (with optimistic update + rollback); local synthetic rows stay in
 * localStorage. Returns true when the operation succeeded.
 */
export async function markNotificationAsRead(id: string, read: boolean = true): Promise<boolean> {
  const current = getStoredNotifications()
  const target = current.find((n) => n.id === id)
  if (!target) return false

  if (target.source === 'backend') {
    if (!read) {
      // Backend API is read-once; flipping back to unread is a local-only
      // concern, so keep it optimistic in storage without a server call.
      saveNotifications(current.map((n) => (n.id === id ? { ...n, read: false } : n)))
      return true
    }
    const previous = target.read
    // Optimistic update.
    saveNotifications(current.map((n) => (n.id === id ? { ...n, read: true } : n)))
    try {
      await api.patch(`/notifications/${encodeURIComponent(id)}/read`)
      return true
    } catch {
      // Rollback on failure.
      saveNotifications(current.map((n) => (n.id === id ? { ...n, read: previous } : n)))
      return false
    }
  }

  const readSet = getSet(READ_SET_KEY())
  if (read) {
    readSet.add(id)
  } else {
    readSet.delete(id)
  }
  saveSet(READ_SET_KEY(), readSet)

  const updated = current.map((n) => (n.id === id ? { ...n, read } : n))
  saveNotifications(updated)
  return true
}

/** Mark every notification read. Backend rows via API, local rows locally. */
export async function markAllNotificationsAsRead(): Promise<boolean> {
  const current = getStoredNotifications()
  const readSet = getSet(READ_SET_KEY())
  current.forEach((n) => readSet.add(n.id))
  saveSet(READ_SET_KEY(), readSet)

  const hasBackend = current.some((n) => n.source === 'backend')
  if (!hasBackend) {
    saveNotifications(current.map((n) => ({ ...n, read: true })))
    return true
  }

  // Optimistic update.
  saveNotifications(current.map((n) => ({ ...n, read: true })))
  try {
    await api.patch('/notifications/read-all')
    return true
  } catch {
    // Rollback: restore previous read flags.
    saveNotifications(current)
    return false
  }
}

/**
 * Delete one notification. Backend rows are removed server-side; local
 * synthetic rows are removed from storage. Synthetic ids are never sent to
 * the backend.
 */
export async function deleteNotification(id: string): Promise<boolean> {
  mutationVersion++
  const current = getStoredNotifications()
  const target = current.find((n) => n.id === id)
  if (!target) return false

  if (target.source === 'backend') {
    // Optimistic removal.
    saveNotifications(current.filter((n) => n.id !== id))
    try {
      await api.delete(`/notifications/${encodeURIComponent(id)}`)
      return true
    } catch (err: any) {
      // If the row is already gone on the server (404), keep it deleted locally.
      if (err?.response?.status === 404) {
        return true
      }
      // Rollback on failure.
      saveNotifications(current)
      return false
    }
  }

  const deletedSet = getSet(DELETED_SET_KEY())
  deletedSet.add(id)
  saveSet(DELETED_SET_KEY(), deletedSet)

  saveNotifications(current.filter((n) => n.id !== id))
  return true
}

/** Remove every local notification. Backend rows are deleted via the API;
 *  404s (already deleted) are treated as success, and only surviving backend
 *  rows are restored if deletion fails. */
export async function clearAllNotifications(): Promise<boolean> {
  mutationVersion++
  clearInFlight = true
  try {
    const current = getStoredNotifications()
    const backendRows = current.filter((n) => n.source === 'backend')
    const localRows = current.filter((n) => n.source !== 'backend')

    const deletedSet = getSet(DELETED_SET_KEY())
    localRows.forEach((n) => deletedSet.add(n.id))
    // Also record backend ids in deletedSet as a fallback guard against
    // any concurrent sync response that was already in flight.
    backendRows.forEach((n) => deletedSet.add(n.id))
    saveSet(DELETED_SET_KEY(), deletedSet)
    saveNotifications([])

    if (backendRows.length === 0) return true

    const failedBackendRows: SystemNotification[] = []
    for (const n of backendRows) {
      try {
        await api.delete(`/notifications/${encodeURIComponent(n.id)}`)
      } catch (err: any) {
        if (err?.response?.status !== 404) {
          failedBackendRows.push(n)
        }
      }
    }

    if (failedBackendRows.length > 0) {
      const deletedSet2 = getSet(DELETED_SET_KEY())
      failedBackendRows.forEach((n) => deletedSet2.delete(n.id))
      saveSet(DELETED_SET_KEY(), deletedSet2)
      saveNotifications(failedBackendRows)
      return false
    }
    return true
  } finally {
    clearInFlight = false
  }
}

/**
 * Role-wise visibility for live events.
 *
 * The backend already withholds events for modules a role cannot read; this
 * mirrors the same mapping client-side so replayed/backlogged events and
 * any stale payloads cannot leak into the bell or the toast stack.
 */
const EVENT_PERMISSION: Record<string, string> = {
  NEW_APPOINTMENT: 'appointment.view',
  appointment_updated: 'appointment.view',
  encounter_created: 'encounter.view',
  encounter_updated: 'encounter.view',
  PATIENT_REGISTERED: 'patient.view',
  PATIENT_ADMITTED: 'admission.view',
  BED_TRANSFERRED: 'admission.view',
  PATIENT_DISCHARGED: 'admission.view',
  ADMISSION_UPDATED: 'admission.view',
  BILL_CREATED: 'billing.view',
  BILL_PAYMENT: 'billing.view',
  BILL_REFUND: 'billing.view',
  REFERRAL_CREATED: 'referral.view',
  REFERRAL_STATUS_UPDATED: 'referral.view',
}

/**
 * Whether the signed-in staff user may read a module. Admin roles see every
 * module. Used to skip notification sources that would only return 403 and
 * spam the console on every sync tick.
 */
function canView(permission: string): boolean {
  let role = ''
  let permissions: string[] = []
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) || '{}')
    role = user?.role_name || ''
    permissions = Array.isArray(user?.permissions) ? user.permissions : []
  } catch {
    return true
  }
  if (!role) return true
  if (role === 'SUPER_ADMIN' || role === 'HOSPITAL_ADMIN' || role === 'ADMIN') return true
  return permissions.includes(permission)
}

/**
 * Fetch one notification source list.
 *
 * Returns `ok: false` when the current role is not allowed to read that
 * module (403). Callers then keep the notifications that arrived live over
 * the WebSocket instead of deleting them on every sync tick.
 */
async function fetchNotificationSource(path: string): Promise<{ ok: boolean; rows: any[] }> {
  try {
    const res = await api.get<{ data: any[] }>(path)
    return { ok: true, rows: res.data?.data || [] }
  } catch {
    return { ok: false, rows: [] }
  }
}

/**
 * Fetch backend-persisted notifications for the logged-in user. These rows
 * are the source of truth; localStorage is only a cache. 403 (no
 * notification.view) or network failures return null so callers can keep
 * the cached/local list.
 */
export async function fetchBackendNotifications(): Promise<SystemNotification[] | null> {
  if (!canView('notification.view')) return null
  try {
    const res = await api.get<{ data: { items: BackendNotificationRow[]; total: number } }>(
      '/notifications?limit=100'
    )
    const rows = res.data?.data?.items || []
    return rows.map(toSystemNotification)
  } catch {
    return null
  }
}

/**
 * Merge backend-persisted notifications with local synthetic ones.
 *
 * Dedupe rules:
 *  - same id wins once (backend rows take precedence over local rows).
 *  - rows carrying the same event_id are the same event; the backend row
 *    (with its authoritative read_at) wins over the local copy.
 */
function mergeNotifications(
  backendRows: SystemNotification[],
  localRows: SystemNotification[]
): SystemNotification[] {
  const byId = new Map<string, SystemNotification>()
  const byEvent = new Map<string, SystemNotification>()

  for (const n of backendRows) {
    byId.set(n.id, n)
    if (n.event_id) byEvent.set(n.event_id, n)
  }
  for (const n of localRows) {
    if (byId.has(n.id)) continue
    if (n.event_id && byEvent.has(n.event_id)) {
      // Backend already has the authoritative row for this event.
      continue
    }
    // Module-derived synthetic rows (from /appointments, /bills,
    // /admissions lists) describe the same entities the backend persists
    // as event rows. The backend row carries the authoritative read state,
    // so skip the synthetic twin.
    if (n.meta) {
      const key =
        n.meta.appointmentId ||
        n.meta.billId ||
        n.meta.admissionId ||
        n.meta.encounterId
      if (key && backendRows.some((b) => b.meta && String(b.meta.appointmentId || b.meta.billId || b.meta.admissionId || b.meta.encounterId) === String(key))) {
        continue
      }
    }
    byId.set(n.id, n)
  }

  const merged = Array.from(byId.values())
  merged.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
  return merged
}

export async function syncNotificationsFromBackend(): Promise<SystemNotification[]> {
  if (clearInFlight) return getStoredNotifications()
  const startVersion = mutationVersion
  const readSet = getSet(READ_SET_KEY())
  const deletedSet = getSet(DELETED_SET_KEY())
  const generated: SystemNotification[] = []

  // Which sources this role can actually read. A role without permission
  // (e.g. a pharmacist on /admissions) must not lose its live notifications.
  let apptOk = false
  let encOk = false
  let patOk = false
  let billOk = false
  let admOk = false

  try {
    // 1. Appointments
    const apptSource = canView('appointment.view')
      ? await fetchNotificationSource('/appointments')
      : { ok: false, rows: [] as any[] }
    apptOk = apptSource.ok
    const appointments = apptSource.rows
    appointments.slice(0, 15).forEach((a: any) => {
      const id = `appt-${a.id}`
      if (deletedSet.has(id)) return
      const isUrgent = a.status === 'WAITING' || a.status === 'SCHEDULED'
      generated.push({
        id,
        title: `Appointment: ${a.patient_name || 'Patient'}`,
        message: `Scheduled for ${a.appointment_date || 'Today'} with Dr. ${a.doctor_name || 'Physician'} (${a.department_name || 'Ayurveda OPD'}). Status: ${a.status || 'Scheduled'}.`,
        category: 'appointment',
        time: a.created_at || a.appointment_date || new Date().toISOString(),
        read: readSet.has(id),
        link: '/admin/appointments',
        priority: isUrgent ? 'high' : 'normal',
        meta: { appointmentId: a.id, patientId: a.patient_id },
        source: 'local',
      })
    })

    // 2. Encounters & OPD Queue
    const encSource = canView('encounter.view')
      ? await fetchNotificationSource('/encounters')
      : { ok: false, rows: [] as any[] }
    encOk = encSource.ok
    const encounters = encSource.rows
    encounters.slice(0, 15).forEach((e: any) => {
      const id = `enc-${e.id}`
      if (deletedSet.has(id)) return
      const isWaiting = e.status === 'WAITING'
      generated.push({
        id,
        title: `Queue Token #${e.token_number}: ${e.patient_name || 'Patient'}`,
        message: `${e.department_name || 'Ayurvedic OPD'} queue ticket for Dr. ${e.doctor_name || 'Ayurveda Consultant'}. Current status: ${e.status || 'Waiting'}.`,
        category: 'queue',
        time: e.created_at || e.visit_date || new Date().toISOString(),
        read: readSet.has(id),
        link: '/admin/queue-management',
        priority: isWaiting ? 'high' : 'normal',
        meta: { encounterId: e.id, token: e.token_number },
        source: 'local',
      })
    })

    // 3. Recent Patients
    const patSource = canView('patient.view')
      ? await fetchNotificationSource('/patients')
      : { ok: false, rows: [] as any[] }
    patOk = patSource.ok
    const patients = patSource.rows
    patients.slice(0, 10).forEach((p: any) => {
      const id = `pat-${p.id}`
      if (deletedSet.has(id)) return
      const uhid = p.uhid || p.uh_id || 'Pending'
      generated.push({
        id,
        title: `Patient Registration: ${p.full_name}`,
        message: `Registered as ${p.registration_type || 'Walk-in'} patient. UHID: ${uhid} • Age: ${p.age || '-'} • City: ${p.city || 'Local'}.`,
        category: 'patient',
        time: p.created_at || new Date().toISOString(),
        read: readSet.has(id),
        link: `/admin/patients/${p.id}`,
        priority: 'normal',
        meta: { patientId: p.id, uhid },
        source: 'local',
      })
    })

    // 4. IPD admissions (OPD → IPD shifts, transfers, discharges)
    const admSource = canView('admission.view')
      ? await fetchNotificationSource('/admissions')
      : { ok: false, rows: [] as any[] }
    admOk = admSource.ok
    const admissions = admSource.rows
    admissions.slice(0, 10).forEach((a: any) => {
      const id = `adm-${a.id}`
      if (deletedSet.has(id)) return
      generated.push({
        id,
        title: `IPD Admission: ${a.patient_name || 'Patient'}`,
        message: `${a.admission_no || 'Admission'} • ${a.ward_name || 'Ward'}${a.bed_no ? ` / Bed ${a.bed_no}` : ''} • Status: ${a.status || 'ADMITTED'}.`,
        category: 'admission',
        time: a.created_at || a.admission_date || new Date().toISOString(),
        read: readSet.has(id),
        link: '/admin/admissions',
        priority: a.status === 'ADMITTED' ? 'high' : 'normal',
        meta: { admissionId: a.id, status: a.status },
        source: 'local',
      })
    })

    // 5. Billing & Invoices
    const billSource = canView('billing.view')
      ? await fetchNotificationSource('/bills')
      : { ok: false, rows: [] as any[] }
    billOk = billSource.ok
    const bills = billSource.rows
    bills.slice(0, 10).forEach((b: any) => {
      const id = `bill-${b.id}`
      if (deletedSet.has(id)) return
      const isUnpaid = b.payment_status === 'UNPAID' || b.payment_status === 'PENDING'
      generated.push({
        id,
        title: `Invoice ${b.bill_no || b.bill_number || '#'}: ${money(b.net_amount ?? b.total_amount)}`,
        message: `Bill status: ${b.payment_status || 'Pending'} for patient ${b.patient_name || 'Hospital Patient'}. Due ${money(b.due_amount)}.`,
        category: 'billing',
        time: b.created_at || b.bill_date || new Date().toISOString(),
        read: readSet.has(id),
        link: '/admin/billing',
        priority: isUnpaid ? 'urgent' : 'normal',
        meta: { billId: b.id },
        source: 'local',
      })
    })
  } catch (err) {
    console.error('Failed to sync notifications from backend:', err)
  }

  // 6. Backend-persisted, user-scoped notifications (authoritative source).
  let backendRows: SystemNotification[] = []
  const fetched = await fetchBackendNotifications()
  if (fetched) backendRows = fetched.filter((n) => !deletedSet.has(n.id))

  // Sort by newest time first
  generated.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())

  // A prefix is wiped and rebuilt from the DB when this role can read that
  // module. When the role is no longer allowed to read it, the previously
  // cached rows must be dropped too (otherwise they would keep showing after
  // a permission change). Only a transient fetch failure keeps them.
  const ownedPrefixes = [
    (apptOk || !canView('appointment.view')) ? 'appt-' : null,
    (encOk || !canView('encounter.view')) ? 'enc-' : null,
    (patOk || !canView('patient.view')) ? 'pat-' : null,
    (billOk || !canView('billing.view')) ? 'bill-' : null,
    (admOk || !canView('admission.view')) ? 'adm-' : null,
  ].filter((prefix): prefix is string => Boolean(prefix))

  // If a local mutation (e.g. Clear All / Delete) occurred while this sync was
  // in flight, discard this stale snapshot instead of resurrecting deleted rows.
  if (clearInFlight || mutationVersion !== startVersion) {
    return getStoredNotifications()
  }

  const current = getStoredNotifications()
  const custom = current.filter((c) => !ownedPrefixes.some((prefix) => c.id.startsWith(prefix)))
  const merged = mergeNotifications(backendRows, [...custom, ...generated])

  saveNotifications(merged)
  return merged
}
