import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Card, Badge, Button, Spinner } from '../../components/ui'
import {
  ArrowLeft,
  Phone,
  Mail,
  GraduationCap,
  Award,
  Calendar,
  Clock,
  Building2,
  Stethoscope,
  ShieldCheck,
} from 'lucide-react'

interface Doctor {
  id: string
  full_name: string
  email: string
  mobile: string
  department_id: string
  department_name: string
  specialization: string
  qualification: string
  designation?: string
  registration_no?: string
  experience_years: number
  consultation_fee: number
  image_url: string
  is_active: boolean
  created_at: string
}

export default function DoctorAdminDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    setLoading(true)
    api
      .get<{ data: Doctor }>(`/doctors/${id}`)
      .then((res) => setDoctor(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load doctor profile')))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="py-20">
        <Spinner label="Loading doctor details..." />
      </div>
    )
  }

  if (error || !doctor) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <div className="p-4 rounded-xl bg-destructive/10 text-destructive text-sm font-semibold">
          {error || 'Doctor profile not found'}
        </div>
        <Button variant="secondary" onClick={() => navigate('/admin/doctors')}>
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Doctors
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span>/</span>
            <Link to="/admin/doctors" className="hover:text-primary transition-colors">Doctors</Link>
            <span>/</span>
            <span className="text-foreground font-semibold">{doctor.full_name}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <Stethoscope className="h-6 w-6 text-primary" />
            Practitioner Profile & Clinical Overview
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/admin/doctors')}>
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Directory
          </Button>

          <Link to={`/admin/appointments/new?doctor_id=${doctor.id}`}>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Calendar className="h-4 w-4 mr-1.5" />
              Book Appointment
            </Button>
          </Link>
        </div>
      </div>

      {/* Main Profile Card */}
      <Card className="overflow-hidden border border-border shadow-xs">
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-6 sm:p-8 border-b border-border">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            {/* Avatar */}
            {doctor.image_url ? (
              <img
                src={doctor.image_url}
                alt={doctor.full_name}
                className="h-24 w-24 rounded-2xl object-cover border-2 border-primary/30 shadow-md shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
            ) : (
              <div className="h-24 w-24 rounded-2xl bg-primary/20 text-primary flex items-center justify-center font-bold text-3xl border-2 border-primary/30 shadow-md shrink-0">
                {doctor.full_name.split(' ').filter(Boolean).map((n) => n[0]).join('').toUpperCase() || 'DR'}
              </div>
            )}

            {/* Header Details */}
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">{doctor.full_name}</h2>
                <Badge color={doctor.is_active ? 'green' : 'red'}>
                  {doctor.is_active ? 'ACTIVE' : 'INACTIVE'}
                </Badge>
                {doctor.designation && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                    {doctor.designation}
                  </span>
                )}
              </div>

              <p className="text-sm text-muted-foreground font-medium flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary shrink-0" />
                <span>{doctor.department_name}</span>
                <span>•</span>
                <span className="font-semibold text-foreground">{doctor.specialization}</span>
              </p>

              {doctor.registration_no && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-mono text-xs font-semibold border border-emerald-200/60">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Council Reg No: {doctor.registration_no}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quick Contact & Vital Metric Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border bg-muted/20">
          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">Direct Phone</span>
            <a
              href={`tel:${doctor.mobile}`}
              className="text-sm font-bold text-foreground hover:text-primary transition-colors flex items-center gap-1.5 mt-1"
            >
              <Phone className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{doctor.mobile}</span>
            </a>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">Official Email</span>
            <a
              href={`mailto:${doctor.email}`}
              className="text-sm font-semibold text-foreground hover:text-primary transition-colors flex items-center gap-1.5 mt-1 truncate"
            >
              <Mail className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{doctor.email}</span>
            </a>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">Clinical Experience</span>
            <div className="text-sm font-bold text-foreground flex items-center gap-1.5 mt-1">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>{doctor.experience_years} Years Practice</span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">Consultation Fee</span>
            <div className="text-sm font-extrabold text-foreground flex items-center gap-1.5 mt-1">
              <span className="text-teal-700 dark:text-teal-400">₹{doctor.consultation_fee.toLocaleString('en-IN', { minimumFractionDigits: 0 })}</span>
              <span className="text-xs text-muted-foreground font-normal">/ Visit</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Clinical Credentials & Bio */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-700 dark:text-slate-200 pb-2 border-b border-border flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            Academic & Medical Credentials
          </h3>

          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">Qualifications / Degrees</span>
              <span className="text-sm font-bold text-foreground mt-0.5 block">{doctor.qualification || 'B.A.M.S.'}</span>
            </div>

            <div>
              <span className="text-xs text-muted-foreground font-medium block">Department Specialty</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 block">{doctor.department_name}</span>
            </div>

            <div>
              <span className="text-xs text-muted-foreground font-medium block">Clinical Expertise</span>
              <span className="text-sm font-medium text-foreground mt-0.5 block">{doctor.specialization}</span>
            </div>

            <div className="pt-2 border-t border-border grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-muted-foreground font-medium block">Experience</span>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-0.5 block">
                  {doctor.experience_years} Years
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground font-medium block">Consultation Fee</span>
                <span className="text-sm font-bold text-teal-700 dark:text-teal-400 mt-0.5 block">
                  ₹{doctor.consultation_fee.toLocaleString('en-IN', { minimumFractionDigits: 0 })}
                </span>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-700 dark:text-slate-200 pb-2 border-b border-border flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            Council & Institution Affiliation
          </h3>

          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">Board Registration Number</span>
              <span className="font-mono text-sm font-bold text-primary mt-0.5 block">{doctor.registration_no || 'Pending Verification'}</span>
            </div>

            <div>
              <span className="text-xs text-muted-foreground font-medium block">Institutional Role</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 block">{doctor.designation || 'Ayurvedic Consultant'}</span>
            </div>

            <div>
              <span className="text-xs text-muted-foreground font-medium block">Hospital Wing</span>
              <span className="text-sm font-medium text-foreground mt-0.5 block">Maitri Ayurvedic Medical College & Hospital, Anjora, Durg</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
