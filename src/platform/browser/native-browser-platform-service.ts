import {
  type ExternalUrlLog,
  openCheckedExternalUrl,
} from '@app/services/external-url'
import type { PlatformService } from '@app/services/platform-service'

import { fetchBuildManifest } from './build-manifest'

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
  readonly baseUrl?: string
  readonly fetch?: typeof fetch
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
    getBuildManifest: (signal) =>
      fetchBuildManifest({
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        signal,
      }),
    openExternal: (url) =>
      openCheckedExternalUrl(
        url,
        (href) => {
          // `noopener` keeps the new tab from reaching this window. With it
          // the call returns `null` whether a tab opened or the popup blocker
          // stopped it, so the result says nothing and is not read. `true`
          // from `openExternal` therefore means "requested", not "opened".
          window.open(href, '_blank', 'noopener,noreferrer')
        },
        options.log,
      ),
  }
}
