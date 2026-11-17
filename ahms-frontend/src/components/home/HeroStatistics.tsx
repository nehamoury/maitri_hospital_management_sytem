import { motion, useInView } from 'framer-motion'
import { useRef, useEffect, useState } from 'react'

const statsData = [
  { value: 42, suffix: '+', label: 'Years' },
  { value: 120, suffix: 'K', label: 'Patients' },
  { value: 80, suffix: '+', label: 'Specialists' },
  { value: 96, suffix: '%', label: 'Satisfaction' },
]

function AnimatedNumber({ value }: { value: number }) {
  const [count, setCount] = useState(0)
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-100px" })

  useEffect(() => {
    if (isInView) {
      let start = 0
      const duration = 1400 // ms matching Lovable's 1400 duration
      const tick = (t: number) => {
        if (!start) start = t
        const p = Math.min((t - start) / duration, 1)
        setCount(Math.round(value * (1 - Math.pow(1 - p, 3))))
        if (p < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
  }, [value, isInView])

  return <span ref={ref}>{count}</span>
}

interface HeroStatisticsProps {
  className?: string
  variant?: 'default' | 'dark'
}

export function HeroStatistics({ className = '', variant = 'dark' }: HeroStatisticsProps) {
  const isDark = variant === 'dark'

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.4, duration: 0.6 }}
      className={
        className ||
        (isDark
          ? 'w-full rounded-2xl bg-black/45 backdrop-blur-xl border border-white/15 px-4 sm:px-5 py-2.5 sm:py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'glass-panel w-full rounded-3xl p-6 md:p-8 grid grid-cols-2 gap-6 md:grid-cols-4 text-left')
      }
    >
      {statsData.map((stat, i) => (
        <div 
          key={i} 
          className={`flex flex-col items-start justify-center min-w-0 ${
            isDark && i < statsData.length - 1 ? 'sm:border-r sm:border-white/10 sm:pr-3' : ''
          }`}
        >
          <p 
            className={
              isDark
                ? 'text-white font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold tracking-tight leading-none'
                : 'text-primary font-[family-name:var(--font-display)] text-3xl font-semibold md:text-4xl'
            }
          >
            <AnimatedNumber value={stat.value} />
            <span className={isDark ? 'text-[#14B8A6] ml-0.5' : ''}>{stat.suffix}</span>
          </p>
          <p 
            className={
              isDark
                ? 'text-white/65 mt-1 text-[10px] tracking-wider uppercase font-medium truncate w-full'
                : 'text-muted-foreground mt-1 text-xs tracking-wide uppercase truncate w-full'
            }
          >
            {stat.label}
          </p>
        </div>
      ))}
    </motion.div>
  )
}
