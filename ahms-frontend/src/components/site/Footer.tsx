import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import { scrollToTop } from '@/lib/smoothScroll'
import { hospitalInfo } from '@/design-system/tokens'
import { ArrowUp, Phone, Clock, MapPin, Mail, CheckCircle2 } from 'lucide-react'
import maitriLogo from '@/assets/maitri-logo.png'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

function FacebookIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z" /></svg>
}
function InstagramIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
}

const socialLinks = [
  { Icon: FacebookIcon, href: hospitalInfo.facebook, label: 'Maitri College on Facebook' },
  { Icon: InstagramIcon, href: hospitalInfo.instagram, label: 'Maitri College on Instagram (@mcpdurg)' },
]



const groups = [
  {
    title: 'Hospital',
    links: [
      { to: '/about', label: 'About Us' },
      { to: '/facilities', label: 'Facilities' },
      { to: '/research', label: 'Research & Education' },
      { to: '/careers', label: 'Careers' },
      { to: '/gallery', label: 'Campus Gallery' },
    ],
  },
  {
    title: 'Care & Specialties',
    links: [
      { to: '/departments', label: 'Departments' },
      { to: '/doctors', label: 'Find a Doctor' },
      { to: '/treatments', label: 'Treatments' },
      { to: '/panchakarma', label: 'Panchakarma' },
      { to: '/blog', label: 'Health Articles' },
    ],
  },
  {
    title: 'Patients & Visit',
    links: [
      { to: '/appointment', label: 'Book Appointment' },
      { to: '/portal/login', label: 'Patient Portal' },
      { to: '/faq', label: 'FAQ' },
      { to: '/contact', label: 'Contact & Directions' },
    ],
  },
] as const

export function Footer() {
  const [portalEnabled, setPortalEnabled] = useState(true)
  const [appointmentsEnabled, setAppointmentsEnabled] = useState(true)
  const [subscribed, setSubscribed] = useState(false)
  useEffect(() => {
    let cancelled = false
    api.get<{ data: { pages: Record<string, boolean> } }>('/page-settings/enabled')
      .then((res) => {
        if (!cancelled) {
          setPortalEnabled(res.data.data?.pages?.patient_portal !== false)
          setAppointmentsEnabled(res.data.data?.pages?.online_booking !== false)
        }
      })
      .catch(() => { if (!cancelled) { setPortalEnabled(true); setAppointmentsEnabled(true) } })
    return () => { cancelled = true }
  }, [])

  return (
    <footer className="bg-[#071E18] text-slate-300 dark:bg-[#051410] relative mt-0 overflow-hidden">
      <svg
        aria-hidden
        viewBox="0 0 1440 80"
        className="text-background block w-full h-8 sm:h-12 md:h-14 -mt-px"
        preserveAspectRatio="none"
      >
        <path
          fill="currentColor"
          d="M0,44 C260,84 520,4 760,28 C1020,52 1240,84 1440,48 L1440,0 L0,0 Z"
        />
      </svg>

      <div className="container-page pt-6 pb-10 sm:pt-8 sm:pb-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1.15fr] gap-8 lg:gap-10">
          {/* Brand */}
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <img
                src={maitriLogo}
                alt="Maitri Ayurveda Logo"
                className="h-11 w-11 object-contain shrink-0 drop-shadow-xs"
              />
              <div>
                <span className="text-white font-[family-name:var(--font-display)] text-xl font-semibold block leading-tight">
                  Maitri Ayurveda
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300/80">
                  Healing Through Nature
                </span>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300/90">
              A NABH-accredited Ayurvedic hospital blending 5,000-year-old classical medicine with
              modern diagnostics, research and hospitality.
            </p>
            {subscribed ? (
              <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/60 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Thank you for subscribing to our health letters.</span>
              </div>
            ) : (
              <form
                className="mt-5 flex max-w-sm items-stretch"
                onSubmit={(e) => {
                  e.preventDefault()
                  ;(e.currentTarget as HTMLFormElement).reset()
                  setSubscribed(true)
                }}
              >
                <Input
                  type="email"
                  required
                  aria-label="Email for health letters"
                  placeholder="Email for health letters"
                  className="h-10 border-white/20 text-white placeholder:text-slate-400 bg-white/5 rounded-r-none focus-visible:z-10"
                />
                <Button type="submit" variant="secondary" className="h-10 shrink-0 rounded-l-none px-4 font-semibold">
                  Join
                </Button>
              </form>
            )}
            <div className="mt-5 flex gap-3">
              {socialLinks.map(({ Icon, href, label }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  title={label}
                  className="border-white/20 text-slate-200 hover:bg-white/10 hover:border-emerald-400/50 hover:text-emerald-300 grid h-11 w-11 sm:h-9 sm:w-9 place-items-center rounded-full border transition-colors"
                >
                  <Icon />
                </a>
              ))}
            </div>
          </div>

          {/* Link Groups */}
          {groups.map((g, gi) => (
            <div key={g.title} className="min-w-0">
              <h3 className="text-white text-xs sm:text-sm font-semibold tracking-[0.16em] uppercase">
                {g.title}
              </h3>
              <ul className="mt-4 space-y-1 sm:space-y-2.5 text-sm">
                {g.links
                  .filter((l) => (l.to !== '/portal/login' || portalEnabled) && (l.to !== '/appointment' || appointmentsEnabled))
                  .map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="inline-block py-1.5 sm:py-0 text-slate-300/90 hover:text-emerald-300 transition-colors">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
              {gi === 2 && (
                <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs space-y-2 text-slate-300">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">{hospitalInfo.address}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>OPD: {hospitalInfo.opdHours}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <a href={`tel:${hospitalInfo.emergency}`} className="font-semibold text-white hover:text-emerald-300 transition-colors">
                      {hospitalInfo.emergency}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <a href={`mailto:${hospitalInfo.email}`} className="text-slate-200 hover:text-emerald-300 transition-colors">
                      {hospitalInfo.email}
                    </a>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Bottom Bar */}
        <div className="border-white/15 mt-10 flex flex-col gap-4 border-t pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Maitri Ayurveda Hospital. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <Link to="/privacy" className="inline-flex items-center py-2 sm:py-0 hover:text-emerald-300 transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="inline-flex items-center py-2 sm:py-0 hover:text-emerald-300 transition-colors">
              Terms &amp; Conditions
            </Link>
            <button
              onClick={() => scrollToTop(false)}
              className="hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" /> Back to top
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
