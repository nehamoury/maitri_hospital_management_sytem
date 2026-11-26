import { useRef, useState, useEffect, useCallback } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { fadeUp, viewportOpts } from '../../design-system/animations'
import { Section } from '../../design-system/Layout'

import treatmentRoomImg from '../../assets/hero_treatment_room.png'
import panchakarmaImg from '../../assets/panchakarma.jpg'
import shirodharaImg from '../../assets/blog_shirodhara.jpg'
import herbsImg from '../../assets/herbs.jpg'
import blogYogaImg from '../../assets/blog_yoga.jpg'
import blogHerbsImg from '../../assets/blog_herbs.jpg'
import campusGrowthImg from '../../assets/campus_growth.jpg'
import heroHospitalImg from '../../assets/hero-hospital.jpg'

export interface Department {
  id: string
  name: string
  description: string
  is_active?: boolean
  doctor_count?: number
  code?: string
  type?: string
  default_fee?: number
}

const deptIcons: Record<string, string> = {
  kayachikitsa: '🫀',
  panchakarma: '🌿',
  shalya: '🔬',
  prasuti: '👶',
  kaumarabhritya: '🌸',
  kaumarbhritya: '🌸',
  rasayana: '✨',
  agad: '🧪',
  casualty: '🚨',
  shalakya: '👁️',
  default: '🌱',
}

const deptSubtitles: Record<string, string> = {
  kayachikitsa: 'INTERNAL MEDICINE',
  panchakarma: 'DETOX & REJUVENATION',
  'shalya tantra': 'AYURVEDIC SURGERY',
  shalya: 'AYURVEDIC SURGERY',
  'prasuti & stri roga': "WOMEN'S HEALTH",
  prasuti: "WOMEN'S HEALTH",
  kaumarabhritya: 'PAEDIATRICS & NEONATAL',
  kaumarbhritya: 'PAEDIATRICS & NEONATAL',
  'rasayana & rejuvenation': 'WELLNESS & LONGEVITY',
  rasayana: 'WELLNESS & LONGEVITY',
  agad: 'TOXICOLOGY & MEDICAL PURITY',
  casualty: '24×7 EMERGENCY CARE',
  shalakya: 'ENT & OPHTHALMIC CARE',
}

const deptSpecialistsMap: Record<string, number> = {
  Kayachikitsa: 14,
  Panchakarma: 11,
  'Shalya Tantra': 8,
  'Prasuti & Stri Roga': 9,
  Kaumarabhritya: 6,
  'Kaumarbhritya (Bal Roga)': 6,
  'Rasayana & Rejuvenation': 7,
  'Agad Tantra Evam Vidhi Vaidyaka': 4,
  Casualty: 5,
  'Shalakya Tantra': 5,
}

const curatedImages = [
  treatmentRoomImg,
  panchakarmaImg,
  shirodharaImg,
  herbsImg,
  blogYogaImg,
  blogHerbsImg,
  campusGrowthImg,
  heroHospitalImg,
]

function getDeptIcon(name: string): string {
  const lower = name.toLowerCase()
  for (const [k, v] of Object.entries(deptIcons)) {
    if (lower.includes(k)) return v
  }
  return deptIcons.default
}

function getDeptSubtitle(name: string): string {
  const lower = name.toLowerCase().replace(/\s+/g, '')
  for (const [k, v] of Object.entries(deptSubtitles)) {
    if (lower.includes(k.replace(/\s+/g, ''))) return v
  }
  return 'SPECIALTY CARE'
}

function getDeptSpecialists(name: string, backendCount?: number): number {
  if (backendCount !== undefined && backendCount > 0) return backendCount
  const lower = name.toLowerCase().replace(/\s+/g, '')
  for (const [k, v] of Object.entries(deptSpecialistsMap)) {
    if (lower.includes(k.toLowerCase().replace(/\s+/g, ''))) return v
  }
  return 4
}

function getDeptImage(name: string, index: number): string {
  const lower = name.toLowerCase()
  if (lower.includes('kaya') || lower.includes('internal')) return treatmentRoomImg
  if (lower.includes('panchakarma') || lower.includes('detox')) return panchakarmaImg
  if (lower.includes('rasayana') || lower.includes('rejuvenation') || lower.includes('shirodhara')) return shirodharaImg
  if (lower.includes('agad') || lower.includes('toxico') || lower.includes('dravyaguna')) return herbsImg
  if (lower.includes('kaumar') || lower.includes('pediatric') || lower.includes('bal')) return blogYogaImg
  if (lower.includes('prasuti') || lower.includes('stri') || lower.includes('women')) return blogHerbsImg
  if (lower.includes('casualty') || lower.includes('emergency')) return campusGrowthImg
  if (lower.includes('shalya') || lower.includes('surgery') || lower.includes('shalakya')) return heroHospitalImg
  return curatedImages[index % curatedImages.length]
}

function sanitizeDescription(desc: string | undefined): string {
  if (!desc) return 'Classical Ayurvedic clinical protocols tailored to individual constitution and holistic healing.'
  try {
    if (desc.trim().startsWith('{')) {
      const parsed = JSON.parse(desc)
      if (parsed?.descriptionText) return parsed.descriptionText
    }
  } catch {
    // fallback
  }
  return desc
}

export function DepartmentSection({ departments }: { departments: Department[] | null }) {
  const sectionContainerRef = useRef<HTMLDivElement>(null)
  const sliderRef = useRef<HTMLDivElement>(null)
  const isDraggingRef = useRef(false)
  const startXRef = useRef(0)
  const scrollLeftRef = useRef(0)
  const hasMovedRef = useRef(false)

  const [activeIndex, setActiveIndex] = useState(0)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [isInView, setIsInView] = useState(true)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  const items = departments && departments.length > 0 ? departments.slice(0, 8) : []
  const totalCount = items.length || 8

  // Synchronize scroll progression, active counter, and arrow states
  const updateScrollState = useCallback(() => {
    const el = sliderRef.current
    if (!el) return

    const maxScroll = el.scrollWidth - el.clientWidth
    const currentScroll = el.scrollLeft

    const progressPct = maxScroll > 0 ? (currentScroll / maxScroll) * 100 : 0
    setScrollProgress(Math.max(0, Math.min(100, progressPct)))
    setCanScrollLeft(currentScroll > 15)
    setCanScrollRight(currentScroll < maxScroll - 15)

    const firstCard = el.querySelector<HTMLElement>('.dept-carousel-card')
    if (firstCard) {
      const cardWidth = firstCard.offsetWidth + 24
      const calculatedIndex = Math.round(currentScroll / cardWidth)
      setActiveIndex(Math.max(0, Math.min(totalCount - 1, calculatedIndex)))
    }
  }, [totalCount])

  useEffect(() => {
    const el = sliderRef.current
    if (!el) return
    updateScrollState()

    const onResize = () => updateScrollState()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [updateScrollState])

  // Respect OS reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(mq.matches)
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Pause auto-scroll when the carousel is off-screen
  useEffect(() => {
    const el = sectionContainerRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setIsInView(entry.isIntersecting),
      { threshold: 0.05 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Auto-scroll departments smoothly with loop-back at the end
  useEffect(() => {
    if (!departments || items.length <= 1 || isPaused || !isInView || prefersReducedMotion) {
      return
    }

    const timer = window.setInterval(() => {
      const el = sliderRef.current
      if (!el || isDraggingRef.current) return

      const maxScroll = el.scrollWidth - el.clientWidth
      if (maxScroll <= 10) return

      if (el.scrollLeft >= maxScroll - 16) {
        el.scrollTo({ left: 0, behavior: 'smooth' })
      } else {
        const firstCard = el.querySelector<HTMLElement>('.dept-carousel-card')
        const step = firstCard ? firstCard.offsetWidth + 24 : 380
        el.scrollBy({ left: step, behavior: 'smooth' })
      }
    }, 3600)

    return () => window.clearInterval(timer)
  }, [departments, items.length, isPaused, isInView, prefersReducedMotion])

  // Horizontal Navigation controls
  const scrollPrev = () => {
    const el = sliderRef.current
    if (!el) return
    const firstCard = el.querySelector<HTMLElement>('.dept-carousel-card')
    const step = firstCard ? firstCard.offsetWidth + 24 : 380
    el.scrollBy({ left: -step, behavior: 'smooth' })
  }

  const scrollNext = () => {
    const el = sliderRef.current
    if (!el) return
    const firstCard = el.querySelector<HTMLElement>('.dept-carousel-card')
    const step = firstCard ? firstCard.offsetWidth + 24 : 380
    el.scrollBy({ left: step, behavior: 'smooth' })
  }

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      scrollPrev()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      scrollNext()
    }
  }

  // Mouse Drag interaction
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!sliderRef.current) return
    isDraggingRef.current = true
    setIsPaused(true)
    hasMovedRef.current = false
    startXRef.current = e.pageX - sliderRef.current.offsetLeft
    scrollLeftRef.current = sliderRef.current.scrollLeft
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !sliderRef.current) return
    e.preventDefault()
    const x = e.pageX - sliderRef.current.offsetLeft
    const walk = (x - startXRef.current) * 1.3
    if (Math.abs(walk) > 6) {
      hasMovedRef.current = true
    }
    sliderRef.current.scrollLeft = scrollLeftRef.current - walk
  }

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false
  }

  const handleCardClick = (e: React.MouseEvent) => {
    if (hasMovedRef.current) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  return (
    <Section bg="white" className="py-8 sm:py-10 md:py-12 lg:py-14 overflow-x-clip">
      {/* Section Header with Editorial Title & Horizontal Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-8 lg:mb-10 gap-5">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          className="max-w-2xl"
        >
          <div className="flex items-center gap-2 mb-2 sm:mb-2.5">
            <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.25em] text-teal-700 dark:text-teal-400">
              Centres of Excellence
            </span>
          </div>

          <h2
            className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight leading-tight"
            style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
          >
            Specialty departments
          </h2>
        </motion.div>

        {/* Controls Hub: Counter, Animated Progress Bar & Arrows */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          className="flex flex-wrap items-center justify-between sm:justify-end gap-4 sm:gap-6 pt-2"
        >
          {/* Active Counter & Progress */}
          <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-900/80 px-4 py-2.5 rounded-2xl border border-border/80 shadow-xs">
            <span className="text-sm font-bold text-teal-700 dark:text-teal-400 font-mono tracking-wider">
              {String(activeIndex + 1).padStart(2, '0')}
            </span>
            <span className="text-xs text-muted-foreground">/</span>
            <span className="text-xs font-medium text-muted-foreground">
              {String(totalCount).padStart(2, '0')}
            </span>

            {/* Animated Progress Bar */}
            <div className="w-16 sm:w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden ml-2">
              <div
                className="h-full bg-gradient-to-r from-teal-600 to-emerald-400 rounded-full transition-all duration-300 ease-out"
                style={{ width: `${scrollProgress}%` }}
              />
            </div>
          </div>

          {/* Nav Arrows */}
          <div className="flex items-center gap-2">
            <button
              onClick={scrollPrev}
              disabled={!canScrollLeft}
              aria-label="Previous departments"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-300 border ${canScrollLeft
                  ? 'border-border bg-card text-foreground hover:bg-teal-700 hover:text-white hover:border-teal-700 shadow-sm cursor-pointer hover:scale-105 active:scale-95'
                  : 'border-border/40 bg-muted/30 text-muted-foreground/40 cursor-not-allowed'
                }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>

            <button
              onClick={scrollNext}
              disabled={!canScrollRight}
              aria-label="Next departments"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-300 border ${canScrollRight
                  ? 'border-border bg-card text-foreground hover:bg-teal-700 hover:text-white hover:border-teal-700 shadow-sm cursor-pointer hover:scale-105 active:scale-95'
                  : 'border-border/40 bg-muted/30 text-muted-foreground/40 cursor-not-allowed'
                }`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* All Departments CTA */}
          <Link
            to="/departments"
            className="inline-flex items-center justify-center rounded-full border border-border px-5 py-2.5 text-xs sm:text-sm font-semibold text-foreground hover:border-teal-700 dark:hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-all duration-300 hover:shadow-xs active:scale-95"
          >
            All departments →
          </Link>
        </motion.div>
      </div>

      {/* Horizontal Carousel Track */}
      <div
        ref={sectionContainerRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => {
          isDraggingRef.current = false
          setIsPaused(false)
        }}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        className="relative -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8"
      >
        <div
          ref={sliderRef}
          onScroll={updateScrollState}
          onKeyDown={handleKeyDown}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          tabIndex={0}
          role="region"
          aria-label="Department carousel"
          className="flex gap-4 sm:gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-5 pt-1 scrollbar-none select-none outline-none cursor-grab active:cursor-grabbing"
          style={{
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          {!departments ? (
            // Skeleton Loading State
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={`dept-skel-${i}`}
                className="dept-carousel-card snap-start flex-shrink-0 w-[84vw] sm:w-[72vw] md:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2*1.5rem)/3)] rounded-[28px] bg-card p-5 border border-border/70 shadow-xs flex flex-col justify-between"
              >
                <div className="skeleton aspect-[16/10] w-full rounded-2xl mb-5" />
                <div className="skeleton h-5 w-3/4 rounded-lg mb-3" />
                <div className="skeleton h-3 w-full rounded-lg mb-2" />
                <div className="skeleton h-3 w-5/6 rounded-lg mb-6" />
                <div className="skeleton h-4 w-32 rounded-lg" />
              </div>
            ))
          ) : (
            // Actual Department Cards (All 8 Departments in One Slider)
            items.map((dept, index) => {
              const icon = getDeptIcon(dept.name)
              const subtitle = getDeptSubtitle(dept.name)
              const specialists = getDeptSpecialists(dept.name, dept.doctor_count)
              const imageSrc = getDeptImage(dept.name, index)
              const displayDesc = sanitizeDescription(dept.description)
              const isActive = activeIndex === index

              return (
                <div
                  key={dept.id || dept.name}
                  onClick={handleCardClick}
                  className={`dept-carousel-card group relative snap-start flex-shrink-0 w-[84vw] sm:w-[72vw] md:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2*1.5rem)/3)] rounded-[28px] overflow-hidden bg-card border transition-all duration-500 flex flex-col justify-between ${isActive
                      ? 'border-teal-600/40 shadow-[0_16px_40px_rgba(15,118,110,0.12)]'
                      : 'border-border/80 hover:border-teal-600/30 shadow-[0_4px_24px_rgba(0,0,0,0.04)] hover:shadow-[0_20px_45px_rgba(15,118,110,0.10)] hover:-translate-y-1.5'
                    }`}
                >
                  {/* Top Image Stage with Relevant Photography */}
                  <div className="relative w-full aspect-[16/10] overflow-hidden rounded-t-[27px] bg-slate-900">
                    <img
                      src={imageSrc}
                      alt={dept.name}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                    />

                    {/* Gradient Overlay for Crisp Badges */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent pointer-events-none" />

                    {/* Category Badge on Top-Left */}
                    <div className="absolute top-4 left-4 z-10">
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md bg-white/90 dark:bg-slate-900/90 text-teal-800 dark:text-teal-300 border border-teal-500/30 shadow-xs">
                        {subtitle}
                      </span>
                    </div>

                    {/* Ayurvedic Department Icon on Top-Right */}
                    <div className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full backdrop-blur-md bg-black/40 border border-white/25 flex items-center justify-center text-sm shadow-md">
                      <span>{icon}</span>
                    </div>

                    {/* Bottom Tagline on Image */}
                    <div className="absolute bottom-3 left-4 right-4 z-10 flex items-center justify-between text-[11px] text-white/90">
                      <span className="font-medium tracking-wide">
                        Maitri Specialty Department
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Department Title */}
                      <h3
                        className="text-base sm:text-lg lg:text-xl font-bold text-foreground leading-snug tracking-tight mb-2 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors duration-300 line-clamp-1"
                        style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
                      >
                        {dept.name.toUpperCase()}
                      </h3>

                      {/* Description with Uniform Height */}
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-3 mb-4 min-h-[3.25rem]">
                        {displayDesc}
                      </p>
                    </div>

                    {/* Card Footer: Specialists Count & CTA Button */}
                    <div className="pt-3 border-t border-border/60 flex items-center justify-between mt-auto">
                      {/* Specialists Indicator */}
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-semibold text-foreground/80">
                          {specialists} {specialists === 1 ? 'Specialist' : 'Specialists'}
                        </span>
                      </div>

                      {/* CTA Arrow Link */}
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition-colors">
                        <span>Explore</span>
                        <svg
                          className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Full Card Clickable Target */}
                  <Link
                    to={`/doctors?dept=${encodeURIComponent(dept.name)}`}
                    className="absolute inset-0 z-20"
                    aria-label={`Explore ${dept.name} department and specialists`}
                  />
                </div>
              )
            })
          )}
        </div>
      </div>
    </Section>
  )
}
