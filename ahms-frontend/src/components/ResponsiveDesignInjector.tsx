import { useEffect } from 'react'
import {
  getStoredResponsiveSettings,
  applyResponsiveDesignSettings,
  type ResponsiveDesignSettings,
} from '../lib/responsiveDesign'

export function ResponsiveDesignInjector() {
  useEffect(() => {
    // 1. Initial application of stored settings
    const initial = getStoredResponsiveSettings()
    applyResponsiveDesignSettings(initial, document)

    // 2. Listen to custom event dispatched by admin settings save/tweak
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<ResponsiveDesignSettings>
      if (customEvent.detail) {
        applyResponsiveDesignSettings(customEvent.detail, document)
      } else {
        applyResponsiveDesignSettings(getStoredResponsiveSettings(), document)
      }
    }

    // 3. Listen to postMessage (when running inside admin live device preview iframe)
    // Only same-origin messages are accepted. Anything else is ignored so
    // third-party frames cannot smuggle CSS/layout payloads.
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) {
        return
      }
      const data = e.data
      if (!data || typeof data !== 'object') {
        return
      }
      if (data.type === 'AHMS_RESPONSIVE_UPDATE' && data.settings && typeof data.settings === 'object') {
        applyResponsiveDesignSettings(data.settings, document)
      }
    }

    window.addEventListener('responsive_settings_updated', handleUpdate)
    window.addEventListener('message', handleMessage)

    return () => {
      window.removeEventListener('responsive_settings_updated', handleUpdate)
      window.removeEventListener('message', handleMessage)
    }
  }, [])

  return null
}

