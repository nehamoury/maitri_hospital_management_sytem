import { useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Stethoscope, Heart, Star, Calendar, Clock, Sprout, ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cardHover, staggerContainer, fadeUp, viewportOpts } from './animations'
import { useOnlineBookingEnabled } from '../lib/pageVisibility'

// ─── Department Card ──────────────────────────────────────────────────────────
interface DepartmentCardProps {
  name: string
  description: string
  icon?: string
  id?: string
  code?: string
  type?: string
  fee?: number
  subtitle?: string
  specialists?: number
  treatments?: string[]
}

export function DepartmentCard({ name, description, subtitle, code, type, fee, specialists = 5 }: DepartmentCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -6, transition: { duration: 0.3, ease: 'easeOut' } }}
      className="group relative overflow-hidden rounded-2xl sm:rounded-3xl bg-card text-card-foreground flex flex-col h-full border border-primary/10 shadow-soft hover:shadow-lift transition-all duration-300 hover:border-primary/25"
    >
      <div className="p-5 sm:p-7 md:p-8 flex flex-col h-full">
        {/* Top: Icon + code badge */}
        <div className="mb-4 sm:mb-6 flex-shrink-0 flex items-start justify-between">
          <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center bg-primary text-primary-foreground">
            <Stethoscope className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          {code && (
            <span className="rounded-md px-2 py-0.5 sm:py-1 text-[10px] font-bold tracking-wider bg-primary/10 text-primary border border-primary/20">
              {code}
            </span>
          )}
        </div>

        {/* Text Details */}
        <div className="flex-1 flex flex-col">
          <h3 className="text-base sm:text-lg font-semibold leading-snug text-slate-800 dark:text-slate-100 uppercase tracking-wide">
            {name.toUpperCase()}
          </h3>

          {(type || subtitle) && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1.5 sm:mt-2 mb-3 sm:mb-4">
              {type && (
                <span className="rounded-full px-2 sm:px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-primary/10 text-primary border border-primary/20">
                  {type}
                </span>
              )}
              {subtitle && (
                <span className="text-[10px] font-bold tracking-widest uppercase text-primary">
                  {subtitle}
                </span>
              )}
            </div>
          )}

          <p className="text-xs sm:text-sm leading-relaxed mb-6 sm:mb-8 flex-1 text-muted-foreground">
            {(() => {
              let displayDesc = description || 'Specialized Ayurvedic care with traditional treatments and modern diagnostics.';
              try {
                if (description && description.trim().startsWith('{')) {
                  const parsed = JSON.parse(description);
                  if (parsed && parsed.descriptionText) {
                    displayDesc = parsed.descriptionText;
                  }
                }
              } catch (e) {
                // ignore
              }
              return displayDesc;
            })()}
          </p>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {specialists} specialists
            </span>
            {fee != null && fee > 0 && (
              <span className="text-xs font-bold text-foreground">
                ₹{fee.toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Full card clickable link */}
      <Link to={`/doctors?dept=${encodeURIComponent(name)}`} className="absolute inset-0 z-10">
        <span className="sr-only">View Specialists in {name}</span>
      </Link>
    </motion.div>
  )
}




// ─── Department Skeleton ──────────────────────────────────────────────────────
export function DepartmentSkeleton() {
  return (
    <div className="rounded-3xl bg-card p-7 overflow-hidden relative shadow-soft border border-primary/10">
      <div className="skeleton h-14 w-14 rounded-2xl mb-5" />
      <div className="skeleton h-5 w-3/4 rounded-lg mb-3" />
      <div className="skeleton h-3 w-full rounded-lg mb-2" />
      <div className="skeleton h-3 w-5/6 rounded-lg mb-5" />
      <div className="skeleton h-4 w-36 rounded-lg" />
    </div>
  )
}

// ─── Doctor Card ──────────────────────────────────────────────────────────────
export interface DoctorCardProps {
  id?: string
  full_name: string
  department_name?: string
  specialization?: string
  qualification?: string
  experience_years?: number
  consultation_fee?: number
  image?: string
  rating?: number
  slug?: string
  bio?: string
  availability?: string
  timing?: string
}

function getDepartmentBadge(deptName: string = '') {
  const d = deptName.toLowerCase()
  if (d.includes('panchakarma')) {
    return {
      label: 'Panchakarma',
      className: 'bg-[#FFFBEB] text-[#92400E] border-[#FEF3C7] dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40',
    }
  }
  if (d.includes('kaya') || d.includes('medicine')) {
    return {
      label: 'Kayachikitsa',
      className: 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1] dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/40',
    }
  }
  if (d.includes('stri') || d.includes('prasuti') || d.includes('women')) {
    return {
      label: 'Stri Roga',
      className: 'bg-[#FFF1F2] text-[#BE123C] border-[#FFE4E6] dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/40',
    }
  }
  if (d.includes('shalya') || d.includes('surgery')) {
    return {
      label: 'Shalya Tantra',
      className: 'bg-[#F5F3FF] text-[#6D28D9] border-[#EDE9FE] dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/40',
    }
  }
  if (d.includes('shalakya') || d.includes('ent') || d.includes('eye')) {
    return {
      label: 'Shalakya Tantra',
      className: 'bg-[#EEF2FF] text-[#4338CA] border-[#E0E7FF] dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/40',
    }
  }
  return {
    label: deptName.split(' ')[0] || 'Ayurveda',
    className: 'bg-[#ECFDF5] text-[#047857] border-[#D1FAE5] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40',
  }
}

export function DoctorCard({
  full_name,
  department_name,
  specialization,
  qualification,
  experience_years = 10,
  image,
  rating = 4.8,
  slug,
  bio,
  availability,
}: DoctorCardProps) {
  const [isLiked, setIsLiked] = useState(false)
  const onlineBookingEnabled = useOnlineBookingEnabled()
  const initials = full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  const computedSlug = slug || full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')
  const badge = getDepartmentBadge(department_name)
  const displayQualification = qualification || (specialization ? `BAMS, MD (${specialization})` : 'BAMS, MD (Ayurveda)')
  const displayBio = bio || `Specializes in ${department_name || 'Ayurvedic Medicine'} with holistic and personalized healing approaches.`

  const daysText = availability && availability.includes('·') ? availability.split('·')[0].trim() : 'Mon - Sat'
  const timeText = availability && availability.includes('·') ? availability.split('·')[1].trim() : '09:00 AM - 04:00 PM'

  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -6, transition: { duration: 0.25, ease: 'easeOut' } }}
      className="group relative rounded-[28px] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-5 flex flex-col justify-between h-full border border-slate-150/80 dark:border-slate-800 shadow-[0_4px_20px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_32px_rgba(13,148,136,0.12)] transition-all duration-300"
    >
      {/* Top Header Row: Heart Button (Left) + Department Badge (Right) */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setIsLiked(!isLiked)
          }}
          className="w-8 h-8 rounded-full border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-800 shadow-2xs flex items-center justify-center text-slate-400 hover:text-rose-500 hover:border-rose-200 transition-colors z-20 cursor-pointer"
          title={isLiked ? 'Saved to favorites' : 'Save doctor'}
          aria-label="Save doctor"
        >
          <Heart className={`w-4 h-4 transition-transform active:scale-125 ${isLiked ? 'fill-rose-500 text-rose-500' : 'text-slate-400 hover:text-rose-500'}`} />
        </button>

        <div className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide border flex items-center gap-1 shrink-0 ${badge.className}`}>
          <Sprout className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>{badge.label}</span>
        </div>
      </div>

      {/* Avatar with Halo Glow Ring */}
      <div className="relative w-28 h-28 mx-auto my-1 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#99d5cb]/50 via-[#c4ece3]/60 to-[#e8f7f4]/40 dark:from-teal-600/30 dark:via-emerald-500/20 dark:to-teal-800/30 blur-xs" />
        <div className="relative p-1 rounded-full bg-gradient-to-tr from-[#99d5cb] via-[#c4ece3] to-[#e8f7f4] dark:from-teal-600 dark:via-teal-700 dark:to-slate-800 shadow-[0_4px_16px_rgba(13,148,136,0.18)]">
          {image ? (
            <img
              src={image}
              alt={full_name}
              className="w-24 h-24 rounded-full object-cover border-2 border-white dark:border-slate-900 bg-slate-100 shadow-xs"
            />
          ) : (
            <div className="w-24 h-24 rounded-full flex items-center justify-center text-xl font-bold bg-[#005B52] text-white border-2 border-white dark:border-slate-900 shadow-inner">
              {initials}
            </div>
          )}
        </div>
      </div>

      {/* Name, Qualification & Bio */}
      <div className="flex-1 flex flex-col items-center text-center mt-1">
        <h3
          className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 tracking-tight text-center group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors line-clamp-1"
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          {full_name}
        </h3>

        <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 text-center mt-0.5 truncate max-w-full">
          {displayQualification}
        </p>

        <p className="text-[11px] text-slate-500 dark:text-slate-300 text-center mt-1.5 line-clamp-2 leading-relaxed min-h-[32px] px-1">
          {displayBio}
        </p>

        {/* 2-Column Metrics Box: Years Exp. | Patient Rating */}
        <div className="w-full bg-[#F8FBFA] dark:bg-slate-800/60 rounded-2xl p-2.5 my-3 grid grid-cols-2 gap-2 border border-[#E8F3F0] dark:border-slate-800/80">
          <div className="flex items-center gap-2 pl-1">
            <Calendar className="w-4 h-4 text-[#005B52] dark:text-teal-400 shrink-0" />
            <div className="text-left">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-none block">
                {experience_years}+
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-tight block mt-0.5">
                Years Exp.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-slate-200/80 dark:border-slate-700/60">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
            <div className="text-left">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-none block">
                {rating ? rating.toFixed(1) : '4.8'}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-tight block mt-0.5">
                Patient Rating
              </span>
            </div>
          </div>
        </div>

        {/* Schedule & Quick Book Row */}
        <div className="w-full flex items-center justify-between text-[11px] pt-1 pb-1 px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Clock className="w-3.5 h-3.5 text-[#005B52] dark:text-teal-400 shrink-0" />
            <div className="text-left leading-tight">
              <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 block">
                {daysText}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 block truncate">
                {timeText}
              </span>
            </div>
          </div>

          {onlineBookingEnabled && (
            <Link
              to={`/appointment?doctor=${computedSlug}`}
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1.5 text-left leading-tight hover:text-teal-700 dark:hover:text-teal-400 transition-colors shrink-0 group/book"
            >
              <Calendar className="w-3.5 h-3.5 text-[#005B52] dark:text-teal-400 shrink-0 group-hover/book:scale-110 transition-transform" />
              <div>
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 block group-hover/book:text-teal-700 dark:group-hover/book:text-teal-400">
                  Book
                </span>
                <span className="text-[10px] font-bold text-slate-700 dark:text-slate-200 block group-hover/book:text-teal-700 dark:group-hover/book:text-teal-400">
                  Appointment
                </span>
              </div>
            </Link>
          )}
        </div>
      </div>

      {/* View Profile Action Button */}
      <Link
        to={`/doctors/${computedSlug}`}
        className="w-full mt-3 py-2.5 rounded-full bg-[#005B52] hover:bg-[#004840] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm hover:shadow transition-all duration-300"
      >
        <span>View Profile</span>
        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </motion.div>
  )
}


// ─── Doctor Skeleton ──────────────────────────────────────────────────────────
export function DoctorSkeleton() {
  return (
    <div className="rounded-[28px] bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-[0_8px_28px_rgba(0,0,0,0.06)] border border-slate-100 dark:border-slate-800 flex flex-col justify-between h-[450px]">
      <div className="flex justify-between items-center mb-4">
        <div className="w-8 h-8 rounded-full skeleton" />
        <div className="w-20 h-6 rounded-full skeleton" />
      </div>
      <div className="w-24 h-24 rounded-full skeleton mx-auto my-2" />
      <div className="w-36 h-5 rounded-lg skeleton mx-auto mt-2" />
      <div className="w-28 h-3 rounded-lg skeleton mx-auto mt-2" />
      <div className="w-full h-8 rounded-lg skeleton mx-auto mt-3" />
      <div className="w-full h-12 rounded-2xl skeleton mt-4" />
      <div className="w-full h-4 rounded skeleton mt-3" />
      <div className="w-full h-10 rounded-full skeleton mt-4" />
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
interface StatCardProps {
  value: number
  suffix?: string
  label: string
  icon?: ReactNode
}

export function StatCard({ value, suffix = '', label, icon }: StatCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      className="text-center"
    >
      <div className="inline-flex flex-col items-center gap-2">
        {icon && (
          <div className="mb-1 text-3xl">{icon}</div>
        )}
        <div className="text-4xl font-bold font-[family-name:var(--font-display)] text-primary">
          {value}{suffix}
        </div>
        <div className="text-sm font-medium text-muted-foreground">
          {label}
        </div>
      </div>
    </motion.div>
  )
}

// ─── Testimonial Card ─────────────────────────────────────────────────────────
interface TestimonialCardProps {
  name: string
  city: string
  quote: string
  rating: number
  treatment: string
}

export function TestimonialCard({ name, city, quote, rating, treatment }: TestimonialCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -8, scale: 1.02, transition: { duration: 0.3 } }}
      className="relative rounded-2xl sm:rounded-3xl p-5 sm:p-7 md:p-8 h-full bg-card shadow-soft border border-primary/10 hover:shadow-lift hover:border-primary/30 transition-all cursor-pointer group"
    >
      {/* Quote icon */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 text-5xl sm:text-6xl font-serif leading-none select-none text-gold/15"
        style={{ fontFamily: 'Georgia, serif' }}>
        "
      </div>

      <div className="relative">
        {/* Rating stars */}
        <div className="flex gap-1 mb-3 sm:mb-4">
          {Array.from({ length: rating }).map((_, i) => (
            <span key={i} className="text-base sm:text-lg text-gold">★</span>
          ))}
        </div>

        <p className="text-sm sm:text-base leading-relaxed mb-4 sm:mb-6 italic text-foreground">
          "{quote}"
        </p>

        <div className="flex items-center gap-3">
          <div className="h-9 w-9 sm:h-11 sm:w-11 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold bg-primary text-primary-foreground flex-shrink-0">
            {name.charAt(0)}
          </div>
          <div>
            <p className="font-semibold text-xs sm:text-sm text-foreground">{name}</p>
            <p className="text-[11px] sm:text-xs text-muted-foreground">{city} · {treatment}</p>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

// ─── Panchakarma Treatment Card ───────────────────────────────────────────────
interface TreatmentCardProps {
  name: string
  desc: string
  icon: string
  index?: number
}

export function TreatmentCard({ name, desc, icon }: TreatmentCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -4, transition: { duration: 0.25 } }}
      className="group relative rounded-2xl sm:rounded-3xl p-5 sm:p-6 overflow-hidden cursor-default bg-card border border-primary/10 shadow-soft"
    >
      <div className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full opacity-5 transition-opacity group-hover:opacity-10 bg-primary" />

      <div className="text-2xl sm:text-3xl mb-3 sm:mb-4">{icon}</div>
      <h4 className="font-semibold text-sm sm:text-base mb-1.5 sm:mb-2 font-[family-name:var(--font-display)] text-foreground">
        {name}
      </h4>
      <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
        {desc}
      </p>

      <div className="mt-4 flex items-center gap-1 text-xs font-medium text-primary">
        <div className="w-5 h-0.5 rounded-full bg-gold" />
        Traditional Therapy
      </div>
    </motion.div>
  )
}

// ─── Blog Card ────────────────────────────────────────────────────────────────
interface BlogCardProps {
  title: string
  excerpt: string
  category: string
  date: string
  readTime: string
  emoji?: string
}

export function BlogCard({ title, excerpt, category, date, readTime, emoji = '🌿' }: BlogCardProps) {
  return (
    <motion.div
      variants={cardHover}
      initial="rest"
      whileHover="hover"
      animate="rest"
      className="group rounded-3xl bg-card overflow-hidden cursor-pointer shadow-soft border border-primary/10"
    >
      {/* Image placeholder */}
      <div className="h-44 flex items-center justify-center text-6xl relative overflow-hidden bg-primary/5">
        <span className="group-hover:scale-110 transition-transform duration-500">{emoji}</span>
        <div className="absolute top-4 left-4">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
            {category}
          </span>
        </div>
      </div>

      <div className="p-6">
        <div className="flex items-center gap-3 text-xs mb-3 text-muted-foreground">
          <span>{date}</span>
          <span>·</span>
          <span>{readTime} read</span>
        </div>

        <h4 className="font-semibold text-base mb-2 group-hover:text-primary transition-colors font-[family-name:var(--font-display)] text-foreground leading-[1.4]">
          {title}
        </h4>

        <p className="text-sm leading-relaxed text-muted-foreground">
          {excerpt}
        </p>

        <div className="mt-4 flex items-center gap-2 text-sm font-medium text-primary">
          Read More
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M5 12h14M12 5l7 7-7 7" />
          </svg>
        </div>
      </div>
    </motion.div>
  )
}

// ─── Glass Info Card ──────────────────────────────────────────────────────────
export function GlassCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`glass rounded-3xl p-6 ${className}`}>
      {children}
    </div>
  )
}

// ─── Feature Card (Why Maitri) ────────────────────────────────────────────────
interface FeatureCardProps {
  icon: string
  title: string
  desc: string
}

export function FeatureCard({ icon, title, desc }: FeatureCardProps) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ 
        y: -6, 
        scale: 1.01,
        boxShadow: '0 16px 32px rgba(15,118,110,0.10)',
        borderColor: 'rgba(20, 184, 166, 0.3)',
        transition: { type: 'spring', stiffness: 300, damping: 20 }
      }}
      className="group relative rounded-2xl sm:rounded-3xl p-5 sm:p-6 lg:p-7 bg-card border border-primary/10 transition-colors duration-300 overflow-hidden shadow-soft cursor-default"
    >
      {/* Dynamic Background Glow on Hover */}
      <div className="absolute -right-16 -bottom-16 w-32 h-32 rounded-full bg-teal-500/5 group-hover:bg-teal-500/10 group-hover:scale-150 transition-all duration-700 ease-out" />
      
      {/* Icon Container with custom hover animation */}
      <div className="mb-4 sm:mb-5 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-xl sm:rounded-2xl text-2xl sm:text-3xl bg-primary/5 text-primary border border-primary/10 group-hover:bg-gradient-to-tr group-hover:from-teal-500 group-hover:to-[#C8A14D] group-hover:text-white group-hover:border-transparent group-hover:shadow-lg group-hover:rotate-6 transition-all duration-500">
        {icon}
      </div>
      
      {/* Title */}
      <h3 className="text-sm sm:text-base font-semibold mb-1.5 text-slate-800 dark:text-slate-100 group-hover:text-primary transition-colors duration-300">
        {title}
      </h3>
      
      {/* Description */}
      <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground group-hover:text-foreground/90 transition-colors duration-300">
        {desc}
      </p>
    </motion.div>
  )
}

// ─── Stagger Wrapper ──────────────────────────────────────────────────────────
export function StaggerGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOpts}
      className={className}
    >
      {children}
    </motion.div>
  )
}
