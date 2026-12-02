import { Section, PageHero, CTASection } from '../../design-system/Layout'
import { SEO } from '../../components/SEO'
import { hospitalInfo } from '../../design-system/tokens'
import { Link } from 'react-router-dom'
import { ShieldCheck, Lock, FileText, Users, Phone } from 'lucide-react'

const sections = [
  {
    id: 'collection',
    icon: FileText,
    title: '1. Information Collection',
    body: 'We collect personal details such as your full name, date of birth, age, gender, contact number, email address, and clinical/medical history when you register at our OPD/IPD desk or book a consultation through our hospital portal.',
  },
  {
    id: 'usage',
    icon: ShieldCheck,
    title: '2. Use of Information',
    body: 'Your clinical information is used strictly to provide authentic Ayurvedic consultations, maintain longitudinal digital health records (UHID, prescriptions, lab investigations), process hospital bills, and coordinate personalized Panchakarma and Pathya-Apathya therapies.',
  },
  {
    id: 'security',
    icon: Lock,
    title: '3. Data Security & Access Controls',
    body: 'We enforce role-based access control, encrypted transport, and audited clinical record handling so sensitive diagnosis notes, lab results, and inpatient charts remain protected against unauthorized disclosure.',
  },
  {
    id: 'sharing',
    icon: Users,
    title: '4. Sharing of Data',
    body: 'We do not sell, rent, or trade patient information with third-party marketing agencies. Records are accessible only to authorized hospital Vaidyas, nurses, pharmacists, and therapists directly involved in your care or when required by statutory health law.',
  },
]

export default function Privacy() {
  return (
    <>
      <SEO title="Privacy Policy" description="Learn how Maitri Ayurveda Hospital collects, safeguards, and uses your health information." />
      <PageHero
        title="Privacy Policy"
        subtitle="Your privacy is important to us. Learn how we protect and handle your medical records."
        tag="Security & Confidentiality"
      />
      <Section bg="white">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sidebar Summary & Quick Jump on Laptop */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-800/50 px-3 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Patient Data Protection
              </span>
              <h2 className="mt-3 text-lg font-bold text-foreground" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Quick Contents
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Applicable across Maitri Ayurveda OPD, IPD, Panchakarma Wing, and Digital Portal.
              </p>
            </div>

            <nav aria-label="Privacy policy sections" className="space-y-1.5 border-t border-border pt-4">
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

            <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs space-y-2">
              <p className="font-semibold text-foreground">Data &amp; Record Inquiries</p>
              <p className="text-muted-foreground leading-relaxed">
                Need a copy or correction of your clinical record? Contact our medical records desk.
              </p>
              <a href={`tel:${hospitalInfo.emergency}`} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
                <Phone className="h-3.5 w-3.5" /> {hospitalInfo.emergency}
              </a>
            </div>
          </aside>

          {/* Main Policy Cards */}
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
        title="Questions About Your Records?"
        subtitle="Reach our front desk or medical records administration for any privacy clarification."
      >
        <Link
          to="/contact"
          className="inline-flex items-center justify-center px-8 py-4 rounded-2xl font-semibold text-teal-900 bg-white hover:bg-teal-50 transition-colors shadow-lg"
        >
          Contact Administration
        </Link>
      </CTASection>
    </>
  )
}
