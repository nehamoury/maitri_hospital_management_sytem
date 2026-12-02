import { PageHero, Section, FeatureCards, CTASection } from '../../design-system/Layout'
import { SEO } from '../../components/SEO'
import { hospitalInfo } from '../../design-system/tokens'
import { Link } from 'react-router-dom'
import { Briefcase, GraduationCap, HeartHandshake, Stethoscope, ArrowRight, Mail, MapPin, Clock } from 'lucide-react'

const openings = [
  {
    role: 'Ayurvedic Physician (BAMS / MD Ayu)',
    dept: 'Kayachikitsa & Panchakarma',
    type: 'Full Time',
    experience: '2+ Years Clinical Experience',
    summary: 'Lead OPD consultations, Prakriti & Nadi assessments, and personalized IPD treatment planning alongside senior Vaidyas.',
  },
  {
    role: 'Certified Panchakarma Therapist',
    dept: 'Panchakarma Wing',
    type: 'Full Time',
    experience: '1+ Year Therapy Experience',
    summary: 'Administer classical Abhyanga, Shirodhara, Swedana, and Basti protocols with strict hygiene and patient care standards.',
  },
  {
    role: 'Ayurvedic Staff Nurse (IPD & Triage)',
    dept: 'Inpatient Nursing',
    type: 'Rotational Shifts',
    experience: 'GNM / B.Sc Nursing / Ayush Nursing',
    summary: 'Coordinate bedside vitals monitoring, MAR medication schedules, Pathya-Apathya diet compliance, and ward care.',
  },
  {
    role: 'Clinical Research Associate',
    dept: 'Research & Documentation Wing',
    type: 'Full Time / Fellowship',
    experience: 'MD (Ayu) / M.Sc Life Sciences',
    summary: 'Document longitudinal outcomes, support classical Samhita literature reviews, and prepare peer-reviewed clinical studies.',
  },
]

const culturePerks = [
  {
    title: 'Classical Shastra Mentorship',
    description: 'Practice alongside experienced MD/PhD Vaidyas combining classical Chikitsa texts with modern clinical diagnostics.',
    icon: <GraduationCap className="w-5 h-5" />,
  },
  {
    title: 'Teaching Hospital Campus',
    description: 'Continuous CME workshops, interdisciplinary case conferences, and herbal pharmacognosy research collaboration.',
    icon: <Stethoscope className="w-5 h-5" />,
  },
  {
    title: 'Supportive Care Environment',
    description: 'Structured shifts, balanced workload across a 220-bed campus, and long-term career progression.',
    icon: <HeartHandshake className="w-5 h-5" />,
  },
]

export default function Careers() {
  return (
    <>
      <SEO
        title="Careers | Join Maitri Ayurveda"
        description="Explore clinical, therapy, nursing, and research career opportunities at Maitri Ayurveda Hospital."
      />

      <PageHero
        tag="Careers & Fellowships"
        title="Heal With Purpose & Classical Wisdom"
        subtitle="Join our team of Vaidyas, therapists, nurses, and researchers building patient-centered Ayurvedic healthcare."
      />

      <Section bg="ivory">
        <div className="text-center mb-10 sm:mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Why Work With Maitri Ayurveda
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto text-sm sm:text-base">
            We nurture dedicated healthcare professionals who care deeply about clinical precision and holistic healing.
          </p>
        </div>
        <FeatureCards features={culturePerks} />
      </Section>

      <Section bg="white">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24 rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary">Open Positions</p>
              <h2 className="mt-1.5 text-xl sm:text-2xl font-bold text-foreground" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Current Opportunities
              </h2>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                Send your CV or walk in to meet our Medical Superintendent’s office with your academic &amp; council registration documents.
              </p>
            </div>

            <div className="space-y-3 pt-2 border-t border-border text-xs text-muted-foreground">
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>{hospitalInfo.address}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <span>Interviews: Mon – Sat, {hospitalInfo.opdHours}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-primary shrink-0" />
                <a href={`mailto:${hospitalInfo.email}`} className="font-medium text-primary hover:underline break-all">
                  {hospitalInfo.email}
                </a>
              </div>
            </div>

            <Link
              to="/contact"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Submit Inquiry / Apply <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            {openings.map((job) => (
              <div
                key={job.role}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 dark:bg-teal-950/60 px-3 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                      <Briefcase className="h-3 w-3" /> {job.type}
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">{job.dept}</span>
                  </div>
                  <h3 className="text-lg font-bold text-foreground">{job.role}</h3>
                  <p className="mt-1 text-xs font-semibold text-primary">{job.experience}</p>
                  <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{job.summary}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-border">
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                  >
                    Apply via Front Desk / Email <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <CTASection
        title="Don't See Your Role Listed?"
        subtitle="We always welcome passionate Vaidyas, therapists, pharmacists, and hospital staff."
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
