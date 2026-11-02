import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Users, ArrowRight } from 'lucide-react'
import { DoctorCard, DoctorSkeleton } from '../../design-system/Cards'
import { fadeUp, viewportOpts } from '../../design-system/animations'

interface Doctor {
  id: string
  full_name: string
  department_name?: string
  specialization?: string
  qualification?: string
  experience_years?: number
  consultation_fee?: number
  bio?: string
  availability?: string
  rating?: number
  image?: string
  slug?: string
}

// 5 Senior Physicians matching the reference mockup
const seniorPhysicians: Doctor[] = [
  {
    id: 'doc-1',
    full_name: 'Dr. Rajesh Kumar',
    department_name: 'Ayurveda',
    qualification: 'BAMS, MD (Ayurveda)',
    bio: 'Specializes in Agad Tantra, Evam Vidhi Vaidyaka with 12+ years of clinical experience.',
    experience_years: 12,
    rating: 4.8,
    image: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=400&h=400',
    slug: 'dr-rajesh-kumar',
  },
  {
    id: 'doc-2',
    full_name: 'Dr. Sneha Panchakarma',
    department_name: 'Panchakarma',
    qualification: 'BAMS, MD (Panchakarma)',
    bio: 'Expert in Panchakarma therapies and holistic wellness treatments with 8+ years of experience.',
    experience_years: 8,
    rating: 4.8,
    image: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&q=80&w=400&h=400',
    slug: 'dr-sneha-panchakarma',
  },
  {
    id: 'doc-3',
    full_name: 'Dr. Amit Sharma',
    department_name: 'Kayachikitsa',
    qualification: 'BAMS, MD (Kayachikitsa)',
    bio: 'Focused on chronic disease management and personalized Ayurvedic treatments.',
    experience_years: 10,
    rating: 4.9,
    image: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=400&h=400',
    slug: 'dr-amit-sharma',
  },
  {
    id: 'doc-4',
    full_name: 'Dr. Meena Deshmukh',
    department_name: 'Stri Roga',
    qualification: 'BAMS, MD (Stri Roga)',
    bio: "Specializes in women's health, reproductive wellness and natural healing therapies.",
    experience_years: 10,
    rating: 4.9,
    image: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=400&h=400',
    slug: 'dr-meena-deshmukh',
  },
  {
    id: 'doc-5',
    full_name: 'Dr. Anil Shastri',
    department_name: 'Shalya Tantra',
    qualification: 'BAMS, MS (Shalya Tantra)',
    bio: 'Expert in minimally invasive Ayurvedic surgical procedures with 15+ years of experience.',
    experience_years: 15,
    rating: 5.0,
    image: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&q=80&w=400&h=400',
    slug: 'dr-anil-shastri',
  },
]

export function DoctorSection({ doctors }: { doctors: Doctor[] | null }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [activeDot, setActiveDot] = useState(0)

  // Showcase the 5 Senior Physicians from the reference mockup
  const displayDoctors: Doctor[] = seniorPhysicians.map((sp) => {
    if (!doctors) return sp
    const found = doctors.find(
      (d) =>
        d.full_name.toLowerCase().trim() === sp.full_name.toLowerCase().trim() ||
        (d.slug && sp.slug && d.slug.includes(sp.slug))
    )
    if (found) {
      return {
        ...sp,
        id: found.id || sp.id,
        slug: found.slug || sp.slug,
        consultation_fee: found.consultation_fee ?? 500,
      }
    }
    return sp
  })

  // Duplicate cards for seamless continuous infinite marquee
  const repeatedDoctors = [
    ...displayDoctors,
    ...displayDoctors,
    ...displayDoctors,
    ...displayDoctors,
  ]

  // Smooth continuous auto-scroll loop (pauses on hover)
  useEffect(() => {
    let animId: number
    let lastTime: number

    const step = (time: number) => {
      if (!lastTime) lastTime = time
      const delta = time - lastTime
      lastTime = time

      if (trackRef.current && !isHovered) {
        const el = trackRef.current
        // Smooth gentle gliding speed (~0.7px per 16ms)
        el.scrollLeft += (delta / 16) * 0.75

        // Seamless wrap around when reaching half of the duplicated scroll area
        if (el.scrollLeft >= el.scrollWidth / 2) {
          el.scrollLeft -= el.scrollWidth / 2
        }
      }
      animId = requestAnimationFrame(step)
    }

    animId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animId)
  }, [isHovered])

  const handleScroll = () => {
    if (!trackRef.current) return
    const el = trackRef.current
    const half = el.scrollWidth / 2
    if (half <= 0) return
    const normalized = el.scrollLeft % half
    const dotIndex = Math.min(Math.floor((normalized / half) * 5), 4)
    setActiveDot(dotIndex)
  }

  const scroll = (direction: 'left' | 'right') => {
    if (!trackRef.current) return
    const scrollAmount = 300
    if (direction === 'left' && trackRef.current.scrollLeft <= 50) {
      trackRef.current.scrollLeft += trackRef.current.scrollWidth / 2
    }
    trackRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    })
  }

  const scrollToDot = (dotIndex: number) => {
    if (!trackRef.current) return
    const el = trackRef.current
    const half = el.scrollWidth / 2
    const target = (dotIndex / 5) * half
    el.scrollTo({
      left: target,
      behavior: 'smooth',
    })
    setActiveDot(dotIndex)
  }

  return (
    <section className="relative py-10 md:py-14 bg-gradient-to-b from-[#F2F9F7] via-[#EAF5F2] to-white dark:from-slate-950 dark:via-slate-900/60 dark:to-slate-950 rounded-[2.5rem] my-8 overflow-hidden border border-teal-100/60 dark:border-slate-800/60 w-full">
      {/* Decorative Background Elements */}
      {/* 1. Large subtle medical cross watermark on top-left */}
      <div
        className="absolute -top-6 left-6 text-teal-800/[0.04] dark:text-teal-400/[0.03] text-9xl font-thin select-none pointer-events-none leading-none z-0"
        aria-hidden="true"
      >
        ＋
      </div>

      {/* 2. Cursive script badge on top-right: "Your Health Our Priority ♡" */}
      <div
        className="absolute top-8 right-6 md:right-12 lg:right-16 text-[#70b2a4] dark:text-teal-400/70 text-2xl md:text-3xl font-medium -rotate-6 select-none pointer-events-none hidden sm:block z-10"
        style={{ fontFamily: "'Caveat', cursive" }}
        aria-hidden="true"
      >
        Your Health Our Priority ♡
      </div>

      {/* Header Container (centered with max-w-3xl) */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-3xl mx-auto mb-8 sm:mb-10 px-4">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          className="flex flex-col items-center"
        >
          {/* Tagline with horizontal accent lines */}
          <div className="flex items-center justify-center gap-2 text-xs font-bold tracking-[0.25em] text-teal-700 dark:text-teal-400 uppercase mb-2.5">
            <span className="w-8 h-[1.5px] bg-teal-600/40 rounded-full" />
            <span>OUR EXPERT TEAM</span>
            <span className="w-8 h-[1.5px] bg-teal-600/40 rounded-full" />
          </div>

          {/* Section Heading */}
          <h2
            className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white mb-3"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            Meet Our <span className="text-[#0d5c52] dark:text-teal-400">Senior Physicians</span>
          </h2>

          {/* Subtitle */}
          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm md:text-base max-w-2xl mx-auto mb-6 leading-relaxed">
            Experienced doctors dedicated to providing the best healthcare for you and your family.
          </p>

          {/* View all doctors CTA pill button */}
          <Link
            to="/doctors"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0d5c52] hover:bg-[#08433c] text-white px-6 py-2.5 text-xs sm:text-sm font-semibold shadow-sm hover:shadow-md transition-all duration-300 group"
          >
            <Users className="w-4 h-4 text-teal-200" />
            <span>View all doctors</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
          </Link>
        </motion.div>
      </div>

      {/* Full-Width Carousel Container with Auto-Scroll & Navigation Arrows */}
      <div
        className="relative z-10 w-full"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={() => setIsHovered(true)}
        onTouchEnd={() => setIsHovered(false)}
      >
        {/* Left Arrow Button */}
        <button
          type="button"
          onClick={() => scroll('left')}
          className="absolute left-2 sm:left-4 lg:left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white/95 dark:bg-slate-800/95 shadow-lg border border-slate-200/90 dark:border-slate-700 flex items-center justify-center text-teal-800 dark:text-teal-300 hover:scale-110 active:scale-95 hover:bg-white transition-all cursor-pointer backdrop-blur-xs"
          title="Scroll Left"
          aria-label="Previous doctors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Right Arrow Button */}
        <button
          type="button"
          onClick={() => scroll('right')}
          className="absolute right-2 sm:right-4 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-white/95 dark:bg-slate-800/95 shadow-lg border border-slate-200/90 dark:border-slate-700 flex items-center justify-center text-teal-800 dark:text-teal-300 hover:scale-110 active:scale-95 hover:bg-white transition-all cursor-pointer backdrop-blur-xs"
          title="Scroll Right"
          aria-label="Next doctors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Full-width continuous scroll track - NO max-w restriction */}
        <div
          ref={trackRef}
          onScroll={handleScroll}
          className="flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth py-4 px-4 sm:px-8 no-scrollbar w-full"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {!doctors ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="w-[270px] sm:w-[280px] shrink-0">
                <DoctorSkeleton />
              </div>
            ))
          ) : (
            repeatedDoctors.map((doc, idx) => (
              <div
                key={`${doc.id || doc.slug}-${idx}`}
                className="w-[270px] sm:w-[280px] shrink-0 flex flex-col"
              >
                <DoctorCard {...doc} />
              </div>
            ))
          )}
        </div>

        {/* Bottom Pagination Dots */}
        <div className="flex items-center justify-center gap-2 mt-6">
          {[0, 1, 2, 3, 4].map((dotIndex) => (
            <button
              key={dotIndex}
              type="button"
              onClick={() => scrollToDot(dotIndex)}
              className={`transition-all duration-300 rounded-full cursor-pointer ${
                activeDot === dotIndex
                  ? 'w-6 h-2 bg-[#0d5c52] dark:bg-teal-400'
                  : 'w-2 h-2 bg-teal-200 hover:bg-teal-300 dark:bg-slate-700 dark:hover:bg-slate-600'
              }`}
              title={`Slide ${dotIndex + 1}`}
              aria-label={`Go to slide ${dotIndex + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
