import {
  type ExternalUrlLog,
  openCheckedExternalUrl,
} from '@app/services/external-url'
import type { PlatformService } from '@app/services/platform-service'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function detectBrowserMacOS(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    navigator.userAgent.includes('Macintosh')
  )
}

export interface CreateNativeBrowserPlatformServiceOptions {
  /** Receives a `warn` entry when `openExternal` refuses or fails to open a URL. */
  readonly log?: ExternalUrlLog
}

export function createNativeBrowserPlatformService(
  options: CreateNativeBrowserPlatformServiceOptions = {},
): PlatformService {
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
    openExternal: (url) =>
      openCheckedExternalUrl(
        url,
        (href) => {
          // With `noopener` the call returns `null` whether or not a tab
          // opened, so a blocked popup cannot be told apart from an opened one.
          window.open(href, '_blank', 'noopener,noreferrer')
        },
        options.log,
      ),
  }
}
