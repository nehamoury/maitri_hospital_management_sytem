import type Lenis from 'lenis'

/**
 * Shared access to the single Lenis instance that drives smooth scrolling on
 * the public website. Admin screens keep native scrolling, so every helper
 * here falls back to `window.scrollTo` when Lenis is not running.
 */

type LenisListener = (lenis: Lenis) => void

let activeLenis: Lenis | null = null
const listeners = new Set<LenisListener>()

declare global {
  interface Window {
    __lenis?: Lenis | null
  }
}

export function getLenis(): Lenis | null {
  return activeLenis
}

export function setLenis(lenis: Lenis | null): void {
  activeLenis = lenis
  window.__lenis = lenis

  if (lenis) {
    listeners.forEach((listener) => listener(lenis))
  }
}

type ScrollToOptions = NonNullable<Parameters<Lenis['scrollTo']>[1]>

/**
 * Runs `listener` as soon as a Lenis instance exists (immediately if one is
 * already active). Returns an unsubscribe function.
 */
export function onLenisReady(listener: LenisListener): () => void {
  if (activeLenis) listener(activeLenis)
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export function scrollToTarget(target: number | string | HTMLElement, options?: ScrollToOptions): void {
  if (activeLenis) {
    activeLenis.scrollTo(target, options)
    return
  }

  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: options?.immediate ? 'auto' : 'smooth' })
    return
  }

  const element = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
  element?.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth' })
}

export function scrollToTop(immediate = true): void {
  scrollToTarget(0, { immediate })
}
