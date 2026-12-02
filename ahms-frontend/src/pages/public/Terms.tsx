import { Section, PageHero, CTASection } from '../../design-system/Layout'
import { SEO } from '../../components/SEO'
import { Link } from 'react-router-dom'
import { Scale, Stethoscope, CalendarClock, ShieldAlert, ArrowRight } from 'lucide-react'

const sections = [
  {
    id: 'acceptance',
    icon: Scale,
    title: '1. Acceptance of Terms',
    body: 'By accessing and using the Maitri Ayurveda Hospital website or patient portal, you agree to be bound by these Terms & Conditions. If you do not agree with any part of these terms, please refrain from using online services.',
  },
  {
    id: 'disclaimer',
    icon: ShieldAlert,
    title: '2. Medical Disclaimer',
    body: 'Educational content, articles, therapy overviews, and dosage information published on this site are informational only and do not replace an in-person clinical evaluation by a qualified Ayurvedic physician (Vaidya) or emergency care team.',
  },
  {
    id: 'consultations',
    icon: CalendarClock,
    title: '3. Appointments & Consultations',
    body: 'OPD consultations, therapy slots, and inpatient admissions remain subject to physician availability and clinical triage. If a doctor is called for urgent ward or academic duty, appointments may be rescheduled with advance notice.',
  },
  {
    id: 'privacy',
    icon: Stethoscope,
    title: '4. Confidentiality & Patient Privacy',
    body: 'All registration details, diagnostic investigations, and treatment plans submitted through our hospital are governed by our Privacy Policy and clinical confidentiality guidelines.',
  },
]

export default function Terms() {
  return (
    <>
      <SEO title="Terms & Conditions" description="Read the service terms, clinical consultation guidelines, and policies for Maitri Ayurveda Hospital." />
      <PageHero
        title="Terms & Conditions"
        subtitle="Please review our clinical consultation guidelines and service terms before using our portal."
        tag="Legal & Compliance"
      />
      <Section bg="white">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/50 px-3 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <Scale className="h-3.5 w-3.5" /> Service Guidelines
              </span>
              <h2 className="mt-3 text-lg font-bold text-foreground" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Terms Overview
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Governing online inquiries, OPD scheduling, and patient information usage.
              </p>
            </div>

            <nav aria-label="Terms sections" className="space-y-1.5 border-t border-border pt-4">
              {sections.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="block rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted/60 hover:text-primary transition-colors"
                >
                  {s.title}
                </a>
              ))}
            </nav>

            <div className="pt-2 border-t border-border">
              <Link to="/privacy" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                Read Privacy Policy <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>

          <div className="lg:col-span-8 space-y-5">
            {sections.map((s) => {
              const Icon = s.icon
              return (
                <article
                  key={s.id}
                  id={s.id}
                  className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-primary border border-teal-200/60 dark:border-teal-800/50">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-bold text-foreground">{s.title}</h2>
                      <p className="mt-2.5 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                        {s.body}
                      </p>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </Section>

      <CTASection
        title="Need Clinical Assistance?"
        subtitle="Visit our hospital reception or contact us for guidance before your visit."
      >
        <Link
          to="/contact"
          className="inline-flex items-center justify-center px-8 py-4 rounded-2xl font-semibold text-teal-900 bg-white hover:bg-teal-50 transition-colors shadow-lg"
        >
          Contact Front Desk
        </Link>
      </CTASection>
    </>
  )
}
