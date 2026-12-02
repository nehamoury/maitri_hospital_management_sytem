import axios from 'axios'

export const USER_KEY = 'ahms_user'
export const PORTAL_USER_KEY = 'ahms_portal_user'

export interface ApiUser {
  id: string
  full_name: string
  email: string
  mobile: string
  role_name: string
  must_change_password?: boolean
  permissions: string[]
}

export interface LoginResponse {
  access_token: string
  refresh_token: string
  expires_in_seconds: number
  user: ApiUser
}

export interface ApiResponse<T> {
  success: boolean
  message?: string
  error?: string
  data: T
}

/**
 * Tokens are stored as HttpOnly cookies by the server (`ahms_access` staff,
 * `ahms_portal_access` portal) so JavaScript can never read them. The axios
 * instances send credentials and the browser attaches the right cookie
 * automatically. Bearer fallback remains supported by the server for CLI/curl
 * and QA scripts.
 */
export function getToken(): string | null {
  return null // access token is not visible to JS now
}
export function getRefreshToken(): string | null {
  return null
}
export function getPortalToken(): string | null {
  return null
}
export function getPortalRefreshToken(): string | null {
  return null
}

export function saveAuth(data: LoginResponse, portal = false) {
  const uk = portal ? PORTAL_USER_KEY : USER_KEY
  localStorage.setItem(uk, JSON.stringify(data.user))
}

export function clearAuth() {
  localStorage.removeItem(USER_KEY)
}

export function clearPortalAuth() {
  localStorage.removeItem(PORTAL_USER_KEY)
}

export function getPortalUser(): ApiUser | null {
  const raw = localStorage.getItem(PORTAL_USER_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<ApiUser>
    return { permissions: [], ...parsed } as ApiUser
  } catch {
    return null
  }
}

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
})

export const portalApi = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
})

// Refresh single-flight: all simultaneous 401s share one token rotation.
let adminRefreshPromise: Promise<unknown> | null = null
let portalRefreshPromise: Promise<unknown> | null = null

async function doRefresh(): Promise<void> {
  await axios.post('/api/v1/auth/refresh', {}, { withCredentials: true })
}

api.interceptors.response.use(
  (r) => r,
  (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes('/auth/refresh')) {
      originalRequest._retry = true
      if (!adminRefreshPromise) {
        adminRefreshPromise = doRefresh()
          .catch((err) => {
            clearAuth()
            window.location.href = '/login'
            throw err
          })
          .finally(() => {
            adminRefreshPromise = null
          })
      }
      return adminRefreshPromise.then(() => api(originalRequest))
    }
    return Promise.reject(error)
  },
)

portalApi.interceptors.response.use(
  (r) => r,
  (error) => {
    const originalRequest = error.config
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes('/auth/refresh')) {
      originalRequest._retry = true
      if (!portalRefreshPromise) {
        portalRefreshPromise = doRefresh()
          .catch((err) => {
            clearPortalAuth()
            window.location.href = '/portal/login'
            throw err
          })
          .finally(() => {
            portalRefreshPromise = null
          })
      }
      return portalRefreshPromise.then(() => portalApi(originalRequest))
    }
    return Promise.reject(error)
  },
)

export function errorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as ApiResponse<unknown> | undefined
    if (data?.error) return data.error
    if (data?.message) return data.message
  }
  return fallback
}

// openPrescriptionPrint fetches the backend-rendered HTML slip via the
// credentialed axios client and opens it in a print-ready new tab.
export async function openPrescriptionPrint(id: string): Promise<void> {
  return openDocPrint(`/prescriptions/${id}/print`)
}

// openDocPrint fetches a backend-rendered hospital print document
// (OPD slip, case file, vital chart, progress slip, case history, discharge
// slip, consultation note ...) and writes it into a print-ready new tab.
export async function openDocPrint(path: string, params?: Record<string, string>): Promise<void> {
  const win = window.open('', '_blank')
  if (win) {
    win.document.open()
    win.document.write('<!DOCTYPE html><html><head><title>Loading Document...</title><style>body{font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#475569;font-size:14px;}</style></head><body>Loading document for print...</body></html>')
    win.document.close()
  }
  try {
    const res = await api.get<string>(path, {
      params,
      responseType: 'text',
    })
    if (win && !win.closed) {
      win.document.open()
      win.document.write(res.data)
      win.document.close()
      win.focus()
    } else {
      const blob = new Blob([res.data], { type: 'text/html' })
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
    }
  } catch (err) {
    if (win && !win.closed) {
      win.close()
    }
    throw err
  }
}

export async function openPortalDocPrint(path: string): Promise<void> {
  const res = await portalApi.get<string>(path, { responseType: 'text' })
  const win = window.open('', '_blank')
  if (!win) throw new Error('Popup blocked')
  win.document.open()
  win.document.write(res.data)
  win.document.close()
  win.focus()
}

// downloadBillPdf fetches the backend-rendered PDF receipt for a bill and
// triggers a browser download (Save-As filename taken from the bill number).
export async function downloadBillPdf(id: string, billNo?: string): Promise<void> {
  const res = await api.get<Blob>(`/bills/${id}/print/pdf`, { responseType: 'blob' })
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `bill-${billNo || id}.pdf`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000)
}

// ---------------------------------------------------------------------------
// Reports API
// ---------------------------------------------------------------------------
export interface ReportFilters {
  from?: string
  to?: string
  department_id?: string
  doctor_id?: string
  group_by?: string
  expiry_days?: number
}

export const reportsApi = {
  getSummary: (f: ReportFilters) => api.get('/reports/summary', { params: f }).then((r) => r.data),
  getDepartmentDistribution: (f: ReportFilters) =>
    api.get('/reports/department-distribution', { params: f }).then((r) => r.data),
  getRevenue: (f: ReportFilters) => api.get('/reports/revenue', { params: f }).then((r) => r.data),
  getPharmacyDispensing: (f: ReportFilters) =>
    api.get('/reports/pharmacy-dispensing', { params: f }).then((r) => r.data),
  getPharmacyStock: (f: ReportFilters) =>
    api.get('/reports/pharmacy-stock', { params: f }).then((r) => r.data),
  getDoctors: (f: ReportFilters) => api.get('/reports/doctors', { params: f }).then((r) => r.data),
  getPatients: (f: ReportFilters) => api.get('/reports/patients', { params: f }).then((r) => r.data),
  getPanchakarma: (f: ReportFilters) =>
    api.get('/reports/panchakarma', { params: f }).then((r) => r.data),
  getReferrals: (f: ReportFilters) => api.get('/reports/referrals', { params: f }).then((r) => r.data),
  getPurchaseRegister: (f: ReportFilters) =>
    api.get('/reports/pharmacy-purchase', { params: f }).then((r) => r.data),
  getSalesRegister: (f: ReportFilters) =>
    api.get('/reports/pharmacy-sales', { params: f }).then((r) => r.data),
  getStockValuation: (f: ReportFilters) =>
    api.get('/reports/pharmacy-valuation', { params: f }).then((r) => r.data),

  exportReport: async (report: string, format: string, filters: ReportFilters) => {
    if (format === 'print') {
      const res = await api.get('/reports/export', {
        params: { report, format, ...filters },
        responseType: 'text',
      })
      const win = window.open('', '_blank')
      if (!win) throw new Error('Popup blocked')
      win.document.open()
      win.document.write(res.data)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 300)
      return
    }

    const res = await api.get('/reports/export', {
      params: { report, format, ...filters },
      responseType: 'blob',
    })

    const url = window.URL.createObjectURL(new Blob([res.data]))
    const link = document.createElement('a')
    link.href = url

    // Extract filename from Content-Disposition header if possible
    let filename = `${report}-${format}-export`
    const disposition = res.headers['content-disposition']
    if (disposition && disposition.indexOf('filename=') !== -1) {
      const matches = /filename="?([^"]+)"?/.exec(disposition)
      if (matches != null && matches[1]) {
        filename = matches[1]
      }
    } else {
      filename = `${report}.${format === 'excel' ? 'xls' : format}`
    }

    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  },
}

// ─── Lab API ──────────────────────────────────────────────────────────────────

export interface LabCategory {
  id: string
  name: string
  code: string
  description: string
  is_active: boolean
}

export interface LabTest {
  id: string
  category_id: string
  category_name?: string
  name: string
  code: string
  sample_type: string
  method: string
  unit: string
  reference_range_male: string
  reference_range_female: string
  reference_range_child: string
  turnaround_hours: number
  turnaround_minutes?: number
  cost: number
  is_active: boolean
}

export interface LabOrderItem {
  id: string
  test_id: string
  test_name: string
  test_code: string
  test_unit: string
  sample_type: string
  cost?: number
  status: string
  result_value?: string
  result_unit?: string
  result_text?: string
  result_flag?: string
  reference_range_snapshot?: string
  remarks?: string
  resulted_by_name?: string
  resulted_at?: string
  verified_by_name?: string
  verified_at?: string
}

export interface LabSample {
  id: string
  order_id: string
  sample_type: string
  collection_method: string
  barcode?: string
  volume_ml?: number
  is_adequate: boolean
  notes?: string
  collected_by_name: string
  collected_at: string
}

export interface LabOrder {
  id: string
  order_no: string
  patient_id: string
  patient_name: string
  patient_uhid: string
  patient_age?: number
  patient_gender?: string
  patient_mobile?: string
  patient_address?: string
  total_amount?: number
  encounter_id?: string
  admission_id?: string
  department_id?: string
  ordered_by: string
  status: string
  priority: string
  clinical_notes: string
  cancel_reason?: string
  doctor_remarks?: string
  reviewed_by?: string
  reviewed_at?: string
  items: LabOrderItem[]
  sample?: LabSample
  created_at: string
}

export interface LabOrderListItem {
  id: string
  order_no: string
  patient_name: string
  patient_uhid: string
  status: string
  priority: string
  test_count: number
  pending_count: number
  ordered_by: string
  created_at: string
}

export const labApi = {
  // Categories
  listCategories: (activeOnly = true) =>
    api.get<ApiResponse<LabCategory[]>>('/lab/categories', { params: { active_only: activeOnly } }),
  createCategory: (data: Partial<LabCategory>) =>
    api.post<ApiResponse<LabCategory>>('/lab/categories', data),
  updateCategory: (id: string, data: Partial<LabCategory>) =>
    api.put<ApiResponse<LabCategory>>(`/lab/categories/${id}`, data),

  // Tests
  listTests: (categoryId?: string, activeOnly = true) =>
    api.get<ApiResponse<LabTest[]>>('/lab/tests', { params: { category_id: categoryId, active_only: activeOnly } }),
  createTest: (data: Partial<LabTest>) =>
    api.post<ApiResponse<LabTest>>('/lab/tests', data),
  updateTest: (id: string, data: Partial<LabTest>) =>
    api.put<ApiResponse<LabTest>>(`/lab/tests/${id}`, data),

  // Orders
  listOrders: (params?: Record<string, string | number>) =>
    api.get<ApiResponse<{ data: LabOrderListItem[]; total: number; page: number }>>('/lab/orders', { params }),
  getOrder: (id: string) =>
    api.get<ApiResponse<LabOrder>>(`/lab/orders/${id}`),
  createOrder: (data: object) =>
    api.post<ApiResponse<LabOrder>>('/lab/orders', data),
  cancelOrder: (id: string, reason: string) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/cancel`, { reason }),

  // Workflow
  collectSample: (id: string, data: object) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/collect`, data),
  markProcessing: (id: string) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/process`, {}),
  enterResults: (id: string, results: object[]) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/result`, { results }),
  verifyResults: (id: string) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/verify`, {}),
  doctorReview: (id: string, doctor_remarks: string) =>
    api.put<ApiResponse<null>>(`/lab/orders/${id}/review`, { doctor_remarks }),

  // Print report
  printReport: (id: string) =>
    api.get<string>(`/lab/orders/${id}/report`).then(r => {
      const win = window.open('', '_blank')
      if (win) { win.document.write(r.data); win.document.close(); win.print() }
    }),

  // Patient timeline
  patientOrders: (patientId: string) =>
    api.get<ApiResponse<LabOrderListItem[]>>(`/patients/${patientId}/lab-orders`),
}

// ─── Diet API ──────────────────────────────────────────────────────────────────

export interface CreateDietPlanReq {
  admission_id: string
  patient_id: string
  diet_type: string
  pathya?: string
  apathya?: string
  special_instructions?: string
  start_date: string
  end_date: string
}

export const dietApi = {
  createDietPlan: (data: CreateDietPlanReq) =>
    api.post<ApiResponse<any>>('/diet/plans', data),
  getActiveDietPlan: (admissionId: string) =>
    api.get<ApiResponse<any>>(`/diet/plans/active?admission_id=${admissionId}`),
  listDietPlans: (admissionId: string) =>
    api.get<ApiResponse<any[]>>(`/diet/plans?admission_id=${admissionId}`),
  updateDietPlan: (id: string, data: CreateDietPlanReq) =>
    api.put<ApiResponse<any>>(`/diet/plans/${id}`, data),
  renewDietPlan: (id: string, endDate: string) =>
    api.post<ApiResponse<any>>(`/diet/plans/${id}/renew`, { end_date: endDate }),
  cancelDietPlan: (id: string, reason?: string) =>
    api.put<ApiResponse<null>>(`/diet/plans/${id}/cancel`, { reason }),
  generateDailyMeals: (date?: string) =>
    api.post<ApiResponse<{ count: number }>>('/diet/generate-meals', { date }),
  getKitchenSheet: (params?: Record<string, string | number>) =>
    api.get<ApiResponse<any[]>>('/diet/kitchen-sheet', { params }),
  updateMealStatus: (id: string, status: string, remarks?: string) =>
    api.put<ApiResponse<null>>(`/diet/meals/${id}/status`, { status, remarks }),
  createManualMeal: (data: { admission_id: string; meal_type: string; scheduled_date?: string; special_instructions?: string }) =>
    api.post<ApiResponse<any>>('/diet/meals', data),
  cancelMeal: (id: string, reason: string) =>
    api.put<ApiResponse<null>>(`/diet/meals/${id}/cancel`, { reason }),
  getWardList: () =>
    api.get<ApiResponse<any[]>>('/diet/ward-list'),
  getKitchenAdmissions: () =>
    api.get<ApiResponse<any[]>>('/diet/admissions'),
  listDietTemplates: (activeOnly?: boolean) =>
    api.get<ApiResponse<any[]>>('/diet/templates', { params: { active: activeOnly } }),
  createDietTemplate: (data: { name: string; pathya?: string; apathya?: string; special_instructions?: string }) =>
    api.post<ApiResponse<any>>('/diet/templates', data),
  updateDietTemplate: (id: string, data: { name: string; pathya?: string; apathya?: string; special_instructions?: string; is_active?: boolean }) =>
    api.put<ApiResponse<any>>(`/diet/templates/${id}`, data),
  // Food groups and food master items (read: any diet user, write: diet.manage)
  listFoodGroups: (activeOnly?: boolean) =>
    api.get<ApiResponse<any[]>>('/diet/food-groups', { params: { active: activeOnly } }),
  createFoodGroup: (data: { code?: string; name: string; description?: string; sort_order?: number; is_active?: boolean }) =>
    api.post<ApiResponse<any>>('/diet/food-groups', data),
  updateFoodGroup: (id: string, data: { code?: string; name: string; description?: string; sort_order?: number; is_active?: boolean }) =>
    api.put<ApiResponse<any>>(`/diet/food-groups/${id}`, data),
  createFoodItem: (data: { group_id: string; name: string; default_meals?: string[]; portion?: string; sort_order?: number; is_active?: boolean }) =>
    api.post<ApiResponse<any>>('/diet/food-items', data),
  updateFoodItem: (id: string, data: { group_id: string; name: string; default_meals?: string[]; portion?: string; sort_order?: number; is_active?: boolean }) =>
    api.put<ApiResponse<any>>(`/diet/food-items/${id}`, data),
  // Day-wise menu (read follows plan scope, write requires diet.order)
  getDietPlanMenu: (planId: string) =>
    api.get<ApiResponse<any>>(`/diet/plans/${planId}/menu`),
  saveDietPlanMenu: (planId: string, data: { days: any[] }) =>
    api.put<ApiResponse<any>>(`/diet/plans/${planId}/menu`, data),
}
