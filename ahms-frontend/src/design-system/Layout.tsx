import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { fadeUp, staggerContainer, viewportOpts } from './animations'
import { cn } from '../lib/utils'

// ─── Section Container ────────────────────────────────────────────────────────
interface SectionProps {
  children: ReactNode
  className?: string
  id?: string
  bg?: 'white' | 'ivory' | 'green' | 'dark' | 'transparent'
}

const bgStyles: Record<string, string> = {
  white:       'bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/40',
  ivory:       'bg-slate-50/50 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800/40',
  green:       'bg-teal-900/10 dark:bg-teal-950/20 border-y border-teal-800/10 dark:border-teal-950/40',
  dark:        'bg-slate-950/90 dark:bg-slate-950/95 border-b border-border/40',
  transparent: '',
}

export function Section({ children, className = '', id, bg = 'transparent' }: SectionProps) {
  return (
    <section id={id} className={cn('rd-section py-8 sm:py-10 md:py-12 lg:py-16', bgStyles[bg], className)}>
      <div className="rd-container mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8">
        {children}
      </div>
    </section>
  )
}

export function SectionNarrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`mx-auto max-w-3xl px-3.5 sm:px-4 ${className}`}>
      {children}
    </div>
  )
}

// ─── Section Title ────────────────────────────────────────────────────────────
interface SectionTitleProps {
  tag?: string
  title: string
  subtitle?: string
  center?: boolean
  light?: boolean
}

export function SectionTitle({ tag, title, subtitle, center = true, light = false }: SectionTitleProps) {
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={viewportOpts}
      className={`mb-6 sm:mb-8 md:mb-10 ${center ? 'text-center' : ''}`}
    >
      {tag && (
        <div className={`inline-flex items-center gap-2 mb-2 sm:mb-3`}>
          <div className="w-5 sm:w-6 h-px" style={{ background: '#C8A14D' }} />
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-widest"
            style={{ color: '#C8A14D', letterSpacing: '0.2em' }}>
            {tag}
          </span>
          <div className="w-5 sm:w-6 h-px" style={{ background: '#C8A14D' }} />
        </div>
      )}
      <h2
        className={`rd-h2 text-xl sm:text-2xl md:text-3xl lg:text-[2.15rem] font-bold mb-2 sm:mb-3 tracking-tight ${light ? 'text-white' : 'text-slate-900 dark:text-white'}`}
        style={{
          fontFamily: "'Poppins', sans-serif",
          lineHeight: '1.25',
        }}
      >
        {title}
      </h2>
      {subtitle && (
        <p className={`text-xs sm:text-sm md:text-[15px] max-w-2xl mx-auto leading-relaxed ${light ? 'text-white/75' : 'text-slate-600 dark:text-slate-400'}`}>
          {subtitle}
        </p>
      )}
      {center && (
        <div className="mt-3.5 sm:mt-4 section-divider" />
      )}
    </motion.div>
  )
}

// ─── Page Hero ────────────────────────────────────────────────────────────────
interface PageHeroProps {
  title: string
  subtitle?: string
  tag?: string
  bgImage?: string
}

export function PageHero({ title, subtitle, tag, bgImage }: PageHeroProps) {
  return (
    <div className="relative overflow-hidden flex flex-col justify-center min-h-[280px] sm:min-h-[350px] md:min-h-[440px] pt-24 pb-12 sm:pt-28 sm:pb-16 md:pt-32 md:pb-20">
      <div
        className="absolute inset-0"
        style={{
          background: bgImage
            ? `linear-gradient(to bottom, rgba(15, 23, 42, 0.4), rgba(15, 118, 110, 0.8)), url("${bgImage}") center/cover no-repeat`
            : 'linear-gradient(135deg, #0F172A 0%, #0F766E 60%, #14B8A6 100%)',
        }}
      />
      
      {/* Background pattern */}
      <div className="absolute inset-0 opacity-5"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }} />

      {/* Decorative circles */}
      <div className="absolute -right-24 -top-24 w-72 sm:w-96 h-72 sm:h-96 rounded-full opacity-10 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #C8A14D, transparent)' }} />
      <div className="absolute -left-12 bottom-0 w-48 sm:w-64 h-48 sm:h-64 rounded-full opacity-8 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #14B8A6, transparent)' }} />

      <div className="relative mx-auto max-w-[96%] px-4 sm:px-6 lg:px-8 text-center w-full">

        {tag && (
          <div className="inline-flex items-center gap-2 mb-3 sm:mb-4">
            <div className="w-6 sm:w-8 h-px" style={{ background: '#C8A14D' }} />
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest" style={{ color: '#C8A14D' }}>
              {tag}
            </span>
            <div className="w-6 sm:w-8 h-px" style={{ background: '#C8A14D' }} />
          </div>
        )}

        <motion.h1
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="rd-h1 text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-bold mb-4 sm:mb-6 flex flex-wrap justify-center gap-x-3 sm:gap-x-4 gap-y-1 sm:gap-y-2 drop-shadow-lg"
          style={{ fontFamily: "'Poppins', sans-serif" }}
        >
          {title.split(' ').map((word, i) => (
            <motion.span
              key={i}
              variants={fadeUp}
              style={{
                background: 'linear-gradient(135deg, #ffffff 0%, #d1fae5 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: '#ffffff', // fallback
              }}
            >
              {word}
            </motion.span>
          ))}
        </motion.h1>

        {subtitle && (
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="text-sm sm:text-base md:text-xl max-w-3xl mx-auto leading-relaxed px-2"
            style={{ color: 'rgba(255,255,255,0.9)', textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          >
            {subtitle}
          </motion.p>
        )}
      </div>
    </div>
  )
}

// ─── Info Section ──────────────────────────────────────────────────────────────
interface InfoSectionProps {
  title: string
  subtitle?: string
  content: ReactNode
  imageSrc?: string
  reverse?: boolean
}

export function InfoSection({ title, subtitle, content, imageSrc, reverse = false }: InfoSectionProps) {
  return (
    <Section>
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-12 items-center overflow-x-clip ${reverse ? 'lg:flex-row-reverse' : ''}`}>
        <motion.div
          initial={{ opacity: 0, x: reverse ? 30 : -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={viewportOpts}
          className={reverse ? 'lg:order-2' : 'lg:order-1'}
        >
          <SectionTitle title={title} subtitle={subtitle} center={false} />
          <div className="prose prose-lg text-slate-600 dark:text-slate-300 prose-p:leading-relaxed max-w-none">
            {content}
          </div>
        </motion.div>
        
        {imageSrc && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={viewportOpts}
            className={reverse ? 'lg:order-1' : 'lg:order-2'}
          >
            <div className="relative rounded-3xl overflow-hidden aspect-[4/3] shadow-lg">
              <img src={imageSrc} alt={title} className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-[6px] border-white/10 rounded-3xl pointer-events-none" />
            </div>
          </motion.div>
        )}
      </div>
    </Section>
  )
}

// ─── Feature Cards ────────────────────────────────────────────────────────────
interface FeatureCardProps {
  title: string
  description: string
  icon?: React.ReactNode
}

export function FeatureCards({ features }: { features: FeatureCardProps[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-12">
      {features.map((feature, i) => (
        <motion.div
          key={feature.title}
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          transition={{ delay: i * 0.1 }}
          className="bg-white dark:bg-card p-8 sm:p-10 rounded-[2rem] shadow-sm border border-slate-100/60 dark:border-border hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group"
        >
          {feature.icon && (
            <div className="text-xl mb-6 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 w-12 h-12 rounded-full flex items-center justify-center">
              {feature.icon}
            </div>
          )}
          <h3 className="text-lg font-bold text-slate-900 dark:text-foreground mb-2.5 tracking-tight" style={{ fontFamily: "'Poppins', sans-serif" }}>
            {feature.title}
          </h3>
          <p className="text-[15px] text-slate-500 dark:text-muted-foreground leading-relaxed">
            {feature.description}
          </p>
        </motion.div>
      ))}
    </div>
  )
}

// ─── CTA Section ──────────────────────────────────────────────────────────────
interface CTASectionProps {
  title: string
  subtitle?: string
  children: ReactNode
}

export function CTASection({ title, subtitle, children }: CTASectionProps) {
  return (
    <section className="py-10 sm:py-14 md:py-20 relative overflow-hidden bg-gradient-to-br from-teal-800 to-teal-950 text-white my-8 sm:my-12 md:my-16 mx-3.5 sm:mx-6 md:mx-8 lg:mx-auto max-w-5xl rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] shadow-2xl border border-teal-700/50">
      {/* Decorations */}
      <div className="absolute inset-0 opacity-10"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.5) 1px, transparent 0)',
          backgroundSize: '24px 24px',
        }} />
      <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full opacity-10 blur-3xl bg-white pointer-events-none" />
      <div className="absolute -left-10 -bottom-20 w-72 h-72 rounded-full opacity-30 blur-3xl bg-teal-600 pointer-events-none" />

      <div className="relative mx-auto max-w-3xl px-4 sm:px-6 text-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
        >
          <motion.p variants={fadeUp} className="text-xs md:text-sm font-bold uppercase tracking-[0.2em] mb-3 sm:mb-4 text-teal-200/90">
            Begin Your Healing Journey
          </motion.p>
          <motion.h2 variants={fadeUp}
            className="text-2xl sm:text-3xl md:text-4xl font-bold mb-3 sm:mb-5 leading-tight text-white"
            style={{ fontFamily: "'Outfit', sans-serif" }}>
            {title}
          </motion.h2>
          {subtitle && (
            <motion.p variants={fadeUp} className="text-sm sm:text-base md:text-lg mb-6 sm:mb-10 text-teal-100/80 max-w-xl mx-auto font-medium">
              {subtitle}
            </motion.p>
          )}
          <motion.div variants={fadeUp} className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 sm:gap-4 w-full">
            {children}
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ message, icon = '🌿' }: { message: string; icon?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-20 text-center"
    >
      <div className="text-5xl mb-4">{icon}</div>
      <p className="text-base" style={{ color: '#64748B' }}>{message}</p>
    </motion.div>
  )
}

// ─── Full Page Spinner ────────────────────────────────────────────────────────
export function FullSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24">
      <div className="relative h-12 w-12 mb-4">
        <div className="absolute inset-0 rounded-full border-4 border-t-[#0F766E] border-[#E2E8F0] animate-spin" />
        <div className="absolute inset-2 rounded-full border-2 border-t-[#C8A14D] border-transparent animate-spin"
          style={{ animationDuration: '0.6s', animationDirection: 'reverse' }} />
      </div>
      <p className="text-sm font-medium" style={{ color: '#64748B' }}>{label}</p>
    </div>
  )
}

// ─── Badge ────────────────────────────────────────────────────────────────────
type BadgeColor = 'green' | 'gold' | 'red' | 'blue' | 'gray'
const badgeStyles: Record<BadgeColor, React.CSSProperties> = {
  green: { background: 'rgba(15,118,110,0.10)', color: '#0F766E' },
  gold:  { background: 'rgba(200,161,77,0.12)',  color: '#C8A14D' },
  red:   { background: 'rgba(220,38,38,0.08)',   color: '#DC2626' },
  blue:  { background: 'rgba(59,130,246,0.08)',  color: '#3B82F6' },
  gray:  { background: 'rgba(100,116,139,0.08)', color: '#64748B' },
}

export function Badge({ children, color = 'green' }: { children: ReactNode; color?: BadgeColor }) {
  return (
    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold"
      style={badgeStyles[color]}>
      {children}
    </span>
  )
}

// ─── Divider ──────────────────────────────────────────────────────────────────
export function GoldDivider() {
  return (
    <div className="flex items-center gap-3 my-8">
      <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, transparent, #C8A14D)' }} />
      <span className="text-xl">🌿</span>
      <div className="flex-1 h-px" style={{ background: 'linear-gradient(90deg, #C8A14D, transparent)' }} />
    </div>
  )
}
