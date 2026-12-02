import React, { useMemo, useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Clock,
  Search,
  Star,
  Bookmark,
  SlidersHorizontal,
  ChevronDown,
  PhoneCall,
  GraduationCap,
  Calendar,
  X,
  RotateCcw,
  LayoutGrid,
  List,
  Home,
  ChevronRight,
  Users,
  Leaf,
  Droplets,
  HeartPulse,
  Baby,
  Stethoscope,
  Scissors,
  Sun,
  FlaskConical,
  Eye,
  Heart,
  Layers,
  ArrowRight,
  Activity,
  Filter,
} from 'lucide-react'
import { SEO } from '../../components/SEO'
import { fetchDoctors, fetchDepartments, type PublicDoctor } from '../../lib/public-site'
import { useOnlineBookingEnabled } from '../../lib/pageVisibility'
import { getDoctorPhoto, getDoctorInitials } from '../../lib/doctor-avatars'
import panchakarmaHeroImg from '../../assets/panchakarma.jpg'

// ─── Department Configurations & Canonical Data ──────────────────────────────
interface DepartmentMeta {
  shortName: string
  fullName: string
  slug: string
  icon: React.ComponentType<{ className?: string }>
  description: string
  patientsTreated: string
  defaultExperience: string
}

const DEPARTMENTS_CATALOG: Record<string, DepartmentMeta> = {
  All: {
    shortName: 'All Departments',
    fullName: 'All Specialty Departments',
    slug: 'all',
    icon: Layers,
    description:
      'Eight classical specialty departments, dedicated Panchakarma suites and an in-house research centre — all dedicated to your long-term holistic balance.',
    patientsTreated: '120K+',
    defaultExperience: '12+ Years',
  },
  'Agad Tantra': {
    shortName: 'Agad Tantra',
    fullName: 'Agad Tantra Evam Vidhi Vaidyaka',
    slug: 'agad-tantra',
    icon: FlaskConical,
    description:
      'Toxicology, environmental toxin detoxification, chronic toxicity management and classical Ayurvedic antidote therapies.',
    patientsTreated: '350+',
    defaultExperience: '7+ Years',
  },
  Casualty: {
    shortName: 'Casualty',
    fullName: 'Casualty & Emergency Services',
    slug: 'casualty',
    icon: HeartPulse,
    description:
      '24×7 emergency and casualty services for acute conditions with rapid Ayurvedic triage, critical stabilization and monitoring.',
    patientsTreated: '1,800+',
    defaultExperience: '10+ Years',
  },
  Kaumarbhritya: {
    shortName: 'Kaumarbhritya',
    fullName: 'Kaumarbhritya (Bal Roga)',
    slug: 'kaumarbhritya',
    icon: Baby,
    description:
      'Child-focused classical Ayurveda from newborn care and Suvarnaprashan to adolescent developmental wellness in a calm, playful space.',
    patientsTreated: '750+',
    defaultExperience: '11+ Years',
  },
  Kayachikitsa: {
    shortName: 'Kayachikitsa',
    fullName: 'Kayachikitsa (Internal Medicine)',
    slug: 'kayachikitsa',
    icon: Stethoscope,
    description:
      'Internal medicine and chronic systemic disorders guided by constitutional dosha-based diagnosis and integrative holistic treatment.',
    patientsTreated: '3,200+',
    defaultExperience: '14+ Years',
  },
  Panchakarma: {
    shortName: 'Panchakarma',
    fullName: 'Panchakarma (Detoxification & Rejuvenation)',
    slug: 'panchakarma',
    icon: Droplets,
    description:
      'Specialised Ayurvedic detoxification and rejuvenation therapies for holistic healing, constitutional cleansing and long-term wellness.',
    patientsTreated: '500+',
    defaultExperience: '9+ Years',
  },
  'Prasuti & Stri Roga': {
    shortName: 'Prasuti & Stri Roga',
    fullName: 'Prasuti Tantra Evam Stri Roga',
    slug: 'prasuti-tantra',
    icon: Heart,
    description:
      'Holistic women’s health, obstetrics and gynaecology spanning fertility, pregnancy, Garbha Sanskar and post-partum rejuvenation.',
    patientsTreated: '850+',
    defaultExperience: '12+ Years',
  },
  Rasashastra: {
    shortName: 'Rasashastra',
    fullName: 'Rasashastra & Bhaishajya Kalpana',
    slug: 'rasashastra',
    icon: Activity,
    description:
      'Classical Ayurvedic pharmacy, potent mineral-herb formulations, bhasma preparation and authentic standardized medicine dispensing.',
    patientsTreated: '900+',
    defaultExperience: '12+ Years',
  },
  'Shalakya Tantra': {
    shortName: 'Shalakya Tantra',
    fullName: 'Shalakya Tantra (ENT & Ophthalmology)',
    slug: 'shalakya-tantra',
    icon: Eye,
    description:
      'Specialised Ayurvedic therapies for the eyes (Netra Tarpana), ears, nose, throat, head and sensory organs in dedicated procedure suites.',
    patientsTreated: '600+',
    defaultExperience: '10+ Years',
  },
  'Shalya Tantra': {
    shortName: 'Shalya Tantra',
    fullName: 'Shalya Tantra (Ayurvedic Surgery)',
    slug: 'shalya-tantra',
    icon: Scissors,
    description:
      'Ayurvedic surgical and para-surgical procedures including Ksharasutra therapy for fistula, piles, non-healing wounds and pilonidal sinus.',
    patientsTreated: '650+',
    defaultExperience: '15+ Years',
  },
  Swasthavritta: {
    shortName: 'Swasthavritta',
    fullName: 'Swasthavritta & Yoga',
    slug: 'swasthavritta',
    icon: Sun,
    description:
      'Preventive medicine, seasonal lifestyle regimen (Ritucharya), therapeutic yoga and personalized diet planning for enduring vitality.',
    patientsTreated: '400+',
    defaultExperience: '8+ Years',
  },
}

// Ordered list matching the reference sidebar layout
const ORDERED_DEPT_KEYS: (keyof typeof DEPARTMENTS_CATALOG)[] = [
  'All',
  'Agad Tantra',
  'Casualty',
  'Kaumarbhritya',
  'Kayachikitsa',
  'Panchakarma',
  'Prasuti & Stri Roga',
  'Rasashastra',
  'Shalakya Tantra',
  'Shalya Tantra',
  'Swasthavritta',
]

// ─── Short Department Name Normalizer ────────────────────────────────────────
function getShortDeptName(name: string): string {
  if (!name) return 'All'
  const upper = name.toUpperCase().trim()
  const mapping: Record<string, string> = {
    'PRASUTI TANTRA EVAM STRI ROGA': 'Prasuti & Stri Roga',
    'PRASUTI TANTRA': 'Prasuti & Stri Roga',
    'AGAD TANTRA EVAM VIDHI VAIDYAKA': 'Agad Tantra',
    'KAUMARBHRITYA (BAL ROGA)': 'Kaumarbhritya',
    'RASASHASTRA & BHAISHAJYA KALPANA': 'Rasashastra',
    'GENERAL AYURVEDA CONSULTATION': 'General Consult',
    'SWASTHAVRITTA & YOGA': 'Swasthavritta',
    'CASUALTY': 'Casualty',
    'KAYACHIKITSA': 'Kayachikitsa',
    'PANCHAKARMA': 'Panchakarma',
    'SHALAKYA TANTRA': 'Shalakya Tantra',
    'SHALAKYA TANTRA EYE': 'Shalakya Tantra',
    'SHALAKYATANTRA ENT': 'Shalakya Tantra',
    'SHALYA TANTRA': 'Shalya Tantra',
    'Prasuti Tantra Evam Stri Roga': 'Prasuti & Stri Roga',
    'Prasuti Tantra': 'Prasuti & Stri Roga',
    'Agad Tantra Evam Vidhi Vaidyaka': 'Agad Tantra',
    'Kaumarbhritya (Bal Roga)': 'Kaumarbhritya',
    'Rasashastra & Bhaishajya Kalpana': 'Rasashastra',
    'General Ayurveda Consultation': 'General Consult',
    'Swasthavritta & Yoga': 'Swasthavritta',
    Casualty: 'Casualty',
    Kayachikitsa: 'Kayachikitsa',
    Panchakarma: 'Panchakarma',
    'Shalakya Tantra': 'Shalakya Tantra',
    'Shalya Tantra': 'Shalya Tantra',
  }
  return mapping[upper] || mapping[name] || name
}

function matchesDept(docDept: string, filterDept: string): boolean {
  if (!filterDept || filterDept === 'All') return true
  const d = (docDept || '').toLowerCase().trim()
  const f = (filterDept || '').toLowerCase().trim()
  if (d === f) return true

  const shortD = getShortDeptName(docDept).toLowerCase().trim()
  const shortF = getShortDeptName(filterDept).toLowerCase().trim()
  if (shortD === shortF || shortD === f || d === shortF) return true
  if (d.includes(shortF) || f.includes(shortD) || d.includes(f) || f.includes(d)) return true

  return false
}

// ─── Main Component ──────────────────────────────────────────────────────────
export default function Doctors() {
  const [searchParams, setSearchParams] = useSearchParams()
  const onlineBookingEnabled = useOnlineBookingEnabled()

  // State
  const [doctors, setDoctors] = useState<PublicDoctor[]>([])
  const [loading, setLoading] = useState(true)
  const [activeDept, setActiveDept] = useState<string>('All')
  const [q, setQ] = useState('')
  const [expFilter, setExpFilter] = useState<string>('all')
  const [qualFilter, setQualFilter] = useState<string>('all')
  const [availFilter, setAvailFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<string>('experience')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [savedDoctors, setSavedDoctors] = useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem('maitri_saved_doctors')
      return stored ? JSON.parse(stored) : {}
    } catch {
      return {}
    }
  })

  // Load Data
  useEffect(() => {
    let active = true
    Promise.all([fetchDoctors(), fetchDepartments()])
      .then(([docList]) => {
        if (!active) return
        setDoctors(docList)

        // Read URL param
        const urlDept = searchParams.get('dept')
        if (urlDept) {
          const found = ORDERED_DEPT_KEYS.find((k) => matchesDept(k, urlDept))
          if (found) {
            setActiveDept(found)
          } else {
            setActiveDept(getShortDeptName(urlDept))
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [searchParams])

  // Sync saved doctors to localStorage
  const toggleSaveDoctor = (slug: string) => {
    setSavedDoctors((prev) => {
      const next = { ...prev, [slug]: !prev[slug] }
      try {
        localStorage.setItem('maitri_saved_doctors', JSON.stringify(next))
      } catch {}
      return next
    })
  }

  // Handle department change & URL update
  const handleDeptSelect = (deptKey: string) => {
    setActiveDept(deptKey)
    const nextParams = new URLSearchParams(searchParams)
    if (deptKey === 'All') {
      nextParams.delete('dept')
    } else {
      nextParams.set('dept', deptKey)
    }
    setSearchParams(nextParams)
  }

  // Count available doctors per department category
  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = { All: doctors.length }
    ORDERED_DEPT_KEYS.forEach((key) => {
      if (key === 'All') return
      counts[key] = doctors.filter((d) => matchesDept(d.department, key)).length
    })
    return counts
  }, [doctors])

  // Filtered and Sorted Doctors List
  const filteredDoctors = useMemo(() => {
    const searchLower = q.toLowerCase().trim()

    let result = doctors.filter((d) => {
      // 1. Department Filter
      if (activeDept !== 'All' && !matchesDept(d.department, activeDept)) {
        return false
      }

      // 2. Search Query (Name, Title, Department, Specialization, Registration)
      if (searchLower) {
        const hay = [d.name, d.title, d.department, (d as any).specialization, (d as any).qualification]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(searchLower)) return false
      }

      // 3. Experience Filter
      const exp = d.experience || 0
      if (expFilter === '15' && exp < 15) return false
      if (expFilter === '10' && exp < 10) return false
      if (expFilter === '5' && exp < 5) return false
      if (expFilter === 'under5' && exp >= 5) return false

      // 4. Qualification Filter
      if (qualFilter !== 'all') {
        const qual = (d.title || '').toLowerCase()
        if (qualFilter === 'md' && !qual.includes('md') && !qual.includes('m.d.')) return false
        if (qualFilter === 'ms' && !qual.includes('ms') && !qual.includes('m.s.')) return false
        if (qualFilter === 'bams' && !qual.includes('bams')) return false
        if (qualFilter === 'specialist' && !qual.includes('specialist') && !qual.includes('consultant'))
          return false
      }

      // 5. Availability Filter
      if (availFilter !== 'all') {
        const avail = (d.availability || '').toLowerCase()
        if (availFilter === 'monsat' && !avail.includes('mon')) return false
        if (availFilter === 'morning' && !avail.includes('09') && !avail.includes('10')) return false
        if (availFilter === 'evening' && !avail.includes('16') && !avail.includes('17')) return false
      }

      return true
    })

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'experience') return (b.experience || 0) - (a.experience || 0)
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0)
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '')
      return 0
    })

    return result
  }, [doctors, activeDept, q, expFilter, qualFilter, availFilter, sortBy])

  // Reset all filters
  const handleResetFilters = () => {
    setQ('')
    setExpFilter('all')
    setQualFilter('all')
    setAvailFilter('all')
    setSortBy('experience')
  }

  const isFiltered =
    q.trim() !== '' ||
    expFilter !== 'all' ||
    qualFilter !== 'all' ||
    availFilter !== 'all'

  // Dynamic Metadata for Current Department in Hero
  const currentDeptMeta = DEPARTMENTS_CATALOG[activeDept] || {
    shortName: activeDept,
    fullName: activeDept,
    slug: 'dept',
    icon: Stethoscope,
    description: 'Expert Ayurvedic physicians dedicated to holistic constitutional healthcare.',
    patientsTreated: '500+',
    defaultExperience: '10+ Years',
  }

  // Calculate dynamic stats for current department
  const currentDeptDoctors = useMemo(() => {
    return doctors.filter((d) => matchesDept(d.department, activeDept))
  }, [doctors, activeDept])

  const currentSpecialistsCount =
    activeDept === 'All' ? doctors.length : currentDeptDoctors.length

  return (
    <>
      <SEO
        title={`${currentDeptMeta.shortName} Doctors | Maitri Ayurveda`}
        description={currentDeptMeta.description}
      />

      {/* ─── 1. HERO SECTION (Dark Forest-Green with Shirodhara Visual) ─── */}
      <section className="relative overflow-hidden bg-[#062018] text-white pt-28 pb-14 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20 border-b border-emerald-950/40">
        {/* Subtle Ambient Glow */}
        <div
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-20"
          style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-0 right-1/4 w-[500px] h-64 rounded-full blur-3xl pointer-events-none opacity-15"
          style={{ background: 'radial-gradient(circle, #0F766E 0%, transparent 70%)' }}
        />

        {/* Panchakarma Brass Pot & Herbs Visual Background (Desktop / Tablet Right Half) */}
        <div className="absolute top-0 right-0 bottom-0 w-full lg:w-[48%] pointer-events-none overflow-hidden select-none">
          <img
            src={panchakarmaHeroImg}
            alt="Ayurvedic Panchakarma & Shirodhara"
            className="w-full h-full object-cover object-center lg:object-right opacity-85 scale-100"
          />
          {/* Gradient blends for seamless transition into #062018 */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#062018] via-[#062018]/65 to-transparent lg:w-[45%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#062018] via-transparent to-[#062018]/60" />
          <div className="absolute inset-0 bg-[#062018]/20" />
        </div>

        {/* Hero Container */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl lg:max-w-xl">
            {/* Breadcrumb Navigation with ample top/bottom spacing */}
            <nav className="flex items-center gap-2 text-xs sm:text-sm font-medium text-emerald-300/80 mb-6 sm:mb-7">
              <Link
                to="/"
                className="hover:text-white transition-colors flex items-center gap-1.5"
                title="Return to Homepage"
              >
                <Home className="h-3.5 w-3.5 text-emerald-400" />
                <span>Home</span>
              </Link>
              <ChevronRight className="h-3 w-3 text-emerald-600/70" />
              <button
                onClick={() => handleDeptSelect('All')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Doctors
              </button>
              {activeDept !== 'All' && (
                <>
                  <ChevronRight className="h-3 w-3 text-emerald-600/70" />
                  <span className="text-white font-semibold">{currentDeptMeta.shortName}</span>
                </>
              )}
            </nav>

            {/* Department Badge */}
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 px-3 py-1 text-[11px] font-bold tracking-widest uppercase text-emerald-300 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              DEPARTMENT
            </div>

            {/* Department Title */}
            <h1 className="mt-3.5 text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white font-display leading-[1.15]">
              {currentDeptMeta.shortName}
            </h1>

            {/* Description */}
            <p className="mt-3.5 text-sm sm:text-base text-emerald-100/85 leading-relaxed font-normal">
              {currentDeptMeta.description}
            </p>

            {/* 2-Metric Statistics Row (Clean horizontal flex layout) */}
            <div className="mt-8 pt-6 border-t border-emerald-800/40 flex flex-wrap items-center gap-6 sm:gap-8 lg:gap-10">
              {/* Metric 1: Specialists */}
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full border border-emerald-500/40 bg-emerald-950/60 flex items-center justify-center text-emerald-300 shrink-0 shadow-sm">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-white leading-none font-display">
                    {currentSpecialistsCount}
                  </div>
                  <div className="text-xs text-emerald-200/80 font-medium whitespace-nowrap mt-1">
                    Specialists
                  </div>
                </div>
              </div>

              {/* Divider */}
              <div className="hidden sm:block h-10 w-px bg-emerald-700/40" />

              {/* Metric 2: Patients Treated */}
              <div className="flex items-center gap-3.5">
                <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full border border-emerald-500/40 bg-emerald-950/60 flex items-center justify-center text-emerald-300 shrink-0 shadow-sm">
                  <Leaf className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-white leading-none font-display whitespace-nowrap">
                    {currentDeptMeta.patientsTreated}
                  </div>
                  <div className="text-xs text-emerald-200/80 font-medium whitespace-nowrap mt-1">
                    Patients Treated
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. MAIN CONTENT AREA (Ivory / Clean Off-White Surface) ─── */}
      <main className="bg-[#F8FAF7] dark:bg-background min-h-screen py-8 sm:py-12 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Mobile / Tablet Horizontal Department Selector (Visible < 1024px) */}
          <div className="lg:hidden mb-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" /> Departments
              </span>
              <span className="text-xs text-muted-foreground font-medium">
                {deptCounts[activeDept] ?? 0} Available
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
              {ORDERED_DEPT_KEYS.map((key) => {
                const isActive = activeDept === key
                const count = deptCounts[key] ?? 0
                const meta = DEPARTMENTS_CATALOG[key]
                const IconComponent = meta?.icon || Stethoscope

                return (
                  <button
                    key={key}
                    onClick={() => handleDeptSelect(key)}
                    className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-[#0A382C] text-white border-[#0A382C] shadow-sm'
                        : 'bg-white dark:bg-card text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-border hover:bg-slate-50'
                    }`}
                  >
                    <IconComponent className={`h-3.5 w-3.5 ${isActive ? 'text-emerald-300' : 'text-slate-500'}`} />
                    <span>{meta ? meta.shortName : key}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Main 2-Column Grid: Sidebar + Right Content Area */}
          <div className="flex flex-col lg:flex-row gap-8 items-start">
            {/* ─── Left Sidebar (Desktop ≥1024px) ─── */}
            <aside className="hidden lg:block w-72 xl:w-80 shrink-0 sticky top-24">
              <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border shadow-sm p-3 overflow-hidden">
                {/* All Departments Button */}
                {(() => {
                  const isActive = activeDept === 'All'
                  const count = deptCounts['All'] ?? doctors.length
                  return (
                    <button
                      onClick={() => handleDeptSelect('All')}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#0A382C] text-white shadow-sm'
                          : 'text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <Layers className={`h-4 w-4 ${isActive ? 'text-emerald-300' : 'text-slate-600 dark:text-slate-400'}`} />
                        <span className="truncate">All Departments</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ml-2 ${
                          isActive
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })()}

                {/* Subtle Divider */}
                <div className="h-px bg-slate-100 dark:bg-border my-2 mx-1" />

                {/* List of 10 Clinical Departments */}
                <div className="space-y-1">
                  {ORDERED_DEPT_KEYS.filter((k) => k !== 'All').map((key) => {
                    const isActive = activeDept === key
                    const count = deptCounts[key] ?? 0
                    const meta = DEPARTMENTS_CATALOG[key]
                    const IconComponent = meta?.icon || Stethoscope

                    return (
                      <button
                        key={key}
                        onClick={() => handleDeptSelect(key)}
                        className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer group ${
                          isActive
                            ? 'bg-[#0A382C] text-white font-semibold shadow-sm'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <IconComponent
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isActive
                                ? 'text-emerald-300'
                                : 'text-slate-500 group-hover:text-slate-700 dark:text-slate-400'
                            }`}
                          />
                          <span className="truncate">{meta?.shortName || key}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ml-2 transition-colors ${
                            isActive
                              ? 'bg-emerald-600 text-white font-bold'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Sidebar Help Card */}
              <div className="mt-4 p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-100 dark:border-emerald-800/30 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2 font-bold text-[#0A382C] dark:text-emerald-300 mb-1">
                  <Leaf className="h-4 w-4 text-emerald-600" /> Need Help Choosing?
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Call our care coordinators at{' '}
                  <strong className="text-slate-900 dark:text-white">1800 123 456</strong> for a free 5-minute
                  triage consultation.
                </p>
              </div>
            </aside>

            {/* ─── Right Column: Doctor Toolbar, Filters & Cards ─── */}
            <div className="flex-1 w-full min-w-0">
              {/* ─── 3. Search and Advanced Filters Toolbar ─── */}
              <div className="bg-white dark:bg-card rounded-2xl border border-slate-200/80 dark:border-border p-4 sm:p-5 shadow-sm space-y-4 mb-6">
                {/* Row 1: Search Input + Sort Dropdown */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {/* Search Input */}
                  <div className="relative flex-1">
                    <Search className="text-slate-400 absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Search doctors by name, specialty or qualification..."
                      className="w-full rounded-full pl-11 pr-10 py-3 text-xs sm:text-sm outline-none border border-slate-200 dark:border-border focus:border-[#0A382C] focus:ring-1 focus:ring-[#0A382C] bg-white dark:bg-card text-foreground shadow-sm transition-all placeholder:text-slate-400"
                    />
                    {q && (
                      <button
                        onClick={() => setQ('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        title="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Sort By Dropdown */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <span className="text-xs text-muted-foreground font-medium whitespace-nowrap flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" /> Sort by:
                    </span>
                    <div className="relative">
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="appearance-none bg-white dark:bg-card border border-slate-200 dark:border-border rounded-full py-2.5 pl-3.5 pr-8 text-xs font-semibold text-foreground focus:outline-none focus:border-[#0A382C] shadow-sm cursor-pointer hover:border-slate-300"
                      >
                        <option value="experience">Experience</option>
                        <option value="rating">Rating</option>
                        <option value="name">Name (A–Z)</option>
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Row 2: Secondary Filter Pills (Exp, Qual, Avail, Reset) */}
                <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-100 dark:border-border/60">
                  <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                    <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5 mr-1 hidden sm:flex">
                      <Filter className="h-3.5 w-3.5 text-slate-400" /> Filters:
                    </span>

                    {/* Experience Dropdown Pill */}
                    <div className="relative flex-1 sm:flex-none min-w-[105px]">
                      <select
                        value={expFilter}
                        onChange={(e) => setExpFilter(e.target.value)}
                        className={`w-full sm:w-auto appearance-none rounded-full py-1.5 pl-3 pr-7 text-xs font-semibold border cursor-pointer focus:outline-none transition-all ${
                          expFilter !== 'all'
                            ? 'bg-[#0A382C] text-white border-[#0A382C]'
                            : 'bg-white dark:bg-card border-slate-200/90 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <option value="all">Exp: All</option>
                        <option value="15">15+ Years</option>
                        <option value="10">10+ Years</option>
                        <option value="5">5+ Years</option>
                        <option value="under5">Under 5</option>
                      </select>
                      <ChevronDown
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none ${
                          expFilter !== 'all' ? 'text-white' : 'text-slate-500'
                        }`}
                      />
                    </div>

                    {/* Qualification Dropdown Pill */}
                    <div className="relative flex-1 sm:flex-none min-w-[110px]">
                      <select
                        value={qualFilter}
                        onChange={(e) => setQualFilter(e.target.value)}
                        className={`w-full sm:w-auto appearance-none rounded-full py-1.5 pl-3 pr-7 text-xs font-semibold border cursor-pointer focus:outline-none transition-all ${
                          qualFilter !== 'all'
                            ? 'bg-[#0A382C] text-white border-[#0A382C]'
                            : 'bg-white dark:bg-card border-slate-200/90 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <option value="all">Degree: All</option>
                        <option value="md">MD (Ayu)</option>
                        <option value="ms">MS (Ayu)</option>
                        <option value="bams">BAMS</option>
                        <option value="specialist">Consultant</option>
                      </select>
                      <ChevronDown
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none ${
                          qualFilter !== 'all' ? 'text-white' : 'text-slate-500'
                        }`}
                      />
                    </div>

                    {/* Availability Dropdown Pill */}
                    <div className="relative flex-1 sm:flex-none min-w-[110px]">
                      <select
                        value={availFilter}
                        onChange={(e) => setAvailFilter(e.target.value)}
                        className={`w-full sm:w-auto appearance-none rounded-full py-1.5 pl-3 pr-7 text-xs font-semibold border cursor-pointer focus:outline-none transition-all ${
                          availFilter !== 'all'
                            ? 'bg-[#0A382C] text-white border-[#0A382C]'
                            : 'bg-white dark:bg-card border-slate-200/90 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <option value="all">Timing: All</option>
                        <option value="monsat">Mon – Sat</option>
                        <option value="morning">Morning</option>
                        <option value="evening">Evening</option>
                      </select>
                      <ChevronDown
                        className={`absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none ${
                          availFilter !== 'all' ? 'text-white' : 'text-slate-500'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Reset Filters Link */}
                  {isFiltered && (
                    <button
                      onClick={handleResetFilters}
                      className="text-xs font-semibold text-[#0A382C] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* ─── Row 3: Result Count & Grid/List View Switcher ─── */}
              <div className="flex items-center justify-between mb-5">
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Showing <strong className="text-slate-900 dark:text-white font-bold">{filteredDoctors.length}</strong>{' '}
                  Doctor{filteredDoctors.length === 1 ? '' : 's'}{' '}
                  {activeDept !== 'All' && (
                    <span>
                      in <span className="font-bold text-[#0A382C] dark:text-emerald-400">{currentDeptMeta.shortName}</span>
                    </span>
                  )}
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center gap-1 bg-white dark:bg-card border border-slate-200/80 dark:border-border rounded-xl p-1 shadow-2xs">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-2 min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#0A382C] text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Grid View"
                    aria-label="Grid View"
                    aria-pressed={viewMode === 'grid'}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-2 min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[#0A382C] text-white shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="List View"
                    aria-label="List View"
                    aria-pressed={viewMode === 'list'}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* ─── 4. DOCTOR CARDS (Grid or List Layout) ─── */}
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="bg-white dark:bg-card border border-slate-100 dark:border-border rounded-[24px] p-6 shadow-sm flex flex-col gap-4 animate-pulse"
                    >
                      <div className="flex gap-4">
                        <div className="h-20 w-20 rounded-[18px] bg-slate-200 dark:bg-slate-800 shrink-0" />
                        <div className="space-y-2.5 flex-1">
                          <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded-md" />
                          <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded-md" />
                          <div className="h-3 w-2/3 bg-slate-200 dark:bg-slate-800 rounded-md" />
                        </div>
                      </div>
                      <div className="h-14 w-full bg-slate-100 dark:bg-slate-800 rounded-xl" />
                      <div className="h-10 w-full bg-slate-200 dark:bg-slate-800 rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : filteredDoctors.length > 0 ? (
                <div
                  className={
                    viewMode === 'grid'
                      ? 'grid grid-cols-1 md:grid-cols-2 gap-5'
                      : 'flex flex-col gap-4'
                  }
                >
                  {filteredDoctors.map((doc, idx) => {
                    const isSaved = !!savedDoctors[doc.slug]
                    const photoUrl = getDoctorPhoto(doc)
                    const initials = getDoctorInitials(doc.name)

                    return (
                      <article
                        key={`${doc.slug}-${doc.id || idx}`}
                        className={`bg-white dark:bg-card border border-slate-100/90 dark:border-border/80 rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_32px_rgba(10,56,44,0.1)] transition-all duration-300 relative flex flex-col justify-between group overflow-hidden ${
                          viewMode === 'grid' ? 'p-5 sm:p-6' : 'p-5 sm:p-6 md:flex-row md:items-center md:gap-6'
                        }`}
                      >
                        {/* Bookmark Ribbon Button in Top-Right */}
                        <button
                          onClick={() => toggleSaveDoctor(doc.slug)}
                          className="absolute top-3 right-3 p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#0A382C] dark:hover:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer z-10"
                          title={isSaved ? 'Saved to Bookmarks' : 'Bookmark Doctor'}
                          aria-label={`Bookmark ${doc.name}`}
                          aria-pressed={isSaved}
                        >
                          <Bookmark
                            className={`h-4.5 w-4.5 transition-transform active:scale-125 ${
                              isSaved
                                ? 'fill-[#0A382C] text-[#0A382C] dark:fill-emerald-400 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          />
                        </button>

                        {/* Top Card Identity Info */}
                        <div className="flex-1">
                          <div className="flex items-start gap-4 pr-8">
                            {/* Doctor Photo / Avatar with Green Available Indicator */}
                            <div className="relative shrink-0">
                              <DoctorPhotoAvatar
                                src={photoUrl}
                                name={doc.name}
                                initials={initials}
                              />
                              <span
                                className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-card"
                                title="Available for Consultation"
                              />
                            </div>

                            {/* Doctor Name, Specialty Badge & Qualification */}
                            <div className="flex-1 min-w-0">
                              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#0A382C] dark:group-hover:text-emerald-400 transition-colors">
                                {doc.name}
                              </h2>

                              {/* Specialty Pill Badge */}
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center text-[11px] sm:text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-200/60 dark:border-emerald-800/40">
                                  {getShortDeptName(doc.department)} Specialist
                                </span>
                              </div>

                              {/* Qualification */}
                              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate font-medium flex items-center gap-1.5">
                                <GraduationCap className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                <span className="truncate">{doc.title}</span>
                              </p>
                            </div>
                          </div>

                          {/* 2-Metric Stats Row (Rating, Experience) */}
                          <div className="grid grid-cols-2 gap-2 my-4 rounded-xl bg-[#F8FAF9] dark:bg-muted/40 p-2.5 text-center border border-slate-100/90 dark:border-border/50">
                            {/* Rating */}
                            <div>
                              <div className="text-xs sm:text-sm font-extrabold text-amber-600 dark:text-amber-400 flex items-center justify-center gap-1 leading-tight">
                                <Star className="h-3.5 w-3.5 fill-current text-amber-500" />
                                <span>{doc.rating ? doc.rating.toFixed(1) : '4.8'}</span>
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5">
                                Rating
                              </div>
                            </div>

                            {/* Experience */}
                            <div className="border-l border-slate-200/70 dark:border-border/60">
                              <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                                {doc.experience || 8}+ Yrs
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mt-0.5">
                                Experience
                              </div>
                            </div>
                          </div>

                          {/* Availability Timings */}
                          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 mb-4 px-0.5">
                            <Clock className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span className="truncate font-normal">
                              {doc.availability || 'Mon – Sat, 09:00 – 16:00'}
                            </span>
                          </div>
                        </div>

                        {/* Bottom Action Buttons (View Profile -> & Contact/Book) */}
                        <div
                          className={`pt-3 border-t border-slate-100 dark:border-border/60 grid grid-cols-2 gap-2.5 ${
                            viewMode === 'list' ? 'md:pt-0 md:border-t-0 md:w-56 md:flex md:flex-col' : ''
                          }`}
                        >
                          <Link
                            to={`/doctors/${doc.slug}`}
                            className="bg-[#0A382C] hover:bg-[#06241C] text-white py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-[0.98]"
                          >
                            <span>View Profile</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>

                          {onlineBookingEnabled ? (
                            <Link
                              to={`/appointment?dept=${encodeURIComponent(
                                doc.department
                              )}&doc=${encodeURIComponent(doc.id || doc.slug)}`}
                              className="border border-[#0A382C]/30 text-[#0A382C] dark:text-emerald-300 dark:border-emerald-600/40 hover:bg-[#0A382C]/5 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                            >
                              <Calendar className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                              <span>Book</span>
                            </Link>
                          ) : (
                            <Link
                              to="/contact"
                              className="border border-[#0A382C]/30 text-[#0A382C] dark:text-emerald-300 dark:border-emerald-600/40 hover:bg-[#0A382C]/5 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                            >
                              <PhoneCall className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                              <span>Contact</span>
                            </Link>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                /* Empty Search/Filter State */
                <div className="text-center py-16 bg-white dark:bg-card border border-slate-200/80 dark:border-border rounded-[24px] p-8 shadow-sm">
                  <div className="h-14 w-14 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#0A382C] dark:text-emerald-400 mx-auto flex items-center justify-center mb-3">
                    <Search className="h-7 w-7" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    No doctors found
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                    No specialist matches your active filter criteria{' '}
                    {activeDept !== 'All' && <strong>in {currentDeptMeta.shortName}</strong>}
                    {q && <span> for "{q}"</span>}. Try resetting your filters to explore our full team.
                  </p>
                  <button
                    onClick={handleResetFilters}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0A382C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#06241C] transition-colors cursor-pointer shadow-sm"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Filters & View All
                  </button>
                </div>
              )}

              {/* ─── Bottom CTA Banner ─── */}
              <div className="mt-12 bg-white dark:bg-card border border-emerald-900/10 dark:border-border rounded-[24px] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
                <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
                  <div className="h-12 w-12 rounded-2xl bg-[#0A382C] text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Leaf className="h-6 w-6 text-emerald-300" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      Need help choosing a specialist?
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-0.5">
                      Our care desk responds within 15 minutes to assist with department selection and booking.
                    </p>
                  </div>
                </div>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#0A382C]/30 bg-white dark:bg-card px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#0A382C] dark:text-emerald-300 shadow-sm hover:bg-[#0A382C] hover:text-white transition-all whitespace-nowrap shrink-0"
                >
                  <PhoneCall className="h-4 w-4" /> Talk to Our Care Team
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  )
}

// ─── Subcomponent: Doctor Photo with Online Indicator & Initials Fallback ────
function DoctorPhotoAvatar({
  src,
  name,
  initials,
}: {
  src?: string
  name: string
  initials: string
}) {
  const [imgError, setImgError] = useState(false)

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className="h-18 w-18 sm:h-20 sm:w-20 rounded-[18px] object-cover border border-slate-100 dark:border-border shadow-sm"
      />
    )
  }

  return (
    <div className="h-18 w-18 sm:h-20 sm:w-20 rounded-[18px] bg-gradient-to-br from-[#0A382C] to-[#041610] text-white flex items-center justify-center font-display text-lg font-bold shadow-sm border border-emerald-700/30">
      {initials}
    </div>
  )
}
