// ─── Centralized Responsive Design Management System ─────────────────────────

export interface DeviceTypography {
  h1: string
  h2: string
  h3: string
  h4: string
  h5: string
  h6: string
  p: string
  button: string
  nav: string
  lineHeightHeading: string
  lineHeightBody: string
  letterSpacing: string
}

export interface DeviceLayout {
  containerMaxWidth: string
  containerPadding: string
  sectionPaddingY: string
  gridGap: string
  cardBorderRadius: string
  heroMinHeight: string
}

export interface ResponsiveDesignSettings {
  breakpoints: {
    mobileMax: number   // default: 767
    tabletMin: number   // default: 768
    tabletMax: number   // default: 1023
    desktopMin: number  // default: 1024
  }
  desktop: {
    typography: DeviceTypography
    layout: DeviceLayout
  }
  tablet: {
    typography: DeviceTypography
    layout: DeviceLayout
  }
  mobile: {
    typography: DeviceTypography
    layout: DeviceLayout
  }
  elementVisibility: {
    hideHeroBadgesOnMobile: boolean
    stackFooterColumnsOnMobile: boolean
    compactHeaderOnMobile: boolean
    hideDecorativeShapesOnMobile: boolean
  }
  lastUpdated?: string
}

export const DEFAULT_RESPONSIVE_SETTINGS: ResponsiveDesignSettings = {
  breakpoints: {
    mobileMax: 767,
    tabletMin: 768,
    tabletMax: 1023,
    desktopMin: 1024,
  },
  desktop: {
    typography: {
      h1: '3.75rem',       // 60px
      h2: '2.75rem',       // 44px
      h3: '2rem',          // 32px
      h4: '1.5rem',        // 24px
      h5: '1.25rem',       // 20px
      h6: '1.125rem',      // 18px
      p: '1.0625rem',      // 17px
      button: '0.9375rem', // 15px
      nav: '0.9375rem',    // 15px
      lineHeightHeading: '1.18',
      lineHeightBody: '1.65',
      letterSpacing: '-0.02em',
    },
    layout: {
      containerMaxWidth: '1280px',
      containerPadding: '2.5rem',
      sectionPaddingY: '5rem',
      gridGap: '2rem',
      cardBorderRadius: '1.5rem',
      heroMinHeight: '90vh',
    },
  },
  tablet: {
    typography: {
      h1: '2.75rem',       // 44px
      h2: '2.125rem',      // 34px
      h3: '1.625rem',      // 26px
      h4: '1.25rem',       // 20px
      h5: '1.125rem',      // 18px
      h6: '1rem',          // 16px
      p: '0.9375rem',      // 15px
      button: '0.875rem',  // 14px
      nav: '0.875rem',     // 14px
      lineHeightHeading: '1.22',
      lineHeightBody: '1.6',
      letterSpacing: '-0.015em',
    },
    layout: {
      containerMaxWidth: '100%',
      containerPadding: '1.75rem',
      sectionPaddingY: '3.5rem',
      gridGap: '1.5rem',
      cardBorderRadius: '1.25rem',
      heroMinHeight: '75vh',
    },
  },
  mobile: {
    typography: {
      h1: '2rem',          // 32px
      h2: '1.625rem',      // 26px
      h3: '1.375rem',      // 22px
      h4: '1.125rem',      // 18px
      h5: '1rem',          // 16px
      h6: '0.875rem',      // 14px
      p: '0.875rem',       // 14px
      button: '0.875rem',  // 14px
      nav: '0.875rem',     // 14px
      lineHeightHeading: '1.25',
      lineHeightBody: '1.55',
      letterSpacing: '-0.01em',
    },
    layout: {
      containerMaxWidth: '100%',
      containerPadding: '1rem',
      sectionPaddingY: '2.5rem',
      gridGap: '1rem',
      cardBorderRadius: '1rem',
      heroMinHeight: '65vh',
    },
  },
  elementVisibility: {
    hideHeroBadgesOnMobile: false,
    stackFooterColumnsOnMobile: true,
    compactHeaderOnMobile: true,
    hideDecorativeShapesOnMobile: true,
  },
}

const STORAGE_KEY = 'ahms_responsive_design_settings'
const STYLE_TAG_ID = 'ahms-responsive-design-styles'

export function getStoredResponsiveSettings(): ResponsiveDesignSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_RESPONSIVE_SETTINGS
    const parsed = JSON.parse(raw)
    // Deep merge with defaults to ensure all fields exist
    return {
      ...DEFAULT_RESPONSIVE_SETTINGS,
      ...parsed,
      breakpoints: { ...DEFAULT_RESPONSIVE_SETTINGS.breakpoints, ...(parsed.breakpoints || {}) },
      desktop: {
        typography: { ...DEFAULT_RESPONSIVE_SETTINGS.desktop.typography, ...(parsed.desktop?.typography || {}) },
        layout: { ...DEFAULT_RESPONSIVE_SETTINGS.desktop.layout, ...(parsed.desktop?.layout || {}) },
      },
      tablet: {
        typography: { ...DEFAULT_RESPONSIVE_SETTINGS.tablet.typography, ...(parsed.tablet?.typography || {}) },
        layout: { ...DEFAULT_RESPONSIVE_SETTINGS.tablet.layout, ...(parsed.tablet?.layout || {}) },
      },
      mobile: {
        typography: { ...DEFAULT_RESPONSIVE_SETTINGS.mobile.typography, ...(parsed.mobile?.typography || {}) },
        layout: { ...DEFAULT_RESPONSIVE_SETTINGS.mobile.layout, ...(parsed.mobile?.layout || {}) },
      },
      elementVisibility: { ...DEFAULT_RESPONSIVE_SETTINGS.elementVisibility, ...(parsed.elementVisibility || {}) },
    }
  } catch {
    return DEFAULT_RESPONSIVE_SETTINGS
  }
}

export function saveResponsiveSettings(settings: ResponsiveDesignSettings) {
  try {
    const withTimestamp = {
      ...settings,
      lastUpdated: new Date().toISOString(),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(withTimestamp))
    applyResponsiveDesignSettings(withTimestamp)
    window.dispatchEvent(new CustomEvent('responsive_settings_updated', { detail: withTimestamp }))
  } catch (err) {
    console.error('Failed to save responsive design settings:', err)
  }
}

export function resetResponsiveSettingsToDefault(): ResponsiveDesignSettings {
  saveResponsiveSettings(DEFAULT_RESPONSIVE_SETTINGS)
  return DEFAULT_RESPONSIVE_SETTINGS
}

/**
 * Generate CSS rules and media queries from ResponsiveDesignSettings
 */
export function generateResponsiveCSS(settings: ResponsiveDesignSettings): string {
  const { desktop, tablet, mobile, breakpoints, elementVisibility } = settings

  return `
/* ─── AHMS Centralized Responsive Design System ─── */

:root {
  /* Desktop Tokens (>= ${breakpoints.desktopMin}px) */
  --rd-h1-size: ${desktop.typography.h1};
  --rd-h2-size: ${desktop.typography.h2};
  --rd-h3-size: ${desktop.typography.h3};
  --rd-h4-size: ${desktop.typography.h4};
  --rd-h5-size: ${desktop.typography.h5};
  --rd-h6-size: ${desktop.typography.h6};
  --rd-p-size: ${desktop.typography.p};
  --rd-btn-size: ${desktop.typography.button};
  --rd-nav-size: ${desktop.typography.nav};
  --rd-line-height-heading: ${desktop.typography.lineHeightHeading};
  --rd-line-height-body: ${desktop.typography.lineHeightBody};
  --rd-letter-spacing: ${desktop.typography.letterSpacing};

  --rd-container-max: ${desktop.layout.containerMaxWidth};
  --rd-container-padding: ${desktop.layout.containerPadding};
  --rd-section-padding-y: ${desktop.layout.sectionPaddingY};
  --rd-grid-gap: ${desktop.layout.gridGap};
  --rd-card-radius: ${desktop.layout.cardBorderRadius};
  --rd-hero-min-height: ${desktop.layout.heroMinHeight};
}

/* Tablet Overrides (${breakpoints.tabletMin}px to ${breakpoints.tabletMax}px) */
@media (min-width: ${breakpoints.tabletMin}px) and (max-width: ${breakpoints.tabletMax}px) {
  :root {
    --rd-h1-size: ${tablet.typography.h1};
    --rd-h2-size: ${tablet.typography.h2};
    --rd-h3-size: ${tablet.typography.h3};
    --rd-h4-size: ${tablet.typography.h4};
    --rd-h5-size: ${tablet.typography.h5};
    --rd-h6-size: ${tablet.typography.h6};
    --rd-p-size: ${tablet.typography.p};
    --rd-btn-size: ${tablet.typography.button};
    --rd-nav-size: ${tablet.typography.nav};
    --rd-line-height-heading: ${tablet.typography.lineHeightHeading};
    --rd-line-height-body: ${tablet.typography.lineHeightBody};
    --rd-letter-spacing: ${tablet.typography.letterSpacing};

    --rd-container-max: ${tablet.layout.containerMaxWidth};
    --rd-container-padding: ${tablet.layout.containerPadding};
    --rd-section-padding-y: ${tablet.layout.sectionPaddingY};
    --rd-grid-gap: ${tablet.layout.gridGap};
    --rd-card-radius: ${tablet.layout.cardBorderRadius};
    --rd-hero-min-height: ${tablet.layout.heroMinHeight};
  }
}

/* Mobile Overrides (< ${breakpoints.tabletMin}px) */
@media (max-width: ${breakpoints.mobileMax}px) {
  :root {
    --rd-h1-size: ${mobile.typography.h1};
    --rd-h2-size: ${mobile.typography.h2};
    --rd-h3-size: ${mobile.typography.h3};
    --rd-h4-size: ${mobile.typography.h4};
    --rd-h5-size: ${mobile.typography.h5};
    --rd-h6-size: ${mobile.typography.h6};
    --rd-p-size: ${mobile.typography.p};
    --rd-btn-size: ${mobile.typography.button};
    --rd-nav-size: ${mobile.typography.nav};
    --rd-line-height-heading: ${mobile.typography.lineHeightHeading};
    --rd-line-height-body: ${mobile.typography.lineHeightBody};
    --rd-letter-spacing: ${mobile.typography.letterSpacing};

    --rd-container-max: ${mobile.layout.containerMaxWidth};
    --rd-container-padding: ${mobile.layout.containerPadding};
    --rd-section-padding-y: ${mobile.layout.sectionPaddingY};
    --rd-grid-gap: ${mobile.layout.gridGap};
    --rd-card-radius: ${mobile.layout.cardBorderRadius};
    --rd-hero-min-height: ${mobile.layout.heroMinHeight};
  }

  ${elementVisibility.hideDecorativeShapesOnMobile ? `
  .rd-decorative-shape,
  [data-decorative="true"] {
    display: none !important;
  }
  ` : ''}

  ${elementVisibility.hideHeroBadgesOnMobile ? `
  .rd-hero-badge {
    display: none !important;
  }
  ` : ''}
}

/* ─── Explicit Utility Bindings (Zero spill onto cards, widgets or admin) ─── */
.rd-h1 {
  font-size: var(--rd-h1-size);
  line-height: var(--rd-line-height-heading);
  letter-spacing: var(--rd-letter-spacing);
}

.rd-h2 {
  font-size: var(--rd-h2-size);
  line-height: var(--rd-line-height-heading);
  letter-spacing: var(--rd-letter-spacing);
}

.rd-h3 {
  font-size: var(--rd-h3-size);
  line-height: var(--rd-line-height-heading);
}

.rd-h4 {
  font-size: var(--rd-h4-size);
  line-height: var(--rd-line-height-heading);
}

.rd-h5 {
  font-size: var(--rd-h5-size);
}

.rd-h6 {
  font-size: var(--rd-h6-size);
}

.rd-body {
  font-size: var(--rd-p-size);
  line-height: var(--rd-line-height-body);
}

.rd-btn {
  font-size: var(--rd-btn-size);
}

.rd-nav {
  font-size: var(--rd-nav-size);
}

.public-site .container-page,
.rd-container {
  max-width: var(--rd-container-max);
  padding-left: var(--rd-container-padding);
  padding-right: var(--rd-container-padding);
}

.public-site section.rd-section,
.rd-section {
  padding-top: var(--rd-section-padding-y);
  padding-bottom: var(--rd-section-padding-y);
}

.public-site .rounded-3xl,
.rd-card {
  border-radius: var(--rd-card-radius);
}

/* Safe touch target standards and device-wide responsive styling */
@media (max-width: ${breakpoints.mobileMax}px) {
  /* Prevent horizontal scrollbars safely without breaking position:sticky */
  html, body {
    overflow-x: clip !important;
    max-width: 100vw !important;
    -webkit-text-size-adjust: 100%;
  }

  .public-site .container-page,
  .rd-container {
    width: 100%;
  }

  /* Responsive typography scaling */
  .public-site h1, .admin-portal h1, .rd-h1 {
    font-size: clamp(1.65rem, 5.5vw, var(--rd-h1-size)) !important;
    line-height: 1.2 !important;
    letter-spacing: -0.015em !important;
    word-break: break-word;
  }

  .public-site h2, .admin-portal h2, .rd-h2 {
    font-size: clamp(1.35rem, 4.5vw, var(--rd-h2-size)) !important;
    line-height: 1.25 !important;
    letter-spacing: -0.01em !important;
    word-break: break-word;
  }

  .public-site h3, .admin-portal h3, .rd-h3 {
    font-size: clamp(1.125rem, 3.8vw, var(--rd-h3-size)) !important;
    line-height: 1.3 !important;
  }

  .public-site p, .admin-portal p, .rd-body {
    word-break: break-word;
  }

  /* Mobile card padding and radius normalization */
  .public-site .rounded-3xl,
  .public-site .rounded-\[2rem\],
  .public-site .rounded-\[2\.5rem\],
  .public-site .rounded-\[40px\],
  .admin-portal .rounded-3xl,
  .admin-portal .rounded-\[2rem\] {
    border-radius: var(--rd-card-radius) !important;
  }

  /* Normalize oversized desktop padding on phone cards */
  .public-site .p-8,
  .public-site .p-10,
  .public-site .p-12,
  .public-site .p-14,
  .admin-portal .p-8,
  .admin-portal .p-10,
  .admin-portal .p-12 {
    padding: clamp(1rem, 4vw, 1.375rem) !important;
  }

  /* Safe inputs on mobile (16px font prevents iOS automatic zoom) */
  input:not([type="checkbox"]):not([type="radio"]),
  select,
  textarea {
    font-size: 16px !important;
  }

  /* Touch targets minimum standard (44px WCAG 2.1 / Apple HIG) */
  .public-site button:not([data-compact="true"]),
  .public-site nav a:not([data-compact="true"]),
  .admin-portal button:not([data-compact="true"]) {
    min-height: 44px;
  }

  /* Tables horizontal scroll insurance */
  .overflow-x-auto {
    -webkit-overflow-scrolling: touch;
    width: 100%;
    max-width: 100%;
  }

  /* Modal/dialog constraints on phone */
  [role="dialog"] {
    max-width: calc(100vw - 1.5rem) !important;
    max-height: calc(100dvh - 1.5rem) !important;
    overflow-y: auto;
    margin: 0.75rem auto !important;
  }
}

/* Tablet refinements (${breakpoints.tabletMin}px to ${breakpoints.tabletMax}px) */
@media (min-width: ${breakpoints.tabletMin}px) and (max-width: ${breakpoints.tabletMax}px) {
  .public-site h1, .admin-portal h1, .rd-h1 {
    font-size: clamp(2.25rem, 4.2vw, var(--rd-h1-size)) !important;
    line-height: 1.18 !important;
  }

  .public-site h2, .admin-portal h2, .rd-h2 {
    font-size: clamp(1.75rem, 3.2vw, var(--rd-h2-size)) !important;
    line-height: 1.22 !important;
  }

  .public-site .p-12,
  .public-site .p-14,
  .admin-portal .p-12 {
    padding: clamp(1.5rem, 3.5vw, 2.25rem) !important;
  }

  .overflow-x-auto {
    -webkit-overflow-scrolling: touch;
  }
}
`
}

/**
 * Apply generated CSS dynamically into the given document
 */
export function applyResponsiveDesignSettings(
  settings: ResponsiveDesignSettings,
  targetDoc: Document = document
) {
  if (!targetDoc || !targetDoc.head) return

  let styleTag = targetDoc.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null
  if (!styleTag) {
    styleTag = targetDoc.createElement('style')
    styleTag.id = STYLE_TAG_ID
    targetDoc.head.appendChild(styleTag)
  }

  styleTag.textContent = generateResponsiveCSS(settings)
}

