import type { PlatformService } from '@app/services/platform-service'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function detectBrowserMacOS(): boolean {
  return (
    typeof navigator !== 'undefined' && navigator.userAgent.includes('Macintosh')
  )
}

export function createNativeBrowserPlatformService(): PlatformService {
  return {
    kind: 'browser',
    isMacOS: detectBrowserMacOS(),
    prefersReducedMotion: () =>
      typeof window !== 'undefined' &&
      window.matchMedia(reducedMotionQuery).matches,
    subscribeReducedMotion(listener) {
      if (typeof window === 'undefined') return () => {}
      const mediaQuery = window.matchMedia(reducedMotionQuery)
      const onChange = (event: MediaQueryListEvent) => listener(event.matches)
      mediaQuery.addEventListener('change', onChange)
      return () => mediaQuery.removeEventListener('change', onChange)
    },
    subscribeOpenSettings: () => () => {},
    subscribeCheckForUpdates: () => () => {},
    isFullscreen: async () => false,
    subscribeFullscreenChange: () => () => {},
    revealWindow: async () => {},
  }
}
