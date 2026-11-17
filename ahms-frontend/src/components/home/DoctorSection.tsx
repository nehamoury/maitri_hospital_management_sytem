import { useState, useEffect, useRef, useId } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Clock,
  Calendar,
  PhoneCall,
  ArrowRight,
  Stethoscope,
  Leaf,
  AlertCircle,
  RotateCcw,
  BriefcaseMedical,
  User,
  Award,
} from 'lucide-react'
import { Swiper, SwiperSlide } from 'swiper/react'
import { Navigation, Pagination, Autoplay, Keyboard, A11y } from 'swiper/modules'
import type { Swiper as SwiperType } from 'swiper'

import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/pagination'

import { fetchDoctors, type PublicDoctor } from '../../lib/public-site'
import { useOnlineBookingEnabled } from '../../lib/pageVisibility'
import { getDoctorPhoto, getDoctorInitials } from '../../lib/doctor-avatars'

interface DoctorSectionProps {
  doctors?: PublicDoctor[] | null
  autoplayIntervalMs?: number
}

export function DoctorSection({
  doctors: initialDoctors,
  autoplayIntervalMs = 3800,
}: DoctorSectionProps) {
  // When parent passes `null`, parent is still fetching — avoid firing a duplicate API request.
  const isParentControlled = initialDoctors !== undefined

  const [doctors, setDoctors] = useState<PublicDoctor[]>(
    Array.isArray(initialDoctors) ? initialDoctors : []
  )
  const [loading, setLoading] = useState<boolean>(
    isParentControlled ? initialDoctors === null : true
  )
  const [error, setError] = useState<string | null>(null)
  const [swiperInstance, setSwiperInstance] = useState<SwiperType | null>(null)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false)

  const sectionRef = useRef<HTMLElement | null>(null)
  const onlineBookingEnabled = useOnlineBookingEnabled()

  // Respect OS reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(mq.matches)
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Sync with parent-provided doctors or fetch standalone
  useEffect(() => {
    if (isParentControlled) {
      if (initialDoctors === null) {
        setLoading(true)
      } else {
        setDoctors(initialDoctors)
        setLoading(false)
        setError(null)
      }
      return
    }

    let active = true
    setLoading(true)
    setError(null)

    fetchDoctors()
      .then((data) => {
        if (!active) return
        setDoctors(data)
      })
      .catch((err) => {
        if (!active) return
        console.error('Failed to load doctors for showcase:', err)
        setError('Unable to load our physicians showcase at this moment.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isParentControlled, initialDoctors])

  // Pause autoplay when the section is outside the viewport
  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting)
      },
      { threshold: 0.05 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const featuredDoctors = doctors.slice(0, 5)
  const totalFeatured = featuredDoctors.length

  useEffect(() => {
    if (!swiperInstance || !swiperInstance.autoplay) return
    if (isVisible && !prefersReducedMotion && totalFeatured > 1) {
      swiperInstance.autoplay.start()
    } else {
      swiperInstance.autoplay.stop()
    }
  }, [swiperInstance, isVisible, prefersReducedMotion, totalFeatured])

  const handleRetry = () => {
    setLoading(true)
    setError(null)
    fetchDoctors()
      .then((data) => setDoctors(data))
      .catch(() => setError('Unable to load our physicians showcase. Please try again.'))
      .finally(() => setLoading(false))
  }

  const totalDoctors = doctors.length

  return (
    <section
      ref={sectionRef}
      aria-label="Ayurvedic Physicians Showcase"
      className="py-10 sm:py-12 md:py-14 bg-gradient-to-b from-[#F4F7F2] via-[#FAF9F3] to-[#F1F6EF] dark:from-background dark:via-background dark:to-background relative overflow-hidden border-b border-[#0A382C]/10 dark:border-border/40"
    >
      {/* Subtle Botanical Ambient Washes */}
      <div
        aria-hidden="true"
        className="absolute -top-32 right-0 w-[520px] h-[520px] rounded-full blur-3xl pointer-events-none opacity-35"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-32 -left-24 w-[480px] h-[480px] rounded-full blur-3xl pointer-events-none opacity-30"
        style={{ background: 'radial-gradient(circle, rgba(200,161,77,0.14) 0%, transparent 70%)' }}
      />

      {/* Decorative Corner Botanical Leaves */}
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="hidden md:block absolute top-0 right-0 w-36 h-36 lg:w-44 lg:h-44 text-[#0E5A3F] opacity-[0.08] dark:opacity-[0.06] pointer-events-none"
        fill="currentColor"
      >
        <path d="M180,0 C130,10 95,45 85,95 C135,85 170,50 180,0 Z" />
        <path d="M180,35 C140,55 120,90 118,135 C155,115 175,80 180,35 Z" opacity="0.65" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="hidden md:block absolute bottom-0 left-0 w-32 h-32 lg:w-40 lg:h-40 text-[#0E5A3F] opacity-[0.07] dark:opacity-[0.05] pointer-events-none rotate-180"
        fill="currentColor"
      >
        <path d="M180,0 C130,10 95,45 85,95 C135,85 170,50 180,0 Z" />
        <path d="M180,35 C140,55 120,90 118,135 C155,115 175,80 180,35 Z" opacity="0.65" />
      </svg>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 relative">
        {/* ─── SECTION HEADER ─── */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-5 md:mb-7">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E3EFE5] dark:bg-emerald-950/60 border border-[#0A4A32]/15 dark:border-emerald-800/40 px-3 py-1 text-[11px] font-semibold tracking-widest uppercase text-[#0A4A32] dark:text-emerald-300 mb-2.5 shadow-2xs">
              <Leaf className="h-3.5 w-3.5 text-[#13734F] dark:text-emerald-400" />
              <span>Clinical Excellence • Senior Physicians</span>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-[1.18]">
                Meet Our Ayurvedic{' '}
                <span className="text-[#0E6345] dark:text-emerald-400">Specialists</span>
              </h2>
              <Leaf
                aria-hidden="true"
                className="hidden sm:inline-block h-5 w-5 text-[#13734F]/70 dark:text-emerald-400/70 -rotate-12"
              />
            </div>

            <p className="mt-1.5 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Experienced Vaidyas and board-certified practitioners dedicated to classical Panchakarma, internal
              medicine, and holistic healing.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-end shrink-0">
            <Link
              to="/doctors"
              className="inline-flex items-center gap-2 rounded-full bg-white/90 dark:bg-card border border-[#0A4A32]/20 dark:border-border hover:border-[#0A4A32] hover:bg-[#0A4A32] hover:text-white dark:hover:bg-emerald-900/40 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0A4A32] dark:text-emerald-300 transition-all shadow-2xs group"
            >
              <span>View All Doctors</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>

        {/* ─── UI STATE 1: SKELETON LOADING ─── */}
        {loading && (
          <div className="rounded-[24px] lg:rounded-[28px] bg-[#FAF7EE] dark:bg-card border border-[#C8A14D]/25 dark:border-border shadow-[0_20px_50px_-15px_rgba(10,56,44,0.12)] overflow-hidden grid grid-cols-1 md:grid-cols-12 animate-pulse">
            <div className="order-1 md:order-2 md:col-span-6 h-[210px] sm:h-[240px] md:h-[300px] lg:h-[325px] bg-[#0A382C]/20 dark:bg-slate-800" />
            <div className="order-2 md:order-1 md:col-span-6 p-5 sm:p-7 lg:p-8 flex flex-col justify-center space-y-3.5">
              <div className="h-5 w-28 rounded-full bg-[#0A382C]/10 dark:bg-slate-800" />
              <div className="h-8 w-3/4 rounded-xl bg-[#0A382C]/15 dark:bg-slate-800" />
              <div className="h-4 w-1/2 rounded-lg bg-[#0A382C]/10 dark:bg-slate-800" />
              <div className="h-11 w-full rounded-lg bg-[#0A382C]/8 dark:bg-slate-800" />
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="h-10 rounded-lg bg-[#0A382C]/8 dark:bg-slate-800" />
                <div className="h-10 rounded-lg bg-[#0A382C]/8 dark:bg-slate-800" />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <div className="h-10 w-full sm:w-40 rounded-full bg-[#0A382C]/20 dark:bg-slate-800" />
                <div className="h-10 w-full sm:w-32 rounded-full bg-[#0A382C]/10 dark:bg-slate-800" />
              </div>
            </div>
          </div>
        )}

        {/* ─── UI STATE 2: ERROR STATE ─── */}
        {!loading && error && (
          <div className="bg-white dark:bg-card border border-rose-200 dark:border-rose-950/60 rounded-[24px] p-8 text-center max-w-xl mx-auto shadow-sm">
            <div className="h-12 w-12 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center mb-3">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Unable to Load Physicians</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0A4A32] text-white text-xs font-semibold hover:bg-[#073624] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        )}

        {/* ─── UI STATE 3: EMPTY STATE ─── */}
        {!loading && !error && totalDoctors === 0 && (
          <div className="bg-white dark:bg-card border border-[#C8A14D]/25 dark:border-border rounded-[24px] p-8 text-center max-w-xl mx-auto shadow-sm">
            <div className="h-12 w-12 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#0A4A32] dark:text-emerald-400 mx-auto flex items-center justify-center mb-3">
              <Stethoscope className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Physicians Available</h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Physician profiles are being updated. Please check back shortly or explore our specialty departments.
            </p>
            <Link
              to="/departments"
              className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0A4A32] text-white text-xs font-semibold hover:bg-[#073624] transition-colors"
            >
              Explore Departments
            </Link>
          </div>
        )}

        {/* ─── UI STATE 4: SPLIT-SCREEN AYURVEDIC SHOWCASE SLIDER (TOP 5 LOOPING) ─── */}
        {!loading && !error && totalFeatured > 0 && (
          <div className="relative">
            {/* Flanking Desktop Navigation Arrows (lg+) */}
            {totalFeatured > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => swiperInstance?.slidePrev()}
                  aria-label="Previous Physician"
                  className="hidden lg:flex items-center justify-center absolute -left-5 top-1/2 -translate-y-1/2 z-30 h-11 w-11 rounded-full bg-[#0A382C] hover:bg-[#06241C] text-white border border-[#C8A14D]/40 shadow-[0_8px_24px_rgba(6,32,24,0.28)] transition-all duration-200 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A382C]"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => swiperInstance?.slideNext()}
                  aria-label="Next Physician"
                  className="hidden lg:flex items-center justify-center absolute -right-5 top-1/2 -translate-y-1/2 z-30 h-11 w-11 rounded-full bg-[#0A382C] hover:bg-[#06241C] text-white border border-[#C8A14D]/40 shadow-[0_8px_24px_rgba(6,32,24,0.28)] transition-all duration-200 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A382C]"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div className="rounded-[24px] lg:rounded-[30px] overflow-hidden shadow-[0_24px_60px_-16px_rgba(10,56,44,0.16)] border border-[#C8A14D]/30 dark:border-border/80 bg-[#FAF7EE] dark:bg-card">
              <Swiper
                modules={[Navigation, Pagination, Autoplay, Keyboard, A11y]}
                onSwiper={setSwiperInstance}
                slidesPerView={1}
                spaceBetween={0}
                speed={prefersReducedMotion ? 0 : 700}
                loop={totalFeatured > 1}
                grabCursor={totalFeatured > 1}
                keyboard={{ enabled: true }}
                autoplay={
                  totalFeatured > 1 && !prefersReducedMotion
                    ? {
                        delay: autoplayIntervalMs,
                        disableOnInteraction: false,
                        pauseOnMouseEnter: true,
                      }
                    : false
                }
                pagination={{
                  clickable: true,
                  el: '.maitri-ayur-pagination',
                  bulletClass: 'maitri-ayur-bullet',
                  bulletActiveClass: 'maitri-ayur-bullet-active',
                }}
                className="maitri-ayur-doctor-swiper w-full"
              >
                {featuredDoctors.map((doc, idx) => (
                  <SwiperSlide key={`${doc.id || doc.slug || doc.name}-${idx}`} className="w-full h-auto">
                    <DoctorShowcaseSlide
                      doc={doc}
                      onlineBookingEnabled={onlineBookingEnabled}
                      reducedMotion={prefersReducedMotion}
                    />
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>

            {/* ─── BOTTOM CONTROL BAR: PAGINATION + MOBILE/TABLET ARROWS ─── */}
            {totalFeatured > 1 && (
              <div className="mt-5 sm:mt-6 flex items-center justify-between lg:justify-center gap-3.5 px-1">
                {/* Mobile & Tablet Arrow Controls (< lg) */}
                <div className="flex lg:hidden items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => swiperInstance?.slidePrev()}
                    aria-label="Previous Physician"
                    className="h-9 w-9 rounded-full border border-[#0A4A32]/20 dark:border-border bg-white dark:bg-card text-[#0A4A32] dark:text-slate-200 hover:bg-[#0A4A32] hover:text-white transition-colors flex items-center justify-center shadow-2xs cursor-pointer active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => swiperInstance?.slideNext()}
                    aria-label="Next Physician"
                    className="h-9 w-9 rounded-full border border-[#0A4A32]/20 dark:border-border bg-white dark:bg-card text-[#0A4A32] dark:text-slate-200 hover:bg-[#0A4A32] hover:text-white transition-colors flex items-center justify-center shadow-2xs cursor-pointer active:scale-95"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Clickable Pagination Dots */}
                <div
                  className="maitri-ayur-pagination flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
                  aria-label="Select physician slide"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scoped Swiper Transitions & Pagination Styling */}
      <style>{`
        .maitri-ayur-bullet {
          width: 8px;
          height: 8px;
          border-radius: 9999px;
          background-color: rgba(10, 56, 44, 0.22);
          display: inline-block;
          transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
          cursor: pointer;
          border: none;
        }
        .maitri-ayur-bullet:hover {
          background-color: rgba(10, 56, 44, 0.48);
        }
        .dark .maitri-ayur-bullet {
          background-color: #334155;
        }
        .maitri-ayur-bullet-active {
          width: 26px;
          background-color: #0A4A32 !important;
        }
        .dark .maitri-ayur-bullet-active {
          background-color: #10B981 !important;
        }

        .maitri-ayur-doctor-swiper .ayur-slide-portrait {
          transition: transform 0.85s cubic-bezier(0.22, 1, 0.36, 1);
          transform: scale(1.03);
        }
        .maitri-ayur-doctor-swiper .swiper-slide-active .ayur-slide-portrait {
          transform: scale(1);
        }
        .maitri-ayur-doctor-swiper .ayur-slide-info {
          transition: opacity 0.55s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          opacity: 0.78;
          transform: translateY(6px);
        }
        .maitri-ayur-doctor-swiper .swiper-slide-active .ayur-slide-info {
          opacity: 1;
          transform: translateY(0);
        }

        @media (prefers-reduced-motion: reduce) {
          .maitri-ayur-doctor-swiper .ayur-slide-portrait,
          .maitri-ayur-doctor-swiper .ayur-slide-info,
          .maitri-ayur-bullet {
            transition: none !important;
            transform: none !important;
            opacity: 1 !important;
          }
        }
      `}</style>
    </section>
  )
}

// ─── INDIVIDUAL SPLIT-LAYOUT DOCTOR SLIDE ────────────────────────────────────
function DoctorShowcaseSlide({
  doc,
  onlineBookingEnabled,
  reducedMotion,
}: {
  doc: PublicDoctor
  onlineBookingEnabled: boolean
  reducedMotion: boolean
}) {
  const [imgError, setImgError] = useState(false)
  const goldGradId = useId()
  const photoUrl = getDoctorPhoto(doc)
  const initials = getDoctorInitials(doc.name)

  // Gracefully resolve only available real fields (no fake defaults for missing fields)
  const department = doc.department?.trim()
  const qualification = doc.qualification?.trim() || ''
  const designation = doc.designation?.trim() || ''
  const titleFallback = !qualification && !designation ? doc.title?.trim() : ''
  const bio = doc.bio?.trim()
  const hasExperience = typeof doc.experience === 'number' && doc.experience > 0
  const availability = doc.availability?.trim()
  const profileUrl = `/doctors/${doc.slug || doc.id}`
  const metricsCount = [hasExperience, Boolean(availability)].filter(Boolean).length

  return (
    <article className="grid grid-cols-1 md:grid-cols-12 w-full bg-gradient-to-br from-[#FDFBF6] via-[#FAF6EC] to-[#F3ECDC] dark:from-card dark:via-card dark:to-card">
      {/* ─── RIGHT ON TABLET/DESKTOP, TOP ON MOBILE: DOCTOR PORTRAIT (~50%) ─── */}
      <div className="order-1 md:order-2 md:col-span-6 relative h-[210px] sm:h-[240px] md:h-auto md:min-h-[300px] lg:min-h-[320px] xl:min-h-[335px] bg-gradient-to-br from-[#0D4C35] via-[#083524] to-[#052016] overflow-hidden">
        {/* Soft Botanical Lotus / Leaf Watermark in Green Backdrop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 200"
          className="absolute right-4 top-6 w-44 h-44 sm:w-56 sm:h-56 text-[#C8A14D] opacity-[0.14] pointer-events-none"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M100 28 C122 60, 122 95, 100 135 C78 95, 78 60, 100 28 Z" />
          <path d="M100 135 C128 118, 152 88, 158 55 C126 62, 106 90, 100 135 Z" />
          <path d="M100 135 C72 118, 48 88, 42 55 C74 62, 94 90, 100 135 Z" />
          <path d="M100 135 C135 132, 165 115, 178 90 C145 92, 120 108, 100 135 Z" />
          <path d="M100 135 C65 132, 35 115, 22 90 C55 92, 80 108, 100 135 Z" />
        </svg>

        {/* Radial Golden-Emerald Highlight Glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 60% 42%, rgba(200,161,77,0.18) 0%, rgba(16,185,129,0.12) 42%, transparent 72%)',
          }}
        />

        {/* Doctor Image or Initials Fallback Avatar */}
        {photoUrl && !imgError ? (
          <img
            src={photoUrl}
            alt={doc.name}
            onError={() => setImgError(true)}
            loading="lazy"
            className={`${
              reducedMotion ? '' : 'ayur-slide-portrait'
            } absolute inset-0 w-full h-full object-cover object-[center_18%]`}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10">
            <div className="h-24 w-24 sm:h-32 sm:w-32 rounded-full bg-[#0A382C]/80 backdrop-blur-md border-2 border-[#C8A14D]/55 flex items-center justify-center shadow-2xl">
              <span className="font-display text-2xl sm:text-3xl font-bold text-[#FAF6EC] tracking-wider">
                {initials}
              </span>
            </div>
            {department && (
              <p className="mt-2.5 text-[11px] uppercase tracking-[0.2em] text-[#E6CE8D] font-semibold">
                {department}
              </p>
            )}
          </div>
        )}

        {/* Subtle Bottom Vignette */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#052016]/45 via-transparent to-transparent pointer-events-none"
        />

        {/* ─── ORGANIC CURVED GOLD-ACCENT DIVIDER (DESKTOP/TABLET LEFT EDGE) ─── */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 500"
          preserveAspectRatio="none"
          className="hidden md:block absolute inset-y-0 -left-px h-full w-20 lg:w-28 xl:w-32 z-20 pointer-events-none"
        >
          <defs>
            <linearGradient id={goldGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#D8B86A" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#B89038" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#E4CA86" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          {/* Ivory curve blending smoothly from left panel */}
          <path
            d="M0,0 L86,0 C22,160 14,340 58,500 L0,500 Z"
            className="fill-[#F6F0E1] dark:fill-card"
          />
          {/* Subtle gold accent border along the organic curve */}
          <path
            d="M86,0 C22,160 14,340 58,500"
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth="3.5"
          />
        </svg>

        {/* ─── ORGANIC CURVED GOLD-ACCENT DIVIDER (MOBILE BOTTOM EDGE) ─── */}
        <svg
          aria-hidden="true"
          viewBox="0 0 500 56"
          preserveAspectRatio="none"
          className="block md:hidden absolute -bottom-px inset-x-0 w-full h-9 sm:h-11 z-20 pointer-events-none"
        >
          <path
            d="M0,26 Q250,-6 500,32 L500,56 L0,56 Z"
            className="fill-[#FAF6EC] dark:fill-card"
          />
          <path
            d="M0,26 Q250,-6 500,32"
            fill="none"
            stroke="#C8A14D"
            strokeWidth="2.5"
          />
        </svg>
      </div>

      {/* ─── LEFT ON TABLET/DESKTOP, BOTTOM ON MOBILE: DOCTOR INFO (~50%) ─── */}
      <div
        className={`order-2 md:order-1 md:col-span-6 ${
          reducedMotion ? '' : 'ayur-slide-info'
        } relative z-10 px-5 pb-5 pt-2 sm:px-7 sm:pb-6 md:py-5 md:pl-7 md:pr-2 lg:py-6 lg:pl-10 lg:pr-4 xl:py-7 xl:pl-12 flex flex-col justify-center gap-3.5`}
      >
        <div>
          {/* Department / Speciality Badge */}
          {department && (
            <Link
              to={`/doctors?dept=${encodeURIComponent(department)}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EAE7D6] dark:bg-emerald-950/60 hover:bg-[#DFDAC2] dark:hover:bg-emerald-900/60 border border-[#C8A14D]/40 dark:border-emerald-800/50 px-3 py-0.5 text-[11px] sm:text-xs font-semibold text-[#0A4A32] dark:text-emerald-300 transition-colors"
              title={`Browse ${department} specialists`}
            >
              <Leaf className="h-3 w-3 text-[#13734F] dark:text-emerald-400" />
              <span>{department}</span>
            </Link>
          )}

          {/* Doctor Full Name */}
          <h3 className="mt-2 font-display text-xl sm:text-2xl lg:text-[1.75rem] xl:text-[2rem] font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
            <Link
              to={profileUrl}
              className="hover:text-[#0E6345] dark:hover:text-emerald-400 transition-colors"
            >
              {doc.name}
            </Link>
          </h3>

          {/* Qualification & Designation (hidden if unavailable) */}
          {(qualification || designation || titleFallback) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-200">
              {(qualification || titleFallback) && (
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-[#0E6345] dark:text-emerald-400 shrink-0" />
                  <span>{qualification || titleFallback}</span>
                </span>
              )}
              {designation && (
                <span className="inline-flex items-center gap-1.5 text-[#0A4A32]/85 dark:text-emerald-300/90">
                  <Award className="h-3.5 w-3.5 text-[#B68B33] dark:text-amber-400 shrink-0" />
                  <span>{designation}</span>
                </span>
              )}
            </div>
          )}

          {/* Short Doctor Description */}
          {bio && (
            <p className="mt-2.5 border-l-2 border-[#0E6345]/55 dark:border-emerald-500/60 pl-3 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
              {bio}
            </p>
          )}

          {/* Clinical Metrics Strip (single-row on sm+, each field hidden if unavailable) */}
          {metricsCount > 0 && (
            <div
              className={`mt-3.5 pt-3 border-t border-[#0A382C]/10 dark:border-border/60 grid gap-2.5 sm:gap-3 ${
                metricsCount === 2 ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {hasExperience && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-7 w-7 rounded-full bg-[#E6EFE7] dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                    <BriefcaseMedical className="h-3.5 w-3.5 text-[#0E6345] dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Experience
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {doc.experience}+ Years
                    </div>
                  </div>
                </div>
              )}

              {availability && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-7 w-7 rounded-full bg-[#E6EFE7] dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
                    <Clock className="h-3.5 w-3.5 text-[#0E6345] dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      OPD Timings
                    </div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {availability}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-0.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {onlineBookingEnabled ? (
            <Link
              to={`/appointment?dept=${encodeURIComponent(doc.department)}&doc=${encodeURIComponent(
                doc.id || doc.slug
              )}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#0A4A32] hover:bg-[#073423] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
            >
              <Calendar className="h-4 w-4" />
              <span>Book Appointment</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              to="/contact"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#0A4A32] hover:bg-[#073423] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
            >
              <PhoneCall className="h-4 w-4" />
              <span>Contact Clinic</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}

          <Link
            to={profileUrl}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-[#0A4A32]/30 dark:border-emerald-500/40 bg-white/80 dark:bg-transparent hover:bg-[#E6EFE7] dark:hover:bg-emerald-950/50 text-[#0A4A32] dark:text-emerald-300 px-5 py-2.5 text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
          >
            <User className="h-4 w-4" />
            <span>View Profile</span>
          </Link>
        </div>
      </div>
    </article>
  )
}
