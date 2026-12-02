import { useState } from 'react'
import { Section, PageHero, CTASection } from '../../design-system/Layout'
import { SEO } from '../../components/SEO'
import { hospitalInfo } from '../../design-system/tokens'
import { Link } from 'react-router-dom'
import { ChevronDown, Search, Phone, Clock, HelpCircle, ArrowRight } from 'lucide-react'

const faqs = [
  {
    q: 'What should I expect during my first Ayurvedic consultation?',
    category: 'Consultation',
    a: 'Our physician will assess your Prakriti (body constitution), ask about dietary habits, examine your pulse (Nadi Pariksha), and analyze current symptoms to build a personalized dietary, herbal, and therapy blueprint.',
  },
  {
    q: 'How does Panchakarma work?',
    category: 'Therapies',
    a: 'Panchakarma is a five-fold detoxification process consisting of preparatory oleation (Abhyanga), herbal steam (Swedana), calming warm-oil therapies (Shirodhara), and supervised cleansing (Vamana, Virechana, or Basti) to clear toxins and balance Doshas.',
  },
  {
    q: 'Are Ayurvedic medicines safe to take along with Allopathic treatments?',
    category: 'Medicines',
    a: 'Yes, in most cases they complement each other safely. Please bring your existing prescriptions and inform our doctor about all ongoing medications so we can coordinate dosing schedules and avoid herb-drug interactions.',
  },
  {
    q: 'What are the hospital OPD timings and location?',
    category: 'Visits & OPD',
    a: `Regular OPD consultations operate ${hospitalInfo.opdHours} at ${hospitalInfo.address}. Inpatient (IPD) care and emergency support remain staffed continuously.`,
  },
  {
    q: 'Do you provide prescribed Ayurvedic diet (Pathya-Apathya) for admitted patients?',
    category: 'IPD Care',
    a: 'Yes. Every inpatient receives a day-wise Pathya-Apathya dietary plan prescribed by their consultant and prepared fresh in our dedicated therapeutic kitchen wing.',
  },
  {
    q: 'Can I view my prescriptions, bills, and therapy progress?',
    category: 'Records',
    a: 'Patients receive printed and digital slips along with UHID tracking at reception. When online booking or portal modules are enabled, you can also access them directly online.',
  },
]

export default function FAQ() {
  const [query, setQuery] = useState('')
  const [openIdx, setOpenIdx] = useState<number | null>(0)

  const filtered = faqs.filter(
    (f) =>
      f.q.toLowerCase().includes(query.toLowerCase()) ||
      f.a.toLowerCase().includes(query.toLowerCase()) ||
      f.category.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <>
      <SEO title="Frequently Asked Questions" description="Answers to common questions about Maitri Ayurveda consultations, Panchakarma, OPD hours, and care." />
      <PageHero
        title="Frequently Asked Questions"
        subtitle="Find clear answers to common questions about our therapies, OPD visits, and treatments."
        tag="Help & Support"
      />
      <Section bg="white">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Support & Filter Panel on Laptop */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/50 px-3 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                <HelpCircle className="h-3.5 w-3.5" /> Patient Helpdesk
              </span>
              <h2 className="mt-3 text-lg font-bold text-foreground" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Search Questions
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Quickly find information about consultations, Panchakarma, IPD diet, and OPD visits.
              </p>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search FAQ topics..."
                aria-label="Search FAQ topics"
                className="w-full rounded-xl border border-border bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs space-y-2.5">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span>OPD Hours: {hospitalInfo.opdHours}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary shrink-0" />
                <a href={`tel:${hospitalInfo.emergency}`} className="font-semibold text-foreground hover:text-primary">
                  Helpline: {hospitalInfo.emergency}
                </a>
              </div>
            </div>

            <Link
              to="/contact"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Ask Our Desk Directly <ArrowRight className="h-4 w-4" />
            </Link>
          </aside>

          {/* Right Interactive FAQ Accordion */}
          <div className="lg:col-span-8 space-y-3.5">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-10 text-center">
                <p className="text-sm font-medium text-foreground">No matching questions found for "{query}"</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="mt-3 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Clear search filter
                </button>
              </div>
            ) : (
              filtered.map((f, i) => {
                const isOpen = openIdx === i
                return (
                  <div
                    key={f.q}
                    className="rounded-2xl border border-border bg-card shadow-xs transition-all overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIdx(isOpen ? null : i)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="text-primary font-extrabold text-base shrink-0">Q.</span>
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary block mb-1">
                            {f.category}
                          </span>
                          <h3 className="text-sm sm:text-base font-bold text-foreground">{f.q}</h3>
                        </div>
                      </div>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-primary' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-border/60 bg-muted/15 px-5 py-4 sm:px-6 pl-11 sm:pl-12">
                        <p className="text-sm text-muted-foreground leading-relaxed">{f.a}</p>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </Section>

      <CTASection
        title="Still Have Questions?"
        subtitle="Our medical counselors and front desk team are happy to assist you."
      >
        <Link
          to="/contact"
          className="inline-flex items-center justify-center px-8 py-4 rounded-2xl font-semibold text-teal-900 bg-white hover:bg-teal-50 transition-colors shadow-lg"
        >
          Contact Support
        </Link>
      </CTASection>
    </>
  )
}
