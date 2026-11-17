/* oxlint-disable react/only-export-components -- hook lives in one file */
import { useMemo } from 'react'
import { useAuth } from './auth'

export type PatientSection =
  | 'profile'
  | 'appointments'
  | 'timeline'
  | 'prescriptions'
  | 'billing'
  | 'documents'
  | 'lab'
  | 'dispensing'

export const PATIENT_SECTION_PERMISSIONS: Record<PatientSection, string> = {
  profile: 'patient.view',
  appointments: 'appointment.view',
  timeline: 'clinical.view',
  prescriptions: 'prescription.view',
  billing: 'billing.view',
  documents: 'patient.view',
  lab: 'lab.view',
  dispensing: 'pharmacy.view',
}

export interface PatientAccess {
  role: string
  isPharmacist: boolean
  isSuperAdmin: boolean
  permissions: string[]
  can: (permission: string | string[]) => boolean
  canAny: (permissions: string[]) => boolean
  canSee: (section: PatientSection) => boolean

  canSeeAppointments: boolean
  canSeeTimeline: boolean
  canSeePrescriptions: boolean
  canSeeBilling: boolean
  canSeeDocuments: boolean
  canSeeLabModule: boolean
  canSeeLabResults: boolean
  canSeeDispensing: boolean

  canEditPatient: boolean
  canDeletePatient: boolean
  canCreateAppointment: boolean
  canUpdateAppointment: boolean
  canCreateAdmission: boolean
  canViewAdmission: boolean
  canUploadDocuments: boolean
  canDispense: boolean
  canVerifyPrescription: boolean
  canCancelPrescription: boolean
}

export function usePatientAccess(): PatientAccess {
  const { user } = useAuth()

  return useMemo(() => {
    const role = user?.role_name ?? ''
    const isSuperAdmin = role === 'SUPER_ADMIN'
    const permissions = user?.permissions ?? []

    const can = (permission: string | string[]) => {
      if (isSuperAdmin) return true
      const required = Array.isArray(permission) ? permission : [permission]
      return required.every((p) => permissions.includes(p))
    }
    const canAny = (list: string[]) => {
      if (isSuperAdmin) return true
      return list.some((p) => permissions.includes(p))
    }
    const canSee = (section: PatientSection) => can(PATIENT_SECTION_PERMISSIONS[section])

    const canSeeLabModule = canSee('lab')
    const canSeeTimeline = canSee('timeline')

    return {
      role,
      isPharmacist: role === 'PHARMACIST',
      isSuperAdmin,
      permissions,
      can,
      canAny,
      canSee,

      canSeeAppointments: canSee('appointments'),
      canSeeTimeline,
      canSeePrescriptions: canSee('prescriptions'),
      canSeeBilling: canSee('billing'),
      canSeeDocuments: canSee('documents'),
      canSeeLabModule,
      canSeeLabResults: canSeeLabModule || canSeeTimeline,
      canSeeDispensing: canSee('dispensing'),

      canEditPatient: can('patient.update'),
      canDeletePatient: can('patient.delete'),
      canCreateAppointment: can('appointment.create'),
      canUpdateAppointment: can('appointment.update'),
      canCreateAdmission: can('admission.create'),
      canViewAdmission: can('admission.view'),
      canUploadDocuments: can('patient.update'),
      canDispense: can('pharmacy.dispense'),
      canVerifyPrescription: can('prescription.verify'),
      canCancelPrescription: can('prescription.cancel'),
    }
  }, [user])
}