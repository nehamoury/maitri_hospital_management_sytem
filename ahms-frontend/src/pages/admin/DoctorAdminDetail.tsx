import { useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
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

  MapPin,
  Copy,
  Check,
  Edit,
  User,
  Briefcase,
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
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [avatarFailed, setAvatarFailed] = useState(false)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setAvatarFailed(false)
    api
      .get<{ data: Doctor }>(`/doctors/${id}`)
      .then((res) => setDoctor(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load doctor profile')))
      .finally(() => setLoading(false))
  }, [id])

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(field)
    setTimeout(() => setCopiedField(null), 2000)
  }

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

  const initials = doctor.full_name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase() || 'DR'

  const joinDate = new Date(doctor.created_at).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1.5">
            <Link to="/admin" className="hover:text-primary transition-colors">Admin</Link>
            <span className="text-muted-foreground/50">/</span>
            <Link to="/admin/doctors" className="hover:text-primary transition-colors">Doctors</Link>
            <span className="text-muted-foreground/50">/</span>
            <span className="text-foreground font-semibold">{doctor.full_name}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-primary/10">
              <Stethoscope className="h-5 w-5 text-primary" />
            </div>
            Practitioner Profile
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={() => navigate('/admin/doctors')} className="shadow-sm">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Directory
          </Button>

          <Link to={`/admin/appointments/new?doctor_id=${doctor.id}`}>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
              <Calendar className="h-4 w-4 mr-1.5" />
              Book Appointment
            </Button>
          </Link>
        </div>
      </div>

      {/* Hero Profile Card */}
      <Card className="overflow-hidden border border-border shadow-sm">
        {/* Top gradient bar */}
        <div className="h-1.5 bg-gradient-to-r from-primary via-teal-500 to-emerald-500" />

        <div className="p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row items-start gap-6">
            {/* Avatar */}
            {doctor.image_url && !avatarFailed ? (
              <img
                src={doctor.image_url}
                alt={doctor.full_name}
                className="h-28 w-28 rounded-2xl object-cover border-2 border-border shadow-lg shrink-0 ring-4 ring-primary/5"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <div className="h-28 w-28 rounded-2xl bg-gradient-to-br from-primary/80 to-primary text-white flex items-center justify-center font-bold text-3xl shadow-lg shrink-0 ring-4 ring-primary/10">
                {initials}
              </div>
            )}

            {/* Header Details */}
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                  {doctor.full_name}
                </h2>
                <Badge color={doctor.is_active ? 'green' : 'red'}>
                  {doctor.is_active ? 'ACTIVE' : 'INACTIVE'}
                </Badge>
                {doctor.designation && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                    {doctor.designation}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-primary/70" />
                  <span className="font-semibold text-foreground/80">{doctor.department_name}</span>
                </span>
                <span className="hidden sm:inline text-border">|</span>
                <span className="flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-primary/70" />
                  <span className="font-medium">{doctor.specialization}</span>
                </span>
              </div>

              {doctor.registration_no && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-xs font-semibold border border-emerald-200/60">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span className="font-mono tracking-wide">Council Reg: {doctor.registration_no}</span>
                </div>
              )}
            </div>

            {/* Edit Button - only visible to admins with doctor.update permission */}
            <Can permission="doctor.update">
              <Link to={`/admin/doctors/${doctor.id}/edit`}>
                <Button
                  variant="secondary"
                  className="shrink-0 shadow-sm hidden sm:flex"
                >
                  <Edit className="h-4 w-4 mr-1.5" />
                  Edit Profile
                </Button>
              </Link>
            </Can>
          </div>
        </div>
      </Card>

      {/* Contact Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Phone */}
        <Card className="p-4 group hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
                  <Phone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Phone</span>
              </div>
              <a
                href={`tel:${doctor.mobile}`}
                className="text-sm font-bold text-foreground hover:text-emerald-600 transition-colors block"
              >
                {doctor.mobile}
              </a>
            </div>
            <button
              onClick={() => handleCopy(doctor.mobile, 'phone')}
              className="p-1.5 rounded-md hover:bg-muted transition-colors opacity-0 group-hover:opacity-100"
              title="Copy phone"
            >
              {copiedField === 'phone' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
          </div>
        </Card>

        {/* Email */}
        <Card className="p-4 group hover:border-blue-300 dark:hover:border-blue-700 transition-colors">
          <div className="flex items-start justify-between">
            <div className="space-y-2 min-w-0 flex-1 mr-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40">
                  <Mail className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Email</span>
              </div>
              <a
                href={`mailto:${doctor.email}`}
                className="text-sm font-bold text-foreground hover:text-blue-600 transition-colors block break-all leading-relaxed"
                title={doctor.email}
              >
                {doctor.email}
              </a>
            </div>
            <button
              onClick={() => handleCopy(doctor.email, 'email')}
              className="p-1.5 rounded-md hover:bg-muted transition-colors opacity-0 group-hover:opacity-100 shrink-0"
              title="Copy email"
            >
              {copiedField === 'email' ? (
                <Check className="h-3.5 w-3.5 text-blue-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
          </div>
        </Card>

        {/* Experience */}
        <Card className="p-4 hover:border-amber-300 dark:hover:border-amber-700 transition-colors">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Experience</span>
            </div>
            <div className="text-sm font-bold text-foreground">
              {doctor.experience_years} Years Practice
            </div>
          </div>
        </Card>
      </div>

      {/* Detail Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Academic & Medical Credentials */}
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-border bg-muted/30">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 uppercase tracking-wide">
              <GraduationCap className="h-4.5 w-4.5 text-primary" />
              Academic & Medical Credentials
            </h3>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <GraduationCap className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Qualifications / Degrees</span>
                  <span className="text-sm font-bold text-foreground mt-0.5 block">{doctor.qualification || 'B.A.M.S.'}</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <Building2 className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Department Specialty</span>
                  <span className="text-sm font-semibold text-foreground mt-0.5 block">{doctor.department_name}</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <Stethoscope className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Clinical Expertise</span>
                  <span className="text-sm font-medium text-foreground mt-0.5 block">{doctor.specialization}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border">
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/40 dark:border-amber-800/30">
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold uppercase tracking-wider block">Experience</span>
                <span className="text-lg font-bold text-amber-700 dark:text-amber-300 mt-1 block">
                  {doctor.experience_years} <span className="text-sm font-medium">Years</span>
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* Council & Institution Affiliation */}
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-border bg-muted/30">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2 uppercase tracking-wide">
              <Award className="h-4.5 w-4.5 text-primary" />
              Council & Institution Affiliation
            </h3>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <ShieldCheck className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Board Registration Number</span>
                  <span className="font-mono text-sm font-bold text-primary mt-0.5 block">{doctor.registration_no || 'Pending Verification'}</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <User className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Institutional Role</span>
                  <span className="text-sm font-semibold text-foreground mt-0.5 block">{doctor.designation || 'Ayurvedic Consultant'}</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/5 mt-0.5 shrink-0">
                  <MapPin className="h-4 w-4 text-primary/70" />
                </div>
                <div>
                  <span className="text-xs text-muted-foreground font-medium block">Hospital Wing</span>
                  <span className="text-sm font-medium text-foreground mt-0.5 block">Maitri Ayurvedic Medical College & Hospital, Anjora, Durg</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border">
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/40 dark:border-slate-700/30">
                <span className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider block">Member Since</span>
                <span className="text-sm font-bold text-foreground mt-1 block flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  {joinDate}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
