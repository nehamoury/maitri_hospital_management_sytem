import { api } from './api'

export interface SystemNotification {
  id: string
  title: string
  message: string
  category: 'appointment' | 'queue' | 'patient' | 'billing' | 'system'
  time: string // ISO string
  read: boolean
  link: string
  priority?: 'normal' | 'high' | 'urgent'
  meta?: Record<string, any>
}

const STORAGE_KEY = 'ahms_notifications'
const READ_SET_KEY = 'ahms_read_notifications'
const DELETED_SET_KEY = 'ahms_deleted_notifications'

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

export function getStoredNotifications(): SystemNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch {
    return []
  }
}

export function saveNotifications(notifications: SystemNotification[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications))
    window.dispatchEvent(new CustomEvent('notification_updated'))
  } catch {
    // ignore
  }
}

export function addNotification(
  item: Omit<SystemNotification, 'id' | 'time' | 'read'> & { id?: string; time?: string; read?: boolean }
): SystemNotification {
  const current = getStoredNotifications()
  const id = item.id || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
  const readSet = getSet(READ_SET_KEY)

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
  }

  // Prepend new notification, avoid duplicates
  const filtered = current.filter((n) => n.id !== id)
  const updated = [newNotif, ...filtered]
  saveNotifications(updated)
  return newNotif
}

export function markNotificationAsRead(id: string, read: boolean = true) {
  const readSet = getSet(READ_SET_KEY)
  if (read) {
    readSet.add(id)
  } else {
    readSet.delete(id)
  }
  saveSet(READ_SET_KEY, readSet)

  const current = getStoredNotifications()
  const updated = current.map((n) => (n.id === id ? { ...n, read } : n))
  saveNotifications(updated)
}

export function markAllNotificationsAsRead() {
  const current = getStoredNotifications()
  const readSet = getSet(READ_SET_KEY)
  current.forEach((n) => readSet.add(n.id))
  saveSet(READ_SET_KEY, readSet)

  const updated = current.map((n) => ({ ...n, read: true }))
  saveNotifications(updated)
}

export function deleteNotification(id: string) {
  const deletedSet = getSet(DELETED_SET_KEY)
  deletedSet.add(id)
  saveSet(DELETED_SET_KEY, deletedSet)

  const current = getStoredNotifications()
  const updated = current.filter((n) => n.id !== id)
  saveNotifications(updated)
}

export function clearAllNotifications() {
  const current = getStoredNotifications()
  const deletedSet = getSet(DELETED_SET_KEY)
  current.forEach((n) => deletedSet.add(n.id))
  saveSet(DELETED_SET_KEY, deletedSet)

  saveNotifications([])
}

export async function syncNotificationsFromBackend(): Promise<SystemNotification[]> {
  const readSet = getSet(READ_SET_KEY)
  const deletedSet = getSet(DELETED_SET_KEY)
  const generated: SystemNotification[] = []

  try {
    // 1. Appointments
    const apptRes = await api.get<{ data: any[] }>('/appointments').catch(() => ({ data: { data: [] } }))
    const appointments = apptRes.data?.data || []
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
      })
    })

    // 2. Encounters & OPD Queue
    const encRes = await api.get<{ data: any[] }>('/encounters').catch(() => ({ data: { data: [] } }))
    const encounters = encRes.data?.data || []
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
      })
    })

    // 3. Recent Patients
    const patRes = await api.get<{ data: any[] }>('/patients').catch(() => ({ data: { data: [] } }))
    const patients = patRes.data?.data || []
    patients.slice(0, 10).forEach((p: any) => {
      const id = `pat-${p.id}`
      if (deletedSet.has(id)) return
      generated.push({
        id,
        title: `Patient Registration: ${p.full_name}`,
        message: `Registered as ${p.registration_type || 'Walk-in'} patient. UHID: ${p.uh_id || 'Pending'} • Age: ${p.age || '-'} • City: ${p.city || 'Local'}.`,
        category: 'patient',
        time: p.created_at || new Date().toISOString(),
        read: readSet.has(id),
        link: `/admin/patients/${p.id}`,
        priority: 'normal',
        meta: { patientId: p.id, uhid: p.uh_id },
      })
    })

    // 4. Billing & Invoices
    const billRes = await api.get<{ data: any[] }>('/bills').catch(() => ({ data: { data: [] } }))
    const bills = billRes.data?.data || []
    bills.slice(0, 10).forEach((b: any) => {
      const id = `bill-${b.id}`
      if (deletedSet.has(id)) return
      const isUnpaid = b.payment_status === 'UNPAID' || b.payment_status === 'PENDING'
      generated.push({
        id,
        title: `Invoice ${b.bill_number || '#'}: ₹${b.total_amount || b.net_amount || 0}`,
        message: `Bill status: ${b.payment_status || 'Pending'} for patient ${b.patient_name || 'Hospital Patient'}. Total ₹${b.total_amount || 0}.`,
        category: 'billing',
        time: b.created_at || b.bill_date || new Date().toISOString(),
        read: readSet.has(id),
        link: '/admin/billing',
        priority: isUnpaid ? 'urgent' : 'normal',
        meta: { billId: b.id },
      })
    })
  } catch (err) {
    console.error('Failed to sync notifications from backend:', err)
  }

  // Sort by newest time first
  generated.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())

  // Merge with any manual system notifications that were stored
  const current = getStoredNotifications()
  const custom = current.filter((c) => !c.id.startsWith('appt-') && !c.id.startsWith('enc-') && !c.id.startsWith('pat-') && !c.id.startsWith('bill-'))
  const merged = [...custom, ...generated].filter((n) => !deletedSet.has(n.id))

  saveNotifications(merged)
  return merged
}

