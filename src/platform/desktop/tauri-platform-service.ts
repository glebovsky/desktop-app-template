import {
  type ExternalUrlLog,
  openCheckedExternalUrl,
} from '@app/services/external-url'
import type { PlatformService } from '@app/services/platform-service'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import {
  type EventCallback,
  listen,
  type UnlistenFn,
} from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { fetchBuildManifest } from '../browser/build-manifest'
import { isMacOSDesktopRuntime } from './runtime'

export const openSettingsEvent = 'app://open-settings' as const
export const checkForUpdatesEvent = 'app://check-for-updates' as const
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

export type TauriPlatformEventName =
  | typeof openSettingsEvent
  | typeof checkForUpdatesEvent

export interface TauriPlatformWindow {
  isFullscreen(): Promise<boolean>
  onResized(listener: EventCallback<unknown>): Promise<UnlistenFn>
  show(): Promise<void>
  setFocus(): Promise<void>
}

export interface TauriPlatformEvents {
  listen(
    event: TauriPlatformEventName,
    listener: EventCallback<unknown>,
  ): Promise<UnlistenFn>
}

export type TauriOpenExternalInvoke = (
  command: 'desktop_open_external',
  args: { readonly url: string },
) => Promise<void>

export interface CreateTauriPlatformServiceOptions {
  readonly isMacOS?: boolean
  readonly window?: TauriPlatformWindow
  readonly events?: TauriPlatformEvents
  readonly invoke?: TauriOpenExternalInvoke
  /** Receives a `warn` entry when `openExternal` refuses or fails to open a URL. */
  readonly log?: ExternalUrlLog
  readonly baseUrl?: string
  readonly fetch?: typeof fetch
}

export function createTauriPlatformService(
  options: CreateTauriPlatformServiceOptions = {},
): PlatformService {
  const isMacOS = options.isMacOS ?? isMacOSDesktopRuntime()
  const events: TauriPlatformEvents = options.events ?? { listen }
  const invoke: TauriOpenExternalInvoke =
    options.invoke ?? (tauriInvoke as TauriOpenExternalInvoke)
  let revealed = false

  const resolveWindow = (): TauriPlatformWindow | null => {
    if (options.window) return options.window
    try {
      return getCurrentWindow()
    } catch {
      return null
    }
  }

  const subscribeEvent = (
    eventName: TauriPlatformEventName,
    listener: () => void,
  ): (() => void) => {
    let subscribed = true
    let unlistenFn: UnlistenFn | undefined

    try {
      void events
        .listen(eventName, () => {
          if (subscribed) listener()
        })
        .then((unlisten) => {
          if (subscribed) {
            unlistenFn = unlisten
          } else {
            try {
              unlisten()
            } catch {}
          }
        })
        .catch(() => {})
    } catch {}

    return () => {
      if (!subscribed) return
      subscribed = false
      if (unlistenFn) {
        try {
          unlistenFn()
        } catch {}
        unlistenFn = undefined
      }
    }
  }

  return {
    kind: 'desktop',
    isMacOS,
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
    subscribeOpenSettings(listener) {
      return subscribeEvent(openSettingsEvent, listener)
    },
    subscribeCheckForUpdates(listener) {
      return subscribeEvent(checkForUpdatesEvent, listener)
    },
    async isFullscreen() {
      const nativeWindow = resolveWindow()
      if (!nativeWindow) return false
      try {
        return await nativeWindow.isFullscreen()
      } catch {
        return false
      }
    },
    subscribeFullscreenChange(listener) {
      const nativeWindow = resolveWindow()
      if (!nativeWindow) return () => {}

      let subscribed = true
      let unlistenFn: UnlistenFn | undefined
      let lastValue: boolean | undefined

      const syncFullscreen = () => {
        void nativeWindow
          .isFullscreen()
          .then((fullscreen) => {
            if (!subscribed || fullscreen === lastValue) return
            lastValue = fullscreen
            listener(fullscreen)
          })
          .catch(() => {})
      }

      syncFullscreen()

      try {
        void nativeWindow
          .onResized(() => {
            if (subscribed) syncFullscreen()
          })
          .then((unlisten) => {
            if (subscribed) {
              unlistenFn = unlisten
            } else {
              try {
                unlisten()
              } catch {}
            }
          })
          .catch(() => {})
      } catch {}

      return () => {
        if (!subscribed) return
        subscribed = false
        if (unlistenFn) {
          try {
            unlistenFn()
          } catch {}
          unlistenFn = undefined
        }
      }
    },
    async revealWindow() {
      if (revealed) return
      revealed = true
      const nativeWindow = resolveWindow()
      if (!nativeWindow) return
      try {
        await nativeWindow.show()
        await nativeWindow.setFocus()
      } catch {}
    },
    getBuildManifest: (signal) =>
      fetchBuildManifest({
        baseUrl: options.baseUrl,
        fetch: options.fetch,
        signal,
      }),
    // Rust repeats the protocol check before it opens the system handler.
    openExternal: (url) =>
      openCheckedExternalUrl(
        url,
        (href) => invoke('desktop_open_external', { url: href }),
        options.log,
      ),
  }
}
