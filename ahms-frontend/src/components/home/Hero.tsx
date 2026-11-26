import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { onLenisReady, scrollToTarget, getLenis } from '@/lib/smoothScroll'
import type Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { HeroStatistics } from './HeroStatistics'

import heroLawn from '../../assets/hero/Vibrant P2 Apartment Complex Lawn.png'
import hero3 from '../../assets/hero/hero3.jpeg'
import hero4 from '../../assets/hero/hero4.jpeg'
import hero5 from '../../assets/hero/hero5.jpeg'

gsap.registerPlugin(ScrollTrigger)

interface StoryChapter {
  id: string
  chapterNumber: string
  category: string
  heading: {
    line1: string
    line2: string
    line3: string
    highlightLine: 2 | 1 | 3
  }
  description: string
  badge: string
  floatingStat: {
    label: string
    value: string
  }
  image: string
  accentColor: string
}

const chapters: StoryChapter[] = [
  {
    id: 'sanctuary',
    chapterNumber: '01',
    category: 'NABH ACCREDITED • EST. 1984',
    heading: {
      line1: 'Ancient Healing,',
      line2: 'Delivered With',
      line3: 'Modern Precision.',
      highlightLine: 2,
    },
    description:
      'Eight specialty departments, dedicated Panchakarma suites and an in-house research centre — all built around one thing: your long-term balance.',
    badge: 'NABH Certified Campus',
    floatingStat: {
      label: 'Clinical Legacy',
      value: '42+ Years of Experience',
    },
    image: heroLawn,
    accentColor: '#14B8A6',
  },
  {
    id: 'research',
    chapterNumber: '02',
    category: 'IN-HOUSE RESEARCH & PRECISION',
    heading: {
      line1: 'Research-Backed,',
      line2: 'Classical',
      line3: 'Ayurvedic Science.',
      highlightLine: 2,
    },
    description:
      'Combining classical Charaka Samhita guidelines with clinical research protocols, supervised laboratory testing, and standardized natural medicine.',
    badge: 'Ayurvedic Research Lab',
    floatingStat: {
      label: 'Standardized Science',
      value: 'Certified Formulations',
    },
    image: hero3,
    accentColor: '#38BDF8',
  },
  {
    id: 'specialties',
    chapterNumber: '03',
    category: 'CLINICAL EXCELLENCE',
    heading: {
      line1: 'Eight Specialties,',
      line2: 'Root-Cause',
      line3: 'Chronic Care.',
      highlightLine: 2,
    },
    description:
      'Targeting stubborn metabolic, arthritic, and lifestyle conditions through personalized Pathya diets and authentic classical Ayurvedic medicine.',
    badge: '80+ Specialized Vaidyas',
    floatingStat: {
      label: 'Specialized Care',
      value: '120K+ Healed Patients',
    },
    image: hero4,
    accentColor: '#C8A14D',
  },
  {
    id: 'residential',
    chapterNumber: '04',
    category: 'PANCHAKARMA & REJUVENATION',
    heading: {
      line1: 'Panchakarma Suites,',
      line2: 'Supervised',
      line3: 'End-to-End.',
      highlightLine: 2,
    },
    description:
      'Dedicated residential suites overlooking medicinal courtyards, daily physician assessments, in-house dietary kitchen, and personalized detox.',
    badge: 'Residential Detox Suites',
    floatingStat: {
      label: 'Holistic Recovery',
      value: '7 to 28-Day Care',
    },
    image: hero5,
    accentColor: '#10B981',
  },
]

export function Hero() {
  const [appointmentsEnabled, setAppointmentsEnabled] = useState(true)
  const [activeChapterIndex, setActiveChapterIndex] = useState(0)
  const [introFinished, setIntroFinished] = useState(false)

  const heroWrapperRef = useRef<HTMLDivElement>(null)
  const pinnedStageRef = useRef<HTMLDivElement>(null)
  const heroCardRef = useRef<HTMLDivElement>(null)
  const textContainerRef = useRef<HTMLDivElement>(null)
  const logoRevealRef = useRef<HTMLDivElement>(null)
  const activeChapterIndexRef = useRef(0)

  // 1. Fetch appointments settings
  useEffect(() => {
    let cancelled = false
    api
      .get<{ data: { pages: Record<string, boolean> } }>('/page-settings/enabled')
      .then((res) => {
        if (!cancelled) setAppointmentsEnabled(res.data.data?.pages?.online_booking !== false)
      })
      .catch(() => {
        if (!cancelled) setAppointmentsEnabled(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // 2. Keep GSAP ScrollTrigger in sync with Lenis.
  // Lenis runs its own animation loop (`autoRaf`), so we only listen here.
  useEffect(() => {
    let attached: Lenis | null = null
    const unsubscribe = onLenisReady((lenis) => {
      lenis.on('scroll', ScrollTrigger.update)
      attached = lenis
      ScrollTrigger.refresh()
    })

    return () => {
      unsubscribe()
      attached?.off('scroll', ScrollTrigger.update)
    }
  }, [])

  // 3. GSAP Cinematic Scroll & Text/Image Scrubbing
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches

    const ctx = gsap.context(() => {
      if (prefersReduced) {
        setIntroFinished(true)
        if (heroCardRef.current && isDesktop) {
          gsap.set(heroCardRef.current, {
            position: 'absolute',
            top: '50%',
            left: '52%',
            yPercent: -50,
            width: '45%',
            height: '76%',
            borderRadius: '32px',
            zIndex: 10,
          })
        }
        return
      }

      // Initial Intro Timeline on Page Load:
      const introTl = gsap.timeline({
        onComplete: () => {
          setIntroFinished(true)
          ScrollTrigger.refresh()
        },
      })

      // Brand Reveal Overlay
      if (logoRevealRef.current) {
        introTl.fromTo(
          logoRevealRef.current,
          { opacity: 0, scale: 0.94, y: 15 },
          { opacity: 1, scale: 1, y: 0, duration: 0.7, ease: 'power2.out' }
        )
        introTl.to(logoRevealRef.current, {
          opacity: 0,
          scale: 1.04,
          y: -10,
          duration: 0.5,
          ease: 'power2.in',
          delay: 0.2,
        })
      }

      if (isDesktop && heroCardRef.current && textContainerRef.current) {
        // Transformation: fullscreen media smoothly contracts into right-side elevated card
        introTl.fromTo(
          heroCardRef.current,
          {
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            borderRadius: '0px',
            scale: 1,
            zIndex: 15,
          },
          {
            position: 'absolute',
            top: '50%',
            left: '52%',
            yPercent: -50,
            width: '45%',
            height: '76%',
            borderRadius: '32px',
            scale: 1,
            duration: 1.3,
            ease: 'expo.inOut',
            boxShadow: '0 25px 60px -12px rgba(0, 0, 0, 0.75)',
            zIndex: 10,
          },
          '-=0.2'
        )

        // Reveal Left-side Content (Chapter 0 Text, CTA Buttons, and Statistics)
        const leftElements = heroWrapperRef.current?.querySelectorAll('.hero-fade-init')
        if (leftElements) {
          introTl.fromTo(
            leftElements,
            { opacity: 0, y: 22 },
            { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: 'power3.out' },
            '-=0.6'
          )
        }

        // Setup ScrollTrigger Pinning & Chapter Scrubbing
        if (heroWrapperRef.current && pinnedStageRef.current) {
          const scrollTl = gsap.timeline({
            scrollTrigger: {
              trigger: heroWrapperRef.current,
              start: 'top top',
              end: 'bottom bottom',
              pin: pinnedStageRef.current,
              pinSpacing: true,
              scrub: 0.8,
              anticipatePin: 1,
              onUpdate: (self) => {
                const progress = self.progress
                const chapterIdx = Math.min(
                  Math.floor(progress * chapters.length),
                  chapters.length - 1
                )
                if (chapterIdx !== activeChapterIndexRef.current) {
                  activeChapterIndexRef.current = chapterIdx
                  setActiveChapterIndex(chapterIdx)
                }
              },
            },
          })

          // Build sequential transitions for chapters (0 -> 1, 1 -> 2, 2 -> 3)
          // Total timeline duration = 3 units
          for (let i = 0; i < chapters.length - 1; i++) {
            const nextI = i + 1
            const atTime = i * 1.0

            // 1. Current text fades out & slides up slightly
            scrollTl.to(
              `.story-text-${i}`,
              { opacity: 0, y: -24, duration: 0.45, ease: 'power2.inOut', pointerEvents: 'none' },
              atTime + 0.15
            )

            // 2. Next text fades in & slides up from bottom
            scrollTl.fromTo(
              `.story-text-${nextI}`,
              { opacity: 0, y: 24, pointerEvents: 'none' },
              { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', pointerEvents: 'auto' },
              atTime + 0.45
            )

            // 3. Ambient Background Image crossfade
            scrollTl.to(
              `.ambient-bg-${i}`,
              { opacity: 0, duration: 0.6, ease: 'power2.inOut' },
              atTime + 0.2
            )
            scrollTl.fromTo(
              `.ambient-bg-${nextI}`,
              { opacity: 0, scale: 1.04 },
              { opacity: 1, scale: 1, duration: 0.6, ease: 'power2.inOut' },
              atTime + 0.2
            )

            // 4. Foreground Card Image crossfade & subtle zoom
            scrollTl.to(
              `.card-img-${i}`,
              { opacity: 0, scale: 1.06, duration: 0.6, ease: 'power2.inOut' },
              atTime + 0.2
            )
            scrollTl.fromTo(
              `.card-img-${nextI}`,
              { opacity: 0, scale: 1.08 },
              { opacity: 1, scale: 1, duration: 0.6, ease: 'power2.out' },
              atTime + 0.25
            )
          }
        }
      } else {
        // Mobile / Tablet: quick intro fade
        const leftElements = heroWrapperRef.current?.querySelectorAll('.hero-fade-init')
        if (leftElements) {
          introTl.fromTo(
            leftElements,
            { opacity: 0, y: 15 },
            { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: 'power2.out' }
          )
        }
      }
    }, heroWrapperRef)

    return () => {
      ctx.revert()
    }
  }, [])

  const currentChapter = chapters[activeChapterIndex]

  // Chapter jump via click
  const handleChapterClick = (index: number) => {
    if (!heroWrapperRef.current) return
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches
    if (isDesktop) {
      const wrapperTop = heroWrapperRef.current.offsetTop
      const wrapperHeight = heroWrapperRef.current.offsetHeight
      const targetScroll = wrapperTop + (index / (chapters.length - 1)) * (wrapperHeight - window.innerHeight)
      if (getLenis()) {
        scrollToTarget(targetScroll, { duration: 1.2 })
      } else {
        window.scrollTo({ top: targetScroll, behavior: 'smooth' })
      }
    } else {
      setActiveChapterIndex(index)
      activeChapterIndexRef.current = index
    }
  }

  return (
    <section
      ref={heroWrapperRef}
      className="relative w-full bg-[#041410] text-white selection:bg-[#14B8A6] selection:text-white"
      style={{ minHeight: '100svh' }}
    >
      {/* 320vh scroll container on desktop for smooth scroll-driven storytelling */}
      <div className="hidden lg:block w-full" style={{ height: '320vh' }}>
        {/* Pinned Viewport Container */}
        <div
          ref={pinnedStageRef}
          className="relative h-screen w-full flex flex-col justify-between overflow-hidden px-8 lg:px-16 pt-24 pb-7"
        >
          {/* Ambient Background Media Stack (Rich atmospheric visuals behind the whole scene) */}
          <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
            {chapters.map((chap, idx) => (
              <div
                key={`ambient-${chap.id}`}
                className={`ambient-bg-${idx} absolute inset-0 w-full h-full transition-transform duration-1000 ${
                  idx === 0 ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <img
                  src={chap.image}
                  alt=""
                  aria-hidden
                  className="w-full h-full object-cover scale-105"
                />
              </div>
            ))}

            {/* Cinematic Gradient Overlays (Toned so background image breathes through while text stays ultra-crisp) */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(to right, rgba(4, 18, 14, 0.90) 0%, rgba(6, 24, 18, 0.74) 48%, rgba(4, 18, 14, 0.48) 100%)',
              }}
            />
            {/* Soft forest glow & top/bottom vignette */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse at 80% 50%, rgba(20, 184, 166, 0.15) 0%, transparent 65%), linear-gradient(to bottom, rgba(4, 18, 14, 0.6) 0%, transparent 25%, transparent 75%, rgba(4, 18, 14, 0.9) 100%)',
              }}
            />
          </div>

          {/* Initial Logo / Brand Reveal Overlay */}
          <div
            ref={logoRevealRef}
            className={`absolute inset-0 z-30 flex flex-col items-center justify-center pointer-events-none bg-[#051813] ${
              introFinished ? 'hidden' : 'flex'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <span className="w-10 h-10 rounded-full bg-[#0F766E]/40 border border-[#14B8A6]/60 flex items-center justify-center text-lg text-[#14B8A6]">
                🌿
              </span>
              <span className="font-bold tracking-[0.25em] text-lg sm:text-xl uppercase text-white">
                Maitri Ayurveda
              </span>
            </div>
            <p className="text-xs uppercase tracking-[0.4em] text-teal-300/80 font-medium">
              Healing Through Nature • Est. 1984
            </p>
          </div>

          {/* Main Stage Grid: Left Dynamic Text Stack + Right Elevated Media Card */}
          <div className="relative z-10 w-full max-w-7xl mx-auto flex-1 flex items-center my-auto">
            {/* Left Column: Stacked Dynamic Text Chapters */}
            <div className="w-full lg:w-[48%] xl:w-[50%] pr-4 sm:pr-6 xl:pr-12 flex flex-col justify-center min-w-0">
              {/* Dynamic Text Container: Chapters crossfade on scroll scrub */}
              <div ref={textContainerRef} className="relative min-h-[285px] lg:min-h-[295px] xl:min-h-[310px] w-full flex items-center">
                {chapters.map((chap, idx) => (
                  <div
                    key={`text-${chap.id}`}
                    className={`story-text-${idx} ${
                      idx === 0 ? 'relative opacity-100' : 'absolute inset-0 opacity-0 pointer-events-none'
                    } flex flex-col justify-center text-left`}
                  >
                    {/* Eyebrow / Category Tag (Clean, tracked like Reference Image 2) */}
                    <div className="hero-fade-init mb-2.5 sm:mb-3">
                      <span
                        className="text-xs sm:text-sm font-semibold uppercase tracking-[0.22em] text-[#14B8A6]"
                        style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
                      >
                        {chap.category}
                      </span>
                    </div>

                    {/* Heading: Refined weight, elegant line-height */}
                    <h1
                      className="hero-fade-init text-2xl sm:text-4xl lg:text-[2.5rem] xl:text-[3.1rem] font-light leading-[1.12] tracking-tight text-white mb-3 sm:mb-4"
                      style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
                    >
                      {chap.heading.line1}
                      <br />
                      <span className="font-medium text-white" style={{ color: chap.accentColor }}>
                        {chap.heading.line2}
                      </span>
                      <br />
                      <span className="font-light">{chap.heading.line3}</span>
                    </h1>

                    {/* Description */}
                    <p className="hero-fade-init text-sm sm:text-base text-white/80 leading-relaxed font-light max-w-lg mb-2">
                      {chap.description}
                    </p>
                  </div>
                ))}
              </div>

              {/* Anchored CTA Button */}
              {appointmentsEnabled && (
                <div className="hero-fade-init flex flex-wrap items-center gap-3.5 mt-5 mb-5">
                  <a
                    href="/appointment"
                    className="inline-flex items-center justify-center rounded-full px-7 py-3 text-sm sm:text-base font-semibold text-white transition-all duration-300 shadow-xl"
                    style={{
                      background: '#0F766E',
                      boxShadow: '0 6px 22px rgba(15,118,110,0.45)',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = '#14B8A6'
                      e.currentTarget.style.transform = 'translateY(-2px)'
                      e.currentTarget.style.boxShadow = '0 8px 28px rgba(20,184,166,0.6)'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = '#0F766E'
                      e.currentTarget.style.transform = 'translateY(0)'
                      e.currentTarget.style.boxShadow = '0 6px 22px rgba(15,118,110,0.45)'
                    }}
                  >
                    Book Appointment →
                  </a>
                </div>
              )}

              {/* Redesigned Compact & Premium Dark Glass Statistics Bar */}
              <div className={`hero-fade-init w-full max-w-xl ${appointmentsEnabled ? '' : 'mt-5'}`}>
                <HeroStatistics variant="dark" />
              </div>
            </div>

            {/* Right-Side Elevated Focal Card (GSAP transforms into this from fullscreen) */}
            <div
              ref={heroCardRef}
              className="overflow-hidden bg-slate-950 border border-white/20 shadow-[0_25px_60px_-12px_rgba(0,0,0,0.8)]"
              style={{
                width: '100%',
                height: '100%',
                position: 'absolute',
                top: 0,
                left: 0,
                borderRadius: '0px',
                zIndex: 15,
              }}
            >
              {/* Card Image Layers: Crossfade during scroll scrub */}
              {chapters.map((chap, idx) => (
                <div
                  key={`card-${chap.id}`}
                  className={`card-img-${idx} absolute inset-0 w-full h-full transition-transform duration-700 ${
                    idx === 0 ? 'opacity-100 z-10' : 'opacity-0 z-0'
                  }`}
                >
                  <img
                    src={chap.image}
                    alt={chap.badge}
                    className="w-full h-full object-cover"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                  />
                  {/* Subtle inner dark gradient for contrast */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                </div>
              ))}

              {/* Floating Top Badge */}
              <div className="absolute top-5 left-5 z-20">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wider backdrop-blur-md bg-black/60 text-white border border-white/20 shadow-lg">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: currentChapter.accentColor }}
                  />
                  {currentChapter.badge}
                </div>
              </div>

              {/* Floating Bottom Pill Stat Card */}
              <div className="absolute bottom-5 right-5 z-20">
                <div className="px-4 py-2.5 rounded-2xl backdrop-blur-md bg-black/50 text-white border border-white/20 shadow-2xl flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shadow-inner"
                    style={{
                      backgroundColor: `${currentChapter.accentColor}30`,
                      color: currentChapter.accentColor,
                    }}
                  >
                    ✦
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-white/60 font-semibold">
                      {currentChapter.floatingStat.label}
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-white">
                      {currentChapter.floatingStat.value}
                    </p>
                  </div>
                </div>
              </div>

              {/* Glowing Ambient Border */}
              <div
                className="absolute inset-0 rounded-[32px] pointer-events-none transition-all duration-700"
                style={{
                  border: `1.5px solid ${currentChapter.accentColor}45`,
                  boxShadow: `inset 0 0 35px ${currentChapter.accentColor}20`,
                }}
              />
            </div>
          </div>

          {/* Bottom Chapter Label */}
          <div className="relative z-20 w-full max-w-7xl mx-auto flex items-center justify-between pt-3 border-t border-white/10 text-xs text-white/60">
            <div className="flex items-center gap-3">
              <span className="font-bold text-white text-sm">
                0{activeChapterIndex + 1}
              </span>
              <span className="text-white/30">/</span>
              <span>0{chapters.length}</span>
              <span className="text-white/40">•</span>
              <span className="uppercase tracking-widest text-[11px] text-teal-300 font-medium">
                {currentChapter.badge}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Fallback Experience */}
      <div className="block lg:hidden relative w-full pt-28 pb-12 px-4 sm:px-6">
        {/* Ambient background for mobile */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none opacity-40">
          <img
            src={currentChapter.image}
            alt=""
            aria-hidden
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-[#041410]/90" />
        </div>

        <div className="relative z-10 max-w-2xl mx-auto space-y-5">
          {/* Category Tag */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-[0.2em] bg-teal-950/80 text-[#14B8A6] border border-teal-500/30">
            <span className="w-2 h-2 rounded-full bg-[#14B8A6] animate-pulse" />
            {currentChapter.category}
          </div>

          {/* Heading */}
          <h1
            className="text-2xl sm:text-4xl font-light leading-[1.15] text-white tracking-tight"
            style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
          >
            {currentChapter.heading.line1}
            <br />
            <span className="font-medium" style={{ color: currentChapter.accentColor }}>
              {currentChapter.heading.line2}
            </span>
            <br />
            {currentChapter.heading.line3}
          </h1>

          {/* Description */}
          <p className="text-sm sm:text-base text-white/80 leading-relaxed font-light">
            {currentChapter.description}
          </p>

          {/* Media Card for Mobile */}
          <div className="relative w-full aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl border border-white/15 my-4">
            <img
              src={currentChapter.image}
              alt={currentChapter.badge}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <div className="absolute top-4 left-4">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-black/60 backdrop-blur-md text-white border border-white/20">
                {currentChapter.badge}
              </span>
            </div>
            <div className="absolute bottom-3 sm:bottom-4 left-3 sm:left-4 right-3 sm:right-4 flex items-center justify-between gap-2 text-xs text-white/80">
              <span className="font-semibold truncate min-w-0">{currentChapter.floatingStat.value}</span>
              <div className="flex gap-1.5 sm:gap-2 shrink-0">
                {chapters.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => handleChapterClick(i)}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full text-[11px] font-bold flex items-center justify-center cursor-pointer transition-all active:scale-95 ${
                      activeChapterIndex === i
                        ? 'bg-[#14B8A6] text-black shadow-md'
                        : 'bg-white/25 text-white hover:bg-white/40'
                    }`}
                  >
                    0{i + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Action Button */}
          {appointmentsEnabled && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <a
                href="/appointment"
                className="inline-flex items-center justify-center rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg text-center w-full sm:w-auto transition-transform active:scale-[0.98]"
                style={{ background: '#0F766E' }}
              >
                Book Appointment →
              </a>
            </div>
          )}

          {/* Redesigned Compact Stats Bar */}
          <div className="pt-2">
            <HeroStatistics variant="dark" />
          </div>
        </div>
      </div>
    </section>
  )
}
