import { lazy, Suspense } from 'react'
import { useAuth } from '../../lib/auth'
import { DashboardLoading } from '../../components/dashboard/QuickActions'

const SuperAdminDashboard = lazy(() => import('../dashboards/SuperAdminDashboard'))
const HospitalAdminDashboard = lazy(() => import('../dashboards/HospitalAdminDashboard'))
const DoctorDashboard = lazy(() => import('../dashboards/DoctorDashboard'))
const LabDashboard = lazy(() => import('../dashboards/LabDashboard'))
const PharmacistDashboard = lazy(() => import('../dashboards/PharmacistDashboard'))
const NurseDashboard = lazy(() => import('../dashboards/NurseDashboard'))
const BillingDashboard = lazy(() => import('../dashboards/BillingDashboard'))
const ReceptionistDashboard = lazy(() => import('../dashboards/ReceptionistDashboard'))
const StaffOpsDashboard = lazy(() => import('../dashboards/StaffOpsDashboard'))

/**
 * Role-aware dashboard dispatcher.
 * Renders the dedicated dashboard for the authenticated user's backend role
 * while preserving `/admin` and `/admin/dashboard` as unified entry points.
 */
export default function Dashboard() {
  const { user } = useAuth()
  const role = user?.role_name || ''

  const renderDashboard = () => {
    switch (role) {
      case 'SUPER_ADMIN':
        return <SuperAdminDashboard />
      case 'HOSPITAL_ADMIN':
      case 'ADMIN':
        return <HospitalAdminDashboard />
      case 'DOCTOR':
      case 'PANCHAKARMA_DOCTOR':
        return <DoctorDashboard />
      case 'LAB_STAFF':
        return <LabDashboard />
      case 'PHARMACIST':
        return <PharmacistDashboard />
      case 'NURSE':
        return <NurseDashboard />
      case 'BILLING_ACCOUNTS':
        return <BillingDashboard />
      case 'RECEPTIONIST':
        return <ReceptionistDashboard />
      case 'THERAPIST':
      case 'DIET_KITCHEN':
      case 'WARD_STAFF':
        return <StaffOpsDashboard />
      default:
        return <ReceptionistDashboard />
    }
  }

  return (
    <Suspense fallback={<DashboardLoading label="Loading Role Dashboard..." />}>
      {renderDashboard()}
    </Suspense>
  )
}
