import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { fadeUp, viewportOpts } from '../../design-system/animations'
import panchakarmaImg from '../../assets/images/panchakarma.jpg'
import { Section } from '../../design-system/Layout'

export function PanchakarmaSection() {
  return (
    <Section bg="ivory" className="relative overflow-hidden py-8 sm:py-10 md:py-12 lg:py-14">
      <div className="flex flex-col lg:flex-row items-center gap-8 lg:gap-14">
        
        {/* Left Image */}
        <motion.div 
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          className="w-full lg:w-1/2 relative group"
        >
          <div className="overflow-hidden rounded-2xl sm:rounded-3xl lg:rounded-[32px] shadow-[0_16px_32px_rgba(15,118,110,0.12)] aspect-[4/3] lg:aspect-[4/3.5] w-full relative z-10">
            <img 
              src={panchakarmaImg} 
              alt="Panchakarma Treatment" 
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          </div>
          {/* Decorative backdrop */}
          <div className="absolute -left-2 -bottom-2 sm:-left-3 sm:-bottom-3 lg:-left-4 lg:-bottom-4 w-full h-full rounded-2xl sm:rounded-3xl lg:rounded-[32px] border-2 border-teal-700/20 dark:border-teal-500/20 z-0 transition-transform duration-500 group-hover:translate-x-1.5 group-hover:translate-y-1.5" />
        </motion.div>

        {/* Right Content */}
        <motion.div 
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOpts}
          className="w-full lg:w-1/2"
        >
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-teal-700 dark:text-teal-400 mb-2 sm:mb-2.5">
            Signature Programme
          </div>
          
          <h2 className="text-xl sm:text-2xl md:text-[1.65rem] lg:text-[1.85rem] xl:text-[2.1rem] font-bold text-slate-900 dark:text-white mb-3 sm:mb-4 leading-snug tracking-tight sm:whitespace-nowrap" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Panchakarma, supervised end to end
          </h2>
          
          <p className="text-xs sm:text-sm md:text-[15px] text-muted-foreground mb-4 sm:mb-6 leading-relaxed max-w-xl">
            A physician-designed 7 to 28 day detox pathway with daily assessment, in-house pharmacy support and residential suites overlooking the herb garden.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6 sm:mb-8">
            {[
              'Physician-led daily rounds',
              'Classical herbal formulations',
              'Residential suites',
              'Diet & yoga integration'
            ].map((feature, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <div className="mt-0.5 flex-shrink-0 text-teal-700 dark:text-teal-400">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                    <polyline points="22 4 12 14.01 9 11.01"></polyline>
                  </svg>
                </div>
                <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">{feature}</span>
              </div>
            ))}
          </div>

          <Link
            to="/panchakarma"
            className="inline-flex items-center justify-center rounded-full bg-teal-700 hover:bg-teal-650 px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white shadow-md shadow-teal-700/20 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 w-full sm:w-auto text-center"
          >
            Explore Panchakarma
          </Link>
        </motion.div>

      </div>
    </Section>
  )
}
