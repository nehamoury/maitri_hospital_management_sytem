import { lazy, Suspense, useEffect } from 'react'
import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { getPortalUser } from './lib/api'
import { scrollToTop } from './lib/smoothScroll'
import { AdminLayout, AdminProtected } from './components/AdminLayout'
import { PublicPage, PortalShell } from './components/PublicLayout'
import { PermissionGate, RoleGate, RoleExcludeGate } from './lib/can'
import { PageVisibilityProvider, PageVisibilityGate, PAGE_KEYS } from './lib/pageVisibility'
import { Toaster } from 'sonner'

const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'))
const Dashboard = lazy(() => import('./pages/admin/Dashboard'))
const DoctorDashboard = lazy(() => import('./pages/dashboards/DoctorDashboard'))
const NurseDashboard = lazy(() => import('./pages/dashboards/NurseDashboard'))
const LabDashboard = lazy(() => import('./pages/dashboards/LabDashboard'))
const PharmacistDashboard = lazy(() => import('./pages/dashboards/PharmacistDashboard'))
const ReceptionistDashboard = lazy(() => import('./pages/dashboards/ReceptionistDashboard'))
const BillingDashboard = lazy(() => import('./pages/dashboards/BillingDashboard'))
const Patients = lazy(() => import('./pages/admin/Patients'))
const PatientNew = lazy(() => import('./pages/admin/PatientNew'))
const PatientDetail = lazy(() => import('./pages/admin/PatientDetail'))
const Appointments = lazy(() => import('./pages/admin/Appointments'))
const Encounters = lazy(() => import('./pages/admin/Encounters'))
const QueueManagement = lazy(() => import('./pages/admin/QueueManagement'))
const Consultation = lazy(() => import('./pages/admin/Consultation'))
const Prescriptions = lazy(() => import('./pages/admin/Prescriptions'))
const PrescriptionsList = lazy(() => import('./pages/admin/PrescriptionsList'))
const Referrals = lazy(() => import('./pages/admin/Referrals'))
const ReferralDetail = lazy(() => import('./pages/admin/ReferralDetail'))
const TreatmentPlans = lazy(() => import('./pages/admin/TreatmentPlans'))
const TreatmentPlanDetail = lazy(() => import('./pages/admin/TreatmentPlanDetail'))
const TreatmentSessions = lazy(() => import('./pages/admin/TreatmentSessions'))
const ProgressNotes = lazy(() => import('./pages/admin/ProgressNotes'))
const Pharmacy = lazy(() => import('./pages/admin/Pharmacy'))
const Billing = lazy(() => import('./pages/admin/Billing'))
const Diet = lazy(() => import('./pages/admin/diet/KitchenDashboard'))
const Admissions = lazy(() => import('./pages/admin/Admissions'))
const AdmissionDetail = lazy(() => import('./pages/admin/AdmissionDetail'))
const NurseMedicationChart = lazy(() => import('./pages/admin/NurseMedicationChart'))
const Wards = lazy(() => import('./pages/admin/Wards'))
const Reports = lazy(() => import('./pages/admin/reports/Reports'))
const Lab = lazy(() => import('./pages/admin/lab/Lab'))
const Doctors = lazy(() => import('./pages/admin/Doctors'))
const DoctorNew = lazy(() => import('./pages/admin/DoctorNew'))
const DoctorAdminDetail = lazy(() => import('./pages/admin/DoctorAdminDetail'))
const DoctorSchedule = lazy(() => import('./pages/admin/DoctorSchedule'))
const LeaveManagement = lazy(() => import('./pages/admin/LeaveManagement'))
const AvailabilityCalendar = lazy(() => import('./pages/admin/AvailabilityCalendar'))
const AppointmentReassignment = lazy(() => import('./pages/admin/AppointmentReassignment'))
const LeaveHistory = lazy(() => import('./pages/admin/LeaveHistory'))
const MySchedule = lazy(() => import('./pages/admin/MySchedule'))
const MyLeave = lazy(() => import('./pages/admin/MyLeave'))
const MyAvailability = lazy(() => import('./pages/admin/MyAvailability'))
const AppointmentNew = lazy(() => import('./pages/admin/AppointmentNew'))
const Departments = lazy(() => import('./pages/admin/Departments'))
const DepartmentNew = lazy(() => import('./pages/admin/DepartmentNew'))
const DepartmentDetail = lazy(() => import('./pages/admin/DepartmentDetail'))
const AuditLogs = lazy(() => import('./pages/admin/AuditLogs'))
const Users = lazy(() => import('./pages/admin/Users'))
const UserNew = lazy(() => import('./pages/admin/UserNew'))
const Roles = lazy(() => import('./pages/admin/Roles'))
const Profile = lazy(() => import('./pages/admin/Profile'))
const Notifications = lazy(() => import('./pages/admin/Notifications'))
const PageManagement = lazy(() => import('./pages/admin/PageManagement'))
const BirthRecords = lazy(() => import('./pages/admin/records/BirthRecords'))
const BirthRecordNew = lazy(() => import('./pages/admin/records/BirthRecordNew'))
const BirthRecordDetail = lazy(() => import('./pages/admin/records/BirthRecordDetail'))
const DeathRecords = lazy(() => import('./pages/admin/records/DeathRecords'))
const DeathRecordNew = lazy(() => import('./pages/admin/records/DeathRecordNew'))
const DeathRecordDetail = lazy(() => import('./pages/admin/records/DeathRecordDetail'))

const Home = lazy(() => import('./pages/public/Home'))
const PublicDepartments = lazy(() => import('./pages/public/Departments'))
const PublicDoctors = lazy(() => import('./pages/public/Doctors'))
const DoctorDetail = lazy(() => import('./pages/public/DoctorDetail'))
const Appointment = lazy(() => import('./pages/public/Appointment'))
const Contact = lazy(() => import('./pages/public/Contact'))
const About = lazy(() => import('./pages/public/About'))
const Treatments = lazy(() => import('./pages/public/Treatments'))
const Panchakarma = lazy(() => import('./pages/public/Panchakarma'))
const Facilities = lazy(() => import('./pages/public/Facilities'))
const Research = lazy(() => import('./pages/public/Research'))
const Gallery = lazy(() => import('./pages/public/Gallery'))
const Blog = lazy(() => import('./pages/public/Blog'))
const BlogDetail = lazy(() => import('./pages/public/BlogDetail'))
const NotFound = lazy(() => import('./pages/public/NotFound'))
const Careers = lazy(() => import('./pages/public/Careers'))
const Terms = lazy(() => import('@/pages/public/Terms'))
const Privacy = lazy(() => import('@/pages/public/Privacy'))
const FAQ = lazy(() => import('@/pages/public/FAQ'))

const PatientLogin = lazy(() => import('./pages/portal/PatientLogin'))
const PortalHome = lazy(() => import('./pages/portal/PortalHome'))
const PortalAppointments = lazy(() => import('./pages/portal/PortalAppointments'))
const PortalPrescriptions = lazy(() => import('./pages/portal/PortalPrescriptions'))
const PortalBills = lazy(() => import('./pages/portal/PortalBills'))
const PortalProfile = lazy(() => import('./pages/portal/PortalProfile'))
const PortalTreatmentPlans = lazy(() => import('@/pages/portal/PortalTreatmentPlans')) // new page
const PortalSessions = lazy(() => import('@/pages/portal/PortalSessions')) // new page
const PortalDiet = lazy(() => import('@/pages/portal/PortalDiet'))

function PortalProtected({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const portalUser = getPortalUser()
  if (!portalUser && !(user?.role_name === 'PATIENT')) {
    return <Navigate to="/portal/login" replace />
  }
  return <>{children}</>
}

/**
 * `/admin` renders the authenticated user's role-specific dashboard inside
 * the shared AdminLayout shell.
 */
function AdminHome() {
  return (
    <PageVisibilityGate pageKey={PAGE_KEYS.dashboard}>
      <PermissionGate permission="dashboard.view">
        <Dashboard />
      </PermissionGate>
    </PageVisibilityGate>
  )
}

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
        <p className="text-sm text-slate-500">Loading…</p>
      </div>
    </div>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    scrollToTop(true)
  }, [pathname])

  return null
}

import { ThemeProvider } from './components/ThemeProvider'
import { ScrollProvider } from './components/site/ScrollProvider'
import { ResponsiveDesignInjector } from './components/ResponsiveDesignInjector'

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider defaultTheme="system" storageKey="ahms-theme-system">
        <BrowserRouter>
          <ResponsiveDesignInjector />
          <ScrollProvider>
            <ScrollToTop />
            <AuthProvider>
              <Toaster position="top-right" richColors />
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route path="/login" element={<AdminLogin />} />
                  <Route path="/doctor/dashboard" element={<Navigate to="/admin/doctor/dashboard" replace />} />
                  <Route path="/nurse/dashboard" element={<Navigate to="/admin/nurse/dashboard" replace />} />
                  <Route path="/lab/dashboard" element={<Navigate to="/admin/lab/dashboard" replace />} />
                  <Route path="/pharmacy/dashboard" element={<Navigate to="/admin/pharmacy/dashboard" replace />} />
                  <Route path="/reception/dashboard" element={<Navigate to="/admin/reception/dashboard" replace />} />
                  <Route path="/billing/dashboard" element={<Navigate to="/admin/billing/dashboard" replace />} />

                  <Route path="/admin" element={<AdminProtected><PageVisibilityProvider><AdminLayout /></PageVisibilityProvider></AdminProtected>}>
                    <Route index element={<AdminHome />} />
                    <Route path="dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission="dashboard.view"><Dashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="doctor/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['consultation.create', 'treatment.create']} mode="any"><DoctorDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="nurse/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['dashboard.view', 'admission.view']}><NurseDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="lab/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['dashboard.view', 'lab.view']}><LabDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="pharmacy/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['dashboard.view', 'pharmacy.view']}><PharmacistDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="reception/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['dashboard.view', 'appointment.create']}><ReceptionistDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="billing/dashboard" element={<PageVisibilityGate pageKey={PAGE_KEYS.dashboard}><PermissionGate permission={['dashboard.view', 'billing.view']}><BillingDashboard /></PermissionGate></PageVisibilityGate>} />
                    <Route path="patients" element={<PageVisibilityGate pageKey={PAGE_KEYS.patients}><PermissionGate permission="patient.view"><Patients /></PermissionGate></PageVisibilityGate>} />
                    <Route path="patients/new" element={<PageVisibilityGate pageKey={PAGE_KEYS.patients}><PermissionGate permission="patient.create"><PatientNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="patients/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.patients}><PermissionGate permission="patient.view"><PatientDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="appointments" element={<PageVisibilityGate pageKey={PAGE_KEYS.appointments}><PermissionGate permission="appointment.view"><Appointments /></PermissionGate></PageVisibilityGate>} />
                    <Route path="appointments/new" element={<PageVisibilityGate pageKey={PAGE_KEYS.appointments}><PermissionGate permission="appointment.create"><AppointmentNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="encounters" element={<PageVisibilityGate pageKey={PAGE_KEYS.opd}><PermissionGate permission="encounter.view"><Encounters /></PermissionGate></PageVisibilityGate>} />
                    <Route path="queue-management" element={<RoleExcludeGate roles={['PHARMACIST', 'DIET_KITCHEN']}><PageVisibilityGate pageKey={PAGE_KEYS.tokenBoard}><PermissionGate permission="encounter.view"><QueueManagement /></PermissionGate></PageVisibilityGate></RoleExcludeGate>} />
                    <Route path="queue" element={<Navigate to="/admin/queue-management" replace />} />
                    <Route path="token-board" element={<PageVisibilityGate pageKey={PAGE_KEYS.tokenBoard}><PermissionGate permission="encounter.view"><QueueManagement /></PermissionGate></PageVisibilityGate>} />
                    <Route path="encounters/:id/consultation" element={<PageVisibilityGate pageKey={PAGE_KEYS.consultations}><PermissionGate permission="consultation.view"><Consultation /></PermissionGate></PageVisibilityGate>} />
                    <Route path="encounters/:id/prescriptions" element={<PageVisibilityGate pageKey={PAGE_KEYS.prescriptions}><PermissionGate permission="prescription.view"><Prescriptions /></PermissionGate></PageVisibilityGate>} />
                    <Route path="prescriptions" element={<PageVisibilityGate pageKey={PAGE_KEYS.prescriptions}><PermissionGate permission="prescription.view"><PrescriptionsList /></PermissionGate></PageVisibilityGate>} />
                    <Route path="referrals" element={<PageVisibilityGate pageKey={PAGE_KEYS.referrals}><PermissionGate permission="referral.view"><Referrals /></PermissionGate></PageVisibilityGate>} />
                    <Route path="referrals/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.referrals}><PermissionGate permission="referral.view"><ReferralDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="treatment-plans" element={<PageVisibilityGate pageKey={PAGE_KEYS.treatmentPlans}><PermissionGate permission="treatment.view"><TreatmentPlans /></PermissionGate></PageVisibilityGate>} />
                    <Route path="treatment-plans/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.treatmentPlans}><PermissionGate permission="treatment.view"><TreatmentPlanDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="treatment-sessions" element={<PageVisibilityGate pageKey={PAGE_KEYS.treatmentSessions}><PermissionGate permission="treatment.session"><TreatmentSessions /></PermissionGate></PageVisibilityGate>} />
                    <Route path="progress-notes" element={<PageVisibilityGate pageKey={PAGE_KEYS.progressNotes}><PermissionGate permission="treatment.view"><ProgressNotes /></PermissionGate></PageVisibilityGate>} />
                    <Route path="pharmacy" element={<PageVisibilityGate pageKey={PAGE_KEYS.pharmacy}><PermissionGate permission="pharmacy.view"><Pharmacy /></PermissionGate></PageVisibilityGate>} />
                    <Route path="diet" element={<PageVisibilityGate pageKey={PAGE_KEYS.diet}><PermissionGate permission="diet.manage"><Diet /></PermissionGate></PageVisibilityGate>} />
                    <Route path="billing" element={<PageVisibilityGate pageKey={PAGE_KEYS.billing}><PermissionGate permission="billing.view"><Billing /></PermissionGate></PageVisibilityGate>} />
                    <Route path="admissions" element={<PageVisibilityGate pageKey={PAGE_KEYS.ipd}><PermissionGate permission="admission.view"><Admissions /></PermissionGate></PageVisibilityGate>} />
                    <Route path="admissions/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.ipd}><PermissionGate permission="admission.view"><AdmissionDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="nurse-medication-chart/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.ipd}><PermissionGate permission="ipd.medication.administer"><NurseMedicationChart /></PermissionGate></PageVisibilityGate>} />
                    <Route path="wards" element={<PageVisibilityGate pageKey={PAGE_KEYS.wards}><PermissionGate permission="ward.view"><Wards /></PermissionGate></PageVisibilityGate>} />
                    <Route path="reports" element={<PageVisibilityGate pageKey={PAGE_KEYS.reports}><PermissionGate permission="reports.view"><Reports /></PermissionGate></PageVisibilityGate>} />
                    <Route path="reports/:reportType" element={<PageVisibilityGate pageKey={PAGE_KEYS.reports}><PermissionGate permission="reports.view"><Reports /></PermissionGate></PageVisibilityGate>} />
                    <Route path="lab" element={<PageVisibilityGate pageKey={PAGE_KEYS.laboratory}><PermissionGate permission="lab.view"><Lab /></PermissionGate></PageVisibilityGate>} />
                    <Route path="records/birth" element={<PermissionGate permission="record.view"><BirthRecords /></PermissionGate>} />
                    <Route path="records/birth/new" element={<PermissionGate permission="record.create"><BirthRecordNew /></PermissionGate>} />
                    <Route path="records/birth/:id" element={<PermissionGate permission="record.view"><BirthRecordDetail /></PermissionGate>} />
                    <Route path="records/death" element={<PermissionGate permission="record.view"><DeathRecords /></PermissionGate>} />
                    <Route path="records/death/new" element={<PermissionGate permission="record.create"><DeathRecordNew /></PermissionGate>} />
                    <Route path="records/death/:id" element={<PermissionGate permission="record.view"><DeathRecordDetail /></PermissionGate>} />
                    <Route path="doctors" element={<PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><Doctors /></PermissionGate></PageVisibilityGate>} />
                    <Route path="doctors/new" element={<PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.create"><DoctorNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="doctors/:id/edit" element={<PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.update"><DoctorNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="doctors/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><DoctorAdminDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="doctor-schedule" element={<PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><DoctorSchedule /></PermissionGate></PageVisibilityGate>} />
                    <Route path="leave-management" element={<RoleExcludeGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><LeaveManagement /></PermissionGate></PageVisibilityGate></RoleExcludeGate>} />
                    <Route path="availability-calendar" element={<RoleExcludeGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><AvailabilityCalendar /></PermissionGate></PageVisibilityGate></RoleExcludeGate>} />
                    <Route path="appointment-reassignment" element={<PageVisibilityGate pageKey={PAGE_KEYS.appointments}><PermissionGate permission="appointment.update"><AppointmentReassignment /></PermissionGate></PageVisibilityGate>} />
                    <Route path="leave-history" element={<RoleExcludeGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PageVisibilityGate pageKey={PAGE_KEYS.doctors}><PermissionGate permission="doctor.view"><LeaveHistory /></PermissionGate></PageVisibilityGate></RoleExcludeGate>} />
                    {/* Doctor self-service workspace: backend binds these pages
                      to the authenticated doctor's own record. */}
                    <Route path="my-schedule" element={<RoleGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PermissionGate permission="doctor.schedule.self"><MySchedule /></PermissionGate></RoleGate>} />
                    <Route path="my-leave" element={<RoleGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PermissionGate permission="doctor.view"><MyLeave /></PermissionGate></RoleGate>} />
                    <Route path="my-availability" element={<RoleGate roles={['DOCTOR', 'PANCHAKARMA_DOCTOR']}><PermissionGate permission="doctor.view"><MyAvailability /></PermissionGate></RoleGate>} />
                    <Route path="departments" element={<PageVisibilityGate pageKey={PAGE_KEYS.departments}><PermissionGate permission="department.view"><Departments /></PermissionGate></PageVisibilityGate>} />
                    <Route path="departments/new" element={<PageVisibilityGate pageKey={PAGE_KEYS.departments}><PermissionGate permission="department.create"><DepartmentNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="departments/:id" element={<PageVisibilityGate pageKey={PAGE_KEYS.departments}><PermissionGate permission="department.view"><DepartmentDetail /></PermissionGate></PageVisibilityGate>} />
                    <Route path="audit" element={<PageVisibilityGate pageKey={PAGE_KEYS.auditLogs}><PermissionGate permission="audit.view"><AuditLogs /></PermissionGate></PageVisibilityGate>} />
                    <Route path="users" element={<PageVisibilityGate pageKey={PAGE_KEYS.staffUsers}><PermissionGate permission="user.view"><Users /></PermissionGate></PageVisibilityGate>} />
                    <Route path="users/new" element={<PageVisibilityGate pageKey={PAGE_KEYS.staffUsers}><PermissionGate permission="user.create"><UserNew /></PermissionGate></PageVisibilityGate>} />
                    <Route path="roles" element={<RoleGate roles={['SUPER_ADMIN']}><PageVisibilityGate pageKey={PAGE_KEYS.roles}><PermissionGate permission={['role.view', 'role.manage']} mode="any"><Roles /></PermissionGate></PageVisibilityGate></RoleGate>} />
                    <Route path="page-management" element={<RoleGate roles={['SUPER_ADMIN']}><PermissionGate permission="config.manage"><PageManagement /></PermissionGate></RoleGate>} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="notifications" element={<Notifications />} />
                  </Route>

                  <Route path="/portal/login" element={<PageVisibilityProvider><PublicPage><PageVisibilityGate pageKey={PAGE_KEYS.patientPortal}><PatientLogin /></PageVisibilityGate></PublicPage></PageVisibilityProvider>} />
                  <Route
                    path="/portal"
                    element={
                      <PageVisibilityProvider>
                        <PortalProtected>
                          <PublicPage>
                            <PortalShell />
                          </PublicPage>
                        </PortalProtected>
                      </PageVisibilityProvider>
                    }
                  >
                    <Route index element={<PortalHome />} />
                    <Route path="appointments" element={<PortalAppointments />} />
                    <Route path="prescriptions" element={<PortalPrescriptions />} />
                    <Route path="bills" element={<PortalBills />} />
                    <Route path="profile" element={<PortalProfile />} />
                    <Route path="treatment-plans" element={<PortalTreatmentPlans />} />
                    <Route path="sessions" element={<PortalSessions />} />
                    <Route path="diet" element={<PortalDiet />} />
                  </Route>

                  <Route path="/" element={<PublicPage><Home /></PublicPage>} />
                  <Route path="/about" element={<PublicPage><About /></PublicPage>} />
                  <Route path="/departments" element={<PublicPage><PublicDepartments /></PublicPage>} />
                  <Route path="/doctors" element={<PublicPage><PublicDoctors /></PublicPage>} />
                  <Route path="/doctors/:slug" element={<PublicPage><DoctorDetail /></PublicPage>} />
                  <Route path="/treatments" element={<PublicPage><Treatments /></PublicPage>} />
                  <Route path="/panchakarma" element={<PublicPage><Panchakarma /></PublicPage>} />
                  <Route path="/facilities" element={<PublicPage><Facilities /></PublicPage>} />
                  <Route path="/research" element={<PublicPage><Research /></PublicPage>} />
                  <Route path="/gallery" element={<PublicPage><Gallery /></PublicPage>} />
                  <Route path="/blog" element={<PublicPage><Blog /></PublicPage>} />
                  <Route path="/blog/:id" element={<PublicPage><BlogDetail /></PublicPage>} />
                  <Route path="/appointment" element={<PageVisibilityProvider><PageVisibilityGate pageKey={PAGE_KEYS.onlineBooking}><PublicPage><Appointment /></PublicPage></PageVisibilityGate></PageVisibilityProvider>} />
                  <Route path="/contact" element={<PublicPage><Contact /></PublicPage>} />
                  <Route path="/careers" element={<PublicPage><Careers /></PublicPage>} />
                  <Route path="/terms" element={<PublicPage><Terms /></PublicPage>} />
                  <Route path="/privacy" element={<PublicPage><Privacy /></PublicPage>} />
                  <Route path="/faq" element={<PublicPage><FAQ /></PublicPage>} />

                  <Route path="*" element={<PublicPage><NotFound /></PublicPage>} />
                </Routes>
              </Suspense>
            </AuthProvider>
          </ScrollProvider>
        </BrowserRouter>
      </ThemeProvider>
    </MotionConfig>
  )
}