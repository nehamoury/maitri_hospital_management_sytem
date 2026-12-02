import { useState, useEffect, useRef } from 'react'
import {
  Monitor, Tablet, Smartphone, Type, Layout, Eye,
  RotateCcw, Save, ExternalLink,
  MoveHorizontal
} from 'lucide-react'
import {
  type ResponsiveDesignSettings,
  DEFAULT_RESPONSIVE_SETTINGS,
  getStoredResponsiveSettings,
  saveResponsiveSettings,
  applyResponsiveDesignSettings,
} from '../../lib/responsiveDesign'
import { toast } from 'sonner'

export default function ResponsiveDesign() {
  const [settings, setSettings] = useState<ResponsiveDesignSettings>(getStoredResponsiveSettings)
  const [activeDevice, setActiveDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [activeTab, setActiveTab] = useState<'typography' | 'layout' | 'visibility' | 'breakpoints'>('typography')
  
  // Preview configuration
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [previewUrl, setPreviewUrl] = useState('/')
  const iframeRef = useRef<HTMLIFrameElement>(null)

  // Sync settings into active document and iframe whenever settings state changes
  useEffect(() => {
    applyResponsiveDesignSettings(settings, document)

    // Also update iframe preview if loaded
    if (iframeRef.current?.contentDocument) {
      try {
        applyResponsiveDesignSettings(settings, iframeRef.current.contentDocument)
      } catch {
        // cross-origin fallback via postMessage
        iframeRef.current.contentWindow?.postMessage({
          type: 'AHMS_RESPONSIVE_UPDATE',
          settings,
        }, '*')
      }
    }
  }, [settings])

  const handleIframeLoad = () => {
    if (iframeRef.current?.contentDocument) {
      try {
        applyResponsiveDesignSettings(settings, iframeRef.current.contentDocument)
      } catch {
        iframeRef.current.contentWindow?.postMessage({
          type: 'AHMS_RESPONSIVE_UPDATE',
          settings,
        }, '*')
      }
    }
  }

  const handleSave = () => {
    saveResponsiveSettings(settings)
    toast.success('Responsive Settings Saved', {
      description: 'Your typography & layout rules have been persisted and applied hospital-wide.',
    })
  }

  const handleReset = () => {
    if (window.confirm('Reset responsive typography and layout settings to recommended defaults?')) {
      setSettings(DEFAULT_RESPONSIVE_SETTINGS)
      saveResponsiveSettings(DEFAULT_RESPONSIVE_SETTINGS)
      toast.info('Settings reset to defaults')
    }
  }

  // Value update helpers for active device
  const updateTypography = (key: keyof ResponsiveDesignSettings['desktop']['typography'], value: string) => {
    setSettings((prev) => ({
      ...prev,
      [activeDevice]: {
        ...prev[activeDevice],
        typography: {
          ...prev[activeDevice].typography,
          [key]: value,
        },
      },
    }))
  }

  const updateLayout = (key: keyof ResponsiveDesignSettings['desktop']['layout'], value: string) => {
    setSettings((prev) => ({
      ...prev,
      [activeDevice]: {
        ...prev[activeDevice],
        layout: {
          ...prev[activeDevice].layout,
          [key]: value,
        },
      },
    }))
  }

  const updateVisibility = (key: keyof ResponsiveDesignSettings['elementVisibility'], val: boolean) => {
    setSettings((prev) => ({
      ...prev,
      elementVisibility: {
        ...prev.elementVisibility,
        [key]: val,
      },
    }))
  }

  const currentTypo = settings[activeDevice].typography
  const currentLayout = settings[activeDevice].layout

  // Preview frame width configuration
  const getPreviewDimensions = () => {
    switch (previewDevice) {
      case 'mobile':
        return { width: '375px', height: '680px', label: 'Mobile (375 × 680px)' }
      case 'tablet':
        return { width: '768px', height: '780px', label: 'Tablet (768 × 780px)' }
      case 'desktop':
      default:
        return { width: '100%', height: '780px', label: 'Desktop (100% Viewport)' }
    }
  }

  const previewDim = getPreviewDimensions()

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-12">
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Responsive Design Management
            </h1>
            <span className="inline-flex items-center rounded-full bg-teal-500/10 px-2.5 py-0.5 text-xs font-bold text-teal-700 dark:text-teal-300 border border-teal-500/20">
              Live CSS Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Centralized typography, layout tokens & device preview for Desktop, Tablet, and Mobile.
          </p>
        </div>

        {/* Global Save / Reset Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
            title="Restore default typography and layout values"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            <span>Reset Defaults</span>
          </button>

          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Settings</span>
          </button>
        </div>
      </div>

      {/* 2. Main Workspace: Split View (Settings on Left, Live Preview on Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Controls & Settings (5 Cols on XL) */}
        <div className="xl:col-span-5 min-w-0 space-y-5">
          {/* Device Selection Bar */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-xs">
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'desktop', label: 'Desktop', icon: Monitor, sub: '≥ 1024px' },
                { id: 'tablet', label: 'Tablet', icon: Tablet, sub: '768 - 1023px' },
                { id: 'mobile', label: 'Mobile', icon: Smartphone, sub: '< 768px' },
              ].map((d) => {
                const Icon = d.icon
                const isActive = activeDevice === d.id
                return (
                  <button
                    key={d.id}
                    onClick={() => {
                      setActiveDevice(d.id as any)
                      setPreviewDevice(d.id as any) // Also switch preview to matching device
                    }}
                    className={`flex flex-col items-center justify-center py-2.5 px-2 rounded-xl transition-all cursor-pointer ${
                      isActive
                        ? 'bg-teal-700 text-white shadow-xs font-bold'
                        : 'bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-4 w-4" />
                      <span className="text-xs font-bold">{d.label}</span>
                    </div>
                    <span className={`text-[10px] mt-0.5 ${isActive ? 'text-teal-200' : 'text-slate-400'}`}>
                      {d.sub}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Setting Category Sub-tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-2">
            {[
              { id: 'typography', label: 'Typography', icon: Type },
              { id: 'layout', label: 'Layout & Spacing', icon: Layout },
              { id: 'visibility', label: 'Visibility Rules', icon: Eye },
              { id: 'breakpoints', label: 'Breakpoints', icon: MoveHorizontal },
            ].map((tab) => {
              const Icon = tab.icon
              const isSel = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSel
                      ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-teal-300 shadow-xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          {/* TAB 1: TYPOGRAPHY CONTROLS */}
          {activeTab === 'typography' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  {activeDevice} Headings (H1 – H6)
                </span>
                <span className="text-[11px] text-teal-600 dark:text-teal-400 font-mono font-semibold">
                  Live Preview Active
                </span>
              </div>

              {/* H1 to H6 Inputs */}
              {[
                { key: 'h1', label: 'Heading 1 (H1)', hint: 'Main Page & Hero title' },
                { key: 'h2', label: 'Heading 2 (H2)', hint: 'Section titles' },
                { key: 'h3', label: 'Heading 3 (H3)', hint: 'Card & subsection titles' },
                { key: 'h4', label: 'Heading 4 (H4)', hint: 'Widget & group titles' },
                { key: 'h5', label: 'Heading 5 (H5)', hint: 'Small headers' },
                { key: 'h6', label: 'Heading 6 (H6)', hint: 'Micro titles & badges' },
              ].map((item) => {
                const val = (currentTypo as any)[item.key] || ''
                return (
                  <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</span>
                      <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{val}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => updateTypography(item.key as any, e.target.value)}
                        className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        placeholder="e.g. 2.5rem"
                      />
                      <span className="text-[11px] text-slate-400">{item.hint}</span>
                    </div>
                  </div>
                )
              })}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block">
                  Body, Navigation & Line Heights
                </span>

                {/* Paragraph font size */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Paragraph (p) Body Size</span>
                    <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentTypo.p}</span>
                  </div>
                  <input
                    type="text"
                    value={currentTypo.p}
                    onChange={(e) => updateTypography('p', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Button font size */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Button Text Size</span>
                    <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentTypo.button}</span>
                  </div>
                  <input
                    type="text"
                    value={currentTypo.button}
                    onChange={(e) => updateTypography('button', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Navigation font size */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Navigation Link Size</span>
                    <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentTypo.nav}</span>
                  </div>
                  <input
                    type="text"
                    value={currentTypo.nav}
                    onChange={(e) => updateTypography('nav', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Heading Line Height */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Heading Line Height</label>
                    <input
                      type="text"
                      value={currentTypo.lineHeightHeading}
                      onChange={(e) => updateTypography('lineHeightHeading', e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Body Line Height</label>
                    <input
                      type="text"
                      value={currentTypo.lineHeightBody}
                      onChange={(e) => updateTypography('lineHeightBody', e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Letter Spacing */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Letter Spacing</label>
                  <input
                    type="text"
                    value={currentTypo.letterSpacing}
                    onChange={(e) => updateTypography('letterSpacing', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                    placeholder="e.g. -0.02em"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LAYOUT & SPACING CONTROLS */}
          {activeTab === 'layout' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block pb-2 border-b border-slate-100 dark:border-slate-800">
                {activeDevice} Container & Spacing Controls
              </span>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Container Max Width</span>
                  <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentLayout.containerMaxWidth}</span>
                </div>
                <input
                  type="text"
                  value={currentLayout.containerMaxWidth}
                  onChange={(e) => updateLayout('containerMaxWidth', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Container Side Padding</span>
                  <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentLayout.containerPadding}</span>
                </div>
                <input
                  type="text"
                  value={currentLayout.containerPadding}
                  onChange={(e) => updateLayout('containerPadding', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Section Vertical Padding (Y)</span>
                  <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentLayout.sectionPaddingY}</span>
                </div>
                <input
                  type="text"
                  value={currentLayout.sectionPaddingY}
                  onChange={(e) => updateLayout('sectionPaddingY', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Grid Gap</span>
                  <input
                    type="text"
                    value={currentLayout.gridGap}
                    onChange={(e) => updateLayout('gridGap', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Card Corner Radius</span>
                  <input
                    type="text"
                    value={currentLayout.cardBorderRadius}
                    onChange={(e) => updateLayout('cardBorderRadius', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Hero Section Min Height</span>
                  <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400 font-bold">{currentLayout.heroMinHeight}</span>
                </div>
                <input
                  type="text"
                  value={currentLayout.heroMinHeight}
                  onChange={(e) => updateLayout('heroMinHeight', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {/* TAB 3: VISIBILITY RULES */}
          {activeTab === 'visibility' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block pb-2 border-b border-slate-100 dark:border-slate-800">
                Responsive Visibility & Behavior Toggles
              </span>

              {[
                {
                  key: 'hideHeroBadgesOnMobile',
                  label: 'Hide Floating Hero Badges on Mobile',
                  desc: 'Reduces visual clutter and prevents text overlap on small phone screens (360px - 480px).',
                },
                {
                  key: 'stackFooterColumnsOnMobile',
                  label: 'Stack Footer Columns on Mobile',
                  desc: 'Switches footer links from multi-column grid into a clean stacked list for touch devices.',
                },
                {
                  key: 'compactHeaderOnMobile',
                  label: 'Compact Sticky Navbar on Mobile',
                  desc: 'Keeps the mobile header sleek with 56px height and touch-friendly hamburger trigger.',
                },
                {
                  key: 'hideDecorativeShapesOnMobile',
                  label: 'Hide Decorative Circles / Background Blobs',
                  desc: 'Improves rendering speed and removes background overflow risks on mobile devices.',
                },
              ].map((toggle) => {
                const checked = Boolean((settings.elementVisibility as any)[toggle.key])
                return (
                  <label
                    key={toggle.key}
                    className="flex items-start gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => updateVisibility(toggle.key as any, e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        {toggle.label}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block leading-normal">
                        {toggle.desc}
                      </span>
                    </div>
                  </label>
                )
              })}
            </div>
          )}

          {/* TAB 4: BREAKPOINTS CONFIGURATION */}
          {activeTab === 'breakpoints' && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider block pb-2 border-b border-slate-100 dark:border-slate-800">
                Configurable Device Breakpoints
              </span>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-teal-600" />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">Mobile</span>
                      <span className="text-[10px] text-slate-400">Handheld devices (Phones)</span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-teal-700 bg-teal-100 dark:bg-teal-950 px-2 py-0.5 rounded">
                    &lt; {settings.breakpoints.tabletMin}px
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <Tablet className="h-4 w-4 text-amber-600" />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">Tablet</span>
                      <span className="text-[10px] text-slate-400">iPads & mid-size tablets</span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-amber-700 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded">
                    {settings.breakpoints.tabletMin}px – {settings.breakpoints.tabletMax}px
                  </span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <Monitor className="h-4 w-4 text-blue-600" />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-white block">Desktop</span>
                      <span className="text-[10px] text-slate-400">Laptops & Desktop monitors</span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-700 bg-blue-100 dark:bg-blue-950 px-2 py-0.5 rounded">
                    ≥ {settings.breakpoints.desktopMin}px
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Device Preview (7 Cols on XL) */}
        <div className="xl:col-span-7 min-w-0 space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            {/* Top Preview Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              {/* Preview Device Selector */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800/70 p-1 rounded-xl">
                {[
                  { id: 'desktop', label: 'Desktop', icon: Monitor },
                  { id: 'tablet', label: 'Tablet', icon: Tablet },
                  { id: 'mobile', label: 'Mobile', icon: Smartphone },
                ].map((item) => {
                  const Icon = item.icon
                  const isSel = previewDevice === item.id
                  return (
                    <button
                      key={item.id}
                      onClick={() => setPreviewDevice(item.id as any)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        isSel
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Page to Preview Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Page:</span>
                <select
                  value={previewUrl}
                  onChange={(e) => setPreviewUrl(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="/">Home Page (/)</option>
                  <option value="/about">About Us (/about)</option>
                  <option value="/departments">Departments (/departments)</option>
                  <option value="/doctors">Doctors (/doctors)</option>
                  <option value="/treatments">Treatments (/treatments)</option>
                  <option value="/panchakarma">Panchakarma (/panchakarma)</option>
                  <option value="/facilities">Facilities (/facilities)</option>
                  <option value="/research">Research (/research)</option>
                  <option value="/gallery">Gallery (/gallery)</option>
                  <option value="/blog">Blog (/blog)</option>
                  <option value="/appointment">Appointment Booking (/appointment)</option>
                  <option value="/contact">Contact (/contact)</option>
                </select>

                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="Open in new window"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Frame Dimension Tag */}
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Viewport: <strong>{previewDim.label}</strong></span>
              </span>
              <span className="font-mono">Real-time clamp() typography injected</span>
            </div>

            {/* Responsive Frame Container */}
            <div className="mt-3 flex justify-center bg-slate-950/5 dark:bg-slate-950/40 rounded-2xl p-2 sm:p-4 overflow-x-auto max-w-full border border-slate-200/50 dark:border-slate-800/50">
              <div
                style={{
                  width: previewDim.width,
                  height: previewDim.height,
                  transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                }}
                className={`relative overflow-hidden bg-white dark:bg-slate-950 transition-all ${
                  previewDevice === 'mobile'
                    ? 'rounded-[2.5rem] border-[10px] border-slate-900 shadow-2xl ring-1 ring-slate-800'
                    : previewDevice === 'tablet'
                    ? 'rounded-[1.75rem] border-[12px] border-slate-800 shadow-2xl'
                    : 'rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm w-full'
                }`}
              >
                {/* Mobile Camera Notch */}
                {previewDevice === 'mobile' && (
                  <div className="absolute top-0 inset-x-0 h-4 flex justify-center z-30 pointer-events-none">
                    <div className="h-3.5 w-24 bg-slate-900 rounded-b-xl" />
                  </div>
                )}

                {/* Actual Live Iframe */}
                <iframe
                  ref={iframeRef}
                  src={previewUrl}
                  onLoad={handleIframeLoad}
                  title="Live Responsive Preview"
                  className="w-full h-full border-0 select-none"
                  style={{
                    backgroundColor: 'transparent',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

