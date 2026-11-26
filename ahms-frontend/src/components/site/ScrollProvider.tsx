import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Lenis from 'lenis'
import { setLenis } from '@/lib/smoothScroll'

// Admin and auth screens manage their own scroll containers, so they keep
// native scrolling. Everything else (the public website + patient portal)
// gets smooth inertia scrolling.
const NATIVE_SCROLL_PATHS = [/^\/admin(\/|$)/, /^\/login(\/|$)/]

export function ScrollProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const smoothScrollEnabled = !NATIVE_SCROLL_PATHS.some((pattern) => pattern.test(pathname))

  useEffect(() => {
    if (!smoothScrollEnabled) return

    // Respect users who ask for less motion — Lenis stays out of the way and
    // the browser scrolls natively.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const lenis = new Lenis({
      // Lenis owns the animation loop (`autoRaf`) so nothing else needs to
      // call `raf()` — a second loop makes the page scroll at double speed.
      autoRaf: true,
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
      anchors: true,
      stopInertiaOnNavigate: true,
    })

    setLenis(lenis)

    return () => {
      lenis.destroy()
      setLenis(null)
    }
  }, [smoothScrollEnabled])

  return <>{children}</>
}
