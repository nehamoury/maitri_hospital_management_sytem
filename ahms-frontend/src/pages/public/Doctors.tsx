import { useMemo, useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Clock, Search, Star, Bookmark, SlidersHorizontal, ChevronDown, PhoneCall, GraduationCap, Calendar, X, RotateCcw } from 'lucide-react'
import { LinkButton } from '../../design-system/Buttons'
import { PageHero, Section } from '../../design-system/Layout'
import { Reveal } from '../../components/site/Reveal'
import { SEO } from '../../components/SEO'
import { fetchDoctors, fetchDepartments } from '../../lib/public-site'
import { useOnlineBookingEnabled } from '../../lib/pageVisibility'
import herbsImg from '../../assets/herbs.jpg'

function getShortDeptName(name: string): string {
  const mapping: Record<string, string> = {
    'Prasuti Tantra Evam Stri Roga': 'Prasuti & Stri Roga',
    'Agad Tantra Evam Vidhi Vaidyaka': 'Agad Tantra',
    'Kaumarbhritya (Bal Roga)': 'Kaumarbhritya',
    'Rasashastra & Bhaishajya Kalpana': 'Rasashastra',
    'General Ayurveda Consultation': 'General Consult',
    'Swasthavritta & Yoga': 'Swasthavritta',
  }
  return mapping[name] || name
}

function matchesDept(docDept: string, filterDept: string): boolean {
  if (!filterDept || filterDept === 'All') return true
  const d = (docDept || '').toLowerCase().trim()
  const f = (filterDept || '').toLowerCase().trim()
  if (d === f) return true

  const shortD = getShortDeptName(docDept).toLowerCase().trim()
  const shortF = getShortDeptName(filterDept).toLowerCase().trim()
  if (shortD === shortF || shortD === f || d === shortF) return true

  // Substring matching for variations (e.g., "Prasuti" in "Prasuti Tantra Evam Stri Roga")
  if (d.includes(shortF) || f.includes(shortD) || d.includes(f) || f.includes(d)) return true

  return false
}

export default function Doctors() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('All')
  const [deptNames, setDeptNames] = useState<string[]>(['All'])
  const [doctors, setDoctors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState('experience')
  const onlineBookingEnabled = useOnlineBookingEnabled()
  const [savedDoctors, setSavedDoctors] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let active = true
    Promise.all([fetchDoctors(), fetchDepartments()])
      .then(([docList, deptList]) => {
        if (!active) return
        setDoctors(docList)

        // Collect all distinct departments from both API departments and actual doctor records
        const deptSet = new Set<string>()
        deptList.forEach((d) => { if (d.name) deptSet.add(d.name) })
        docList.forEach((d) => { if (d.department) deptSet.add(d.department) })

        const names = ['All', ...Array.from(deptSet).sort()]
        setDeptNames(names)

        const urlDept = searchParams.get('dept')
        if (urlDept) {
          const matched = names.find((n) => matchesDept(n, urlDept))
          if (matched) {
            setDept(matched)
          }
        }
      })
      .catch(() => { })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [searchParams])

  const handleDeptChange = (newDept: string) => {
    setDept(newDept)
    const nextParams = new URLSearchParams(searchParams)
    if (newDept === 'All') {
      nextParams.delete('dept')
    } else {
      nextParams.set('dept', newDept)
    }
    setSearchParams(nextParams)
  }

  const toggleSaveDoctor = (slug: string) => {
    setSavedDoctors((prev) => ({
      ...prev,
      [slug]: !prev[slug],
    }))
  }

  // Count available doctors per department category
  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = { All: doctors.length }
    deptNames.forEach((name) => {
      if (name === 'All') return
      counts[name] = doctors.filter((d) => matchesDept(d.department, name)).length
    })
    return counts
  }, [doctors, deptNames])

  const list = useMemo(() => {
    const searchLower = q.toLowerCase().trim()
    let filtered = doctors.filter((d) => {
      const matchesDepartment = matchesDept(d.department, dept)
      const matchesSearch =
        !searchLower ||
        [d.name, d.title, d.department, d.specialization, d.qualification]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(searchLower)
      return matchesDepartment && matchesSearch
    })

    if (sortBy === 'experience') {
      filtered.sort((a, b) => (b.experience || 0) - (a.experience || 0))
    } else if (sortBy === 'rating') {
      filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0))
    }

    return filtered
  }, [q, dept, doctors, sortBy])

  const handleResetFilters = () => {
    setQ('')
    handleDeptChange('All')
  }

  return (
    <>
      <SEO
        title="Our Ayurvedic Doctors | Maitri Ayurveda"
        description="Browse Ayurvedic physicians by department, experience and availability. Book a consultation online."
      />

      {/* Hero Banner Section */}
      <PageHero
        tag="Our Experts"
        title="Our Ayurvedic Doctors"
        subtitle="Meet our experienced physicians dedicated to your holistic healing and wellness."
        bgImage={herbsImg}
      />

      <Section bg="ivory" className="!py-10">
        {/* Search, Filter Pills & Sort controls */}
        <div className="flex flex-col gap-5 mb-8 max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Bar */}
            <div className="relative flex-1 max-w-lg">
              <Search className="text-slate-400 absolute top-1/2 left-4 h-4.5 w-4.5 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search doctors by name, specialty, qualification..."
                className="w-full rounded-full pl-11 pr-10 py-3 text-sm outline-none border border-slate-200 dark:border-border focus:border-teal-700 focus:ring-1 focus:ring-teal-700 bg-card text-foreground shadow-sm transition-all hover:shadow"
              />
              {q && (
                <button
                  onClick={() => setQ('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <span className="text-xs text-muted-foreground font-medium whitespace-nowrap flex items-center gap-1">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Sort by:
              </span>
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="appearance-none bg-card border border-slate-200 dark:border-border rounded-full py-2 pl-3.5 pr-8 text-xs font-semibold text-foreground focus:outline-none focus:border-teal-700 shadow-sm cursor-pointer hover:shadow"
                >
                  <option value="experience">Experience</option>
                  <option value="rating">Rating</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Department Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none sm:flex-wrap sm:overflow-visible sm:pb-0">
            {deptNames.map((t) => {
              const isActive = matchesDept(t, dept)
              const count = deptCounts[t] ?? 0
              return (
                <button
                  key={t}
                  onClick={() => handleDeptChange(t)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold tracking-wide transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-teal-800 text-white border-teal-800 shadow-sm'
                      : 'border-slate-200 dark:border-border text-slate-700 dark:text-slate-200 hover:border-teal-700/50 bg-card hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{t === 'All' ? 'All Departments' : getShortDeptName(t)}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-muted-foreground'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Active filter summary bar if filtered */}
          {(dept !== 'All' || q.trim() !== '') && (
            <div className="flex items-center justify-between text-xs text-muted-foreground bg-muted/40 px-3.5 py-2 rounded-xl border border-border/50">
              <span className="flex items-center gap-1.5">
                Showing <strong className="text-foreground">{list.length}</strong> doctor{list.length === 1 ? '' : 's'}
                {dept !== 'All' && (
                  <span>
                    in <span className="font-semibold text-teal-800 dark:text-teal-400">{getShortDeptName(dept)}</span>
                  </span>
                )}
                {q.trim() && (
                  <span>
                    matching "<span className="font-semibold text-foreground">{q}</span>"
                  </span>
                )}
              </span>
              <button
                onClick={handleResetFilters}
                className="font-semibold text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>
          )}
        </div>

        {/* Doctors Grid */}
        <div className="grid gap-5 md:grid-cols-2 max-w-6xl mx-auto">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-card border border-border shadow-sm rounded-2xl p-5 flex gap-4">
                <div className="skeleton h-16 w-16 rounded-2xl shrink-0" />
                <div className="space-y-3 flex-1">
                  <div className="skeleton h-5 w-1/2 rounded-md" />
                  <div className="skeleton h-4 w-1/3 rounded-md" />
                  <div className="skeleton h-8 w-full rounded-md" />
                </div>
              </div>
            ))
          ) : list.length > 0 ? (
            list.map((d, i) => {
              const isSaved = !!savedDoctors[d.slug]
              const initials =
                d.name
                  .split(' ')
                  .slice(1)
                  .map((n: string) => n[0])
                  .join('')
                  .toUpperCase() || 'DR'

              return (
                <Reveal key={`${d.slug}-${d.id || i}`} delay={i * 30}>
                  <article className="bg-card border border-border/80 dark:border-border/60 shadow-sm hover:shadow-md hover:border-teal-600/40 transition-all duration-200 rounded-2xl p-5 relative flex flex-col justify-between h-full group">
                    {/* Top Identity Block */}
                    <div>
                      <div className="flex items-start gap-4">
                        {/* Avatar */}
                        <div className="relative shrink-0">
                          <DoctorAvatar src={d.image} name={d.name} initials={initials} />
                          <span
                            className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-card"
                            title="Active & Available"
                          />
                        </div>

                        {/* Name + Dept + Title */}
                        <div className="flex-1 min-w-0 pr-7">
                          <h2 className="text-base sm:text-lg font-bold text-foreground leading-snug truncate group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                            {d.name}
                          </h2>

                          {/* Department Pill */}
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-md border border-teal-200/60 dark:border-teal-800/40">
                              {getShortDeptName(d.department)} Specialist
                            </span>
                          </div>

                          {/* Qualification */}
                          <p className="mt-1.5 text-xs text-muted-foreground truncate font-medium flex items-center gap-1">
                            <GraduationCap className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                            <span className="truncate">{d.title}</span>
                          </p>
                        </div>

                        {/* Save / Bookmark Button */}
                        <button
                          onClick={() => toggleSaveDoctor(d.slug)}
                          className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-teal-700 transition-colors"
                          title={isSaved ? 'Saved' : 'Save Profile'}
                        >
                          <Bookmark
                            className={`h-4.5 w-4.5 ${
                              isSaved ? 'fill-teal-700 text-teal-700' : 'text-muted-foreground'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Structured 3-Stat Metrics Row */}
                      <div className="grid grid-cols-3 gap-2 my-3.5 rounded-xl bg-muted/40 p-2.5 text-center border border-border/50">
                        <div>
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Rating</p>
                          <p className="mt-0.5 text-xs sm:text-sm font-bold text-amber-600 flex items-center justify-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-current" /> {d.rating ? d.rating.toFixed(1) : '4.8'}
                          </p>
                        </div>
                        <div className="border-x border-border/60">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Experience</p>
                          <p className="mt-0.5 text-xs sm:text-sm font-bold text-foreground">
                            {d.experience || 0}+ Yrs
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Fee</p>
                          <p className="mt-0.5 text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-400">
                            ₹{d.fee || 500}
                          </p>
                        </div>
                      </div>

                      {/* Schedule / Availability */}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3 px-1">
                        <Clock className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                        <span className="truncate">{d.availability || 'Mon – Sat · 09:00 – 16:00'}</span>
                      </div>
                    </div>

                    {/* Card Actions Footer: 2 Balanced Buttons */}
                    <div className="pt-3 border-t border-border/60 grid grid-cols-2 gap-2.5">
                      <LinkButton
                        to={`/doctors/${d.slug}`}
                        variant="secondary"
                        size="sm"
                        className="w-full justify-center text-xs font-semibold rounded-xl border border-border bg-card hover:bg-muted py-2.5"
                      >
                        View Profile
                      </LinkButton>
                      {onlineBookingEnabled ? (
                        <LinkButton
                          to={`/appointment?dept=${encodeURIComponent(d.department)}&doc=${d.id || d.slug}`}
                          variant="primary"
                          size="sm"
                          className="w-full justify-center text-xs font-semibold rounded-xl py-2.5 bg-teal-800 hover:bg-teal-700 text-white shadow-sm"
                        >
                          <Calendar className="h-3.5 w-3.5 inline mr-1 shrink-0" /> Book
                        </LinkButton>
                      ) : (
                        <LinkButton
                          to="/contact"
                          variant="secondary"
                          size="sm"
                          className="w-full justify-center text-xs font-semibold rounded-xl border border-border bg-card hover:bg-muted py-2.5"
                        >
                          <PhoneCall className="h-3.5 w-3.5 inline mr-1 shrink-0" /> Contact
                        </LinkButton>
                      )}
                    </div>
                  </article>
                </Reveal>
              )
            })
          ) : (
            <div className="col-span-full text-center py-16 bg-card border border-border/60 rounded-3xl p-8">
              <div className="h-12 w-12 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 mx-auto flex items-center justify-center mb-3">
                <Search className="h-6 w-6" />
              </div>
              <h3 className="text-base font-bold text-foreground">No doctors found</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                No doctors match your current filter{' '}
                {dept !== 'All' && <strong>"{getShortDeptName(dept)}"</strong>}
                {q && <span> or search term "{q}"</span>}.
              </p>
              <button
                onClick={handleResetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-teal-800 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> View All Doctors
              </button>
            </div>
          )}
        </div>

        {/* Bottom CTA Team Banner */}
        <div className="max-w-6xl mx-auto mt-14">
          <div className="bg-card border border-teal-800/15 dark:border-border rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
              <div className="h-12 w-12 rounded-2xl bg-teal-800 text-white flex items-center justify-center shrink-0 shadow-sm">
                <LeafIcon className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-foreground">Need help choosing a specialist?</h3>
                <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
                  Our care desk responds within 15 minutes to assist with appointment booking.
                </p>
              </div>
            </div>
            <a
              href="/contact"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-teal-800/20 dark:border-border bg-card px-5 py-2.5 text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-300 shadow-sm hover:bg-teal-800 hover:text-white transition-all whitespace-nowrap shrink-0"
            >
              <PhoneCall className="h-4 w-4" /> Talk to Our Care Team
            </a>
          </div>
        </div>
      </Section>
    </>
  )
}

function LeafIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 3.58-1 9.8a7 7 0 0 1-7 8.2z" />
      <path d="M9 22v-4" />
    </svg>
  )
}

function DoctorAvatar({ src, name, initials }: { src?: string; name: string; initials: string }) {
  const [error, setError] = useState(false)

  if (src && !error) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setError(true)}
        className="h-16 w-16 sm:h-18 sm:w-18 rounded-2xl object-cover border border-border shadow-sm"
      />
    )
  }

  return (
    <div className="h-16 w-16 sm:h-18 sm:w-18 rounded-2xl bg-gradient-to-br from-teal-800 to-teal-950 text-white flex items-center justify-center font-display text-lg font-bold shadow-sm border border-teal-700/30">
      {initials}
    </div>
  )
}
