import type {
  ActivityListener,
  ActivitySignal,
  ActivitySource,
} from '@app/services/activity-service'
import {
  type EventCallback,
  listen,
  type UnlistenFn,
} from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { isMacOSDesktopRuntime } from './runtime'

export const systemLifecycleEvent = 'app://system-lifecycle' as const

export interface TauriActivityWindow {
  onFocusChanged(listener: EventCallback<boolean>): Promise<UnlistenFn>
  isMinimized(): Promise<boolean>
}

export interface TauriLifecycleEvents {
  listen(
    event: typeof systemLifecycleEvent,
    listener: EventCallback<unknown>,
  ): Promise<UnlistenFn>
}

export interface CreateTauriActivitySourceOptions {
  readonly isMacOS?: boolean
  readonly events?: TauriLifecycleEvents
  readonly window?: TauriActivityWindow
}

const windowBlurred: ActivitySignal = { type: 'window-blurred' }
const windowFocused: ActivitySignal = { type: 'window-focused' }
const windowMinimized: ActivitySignal = { type: 'window-minimized' }

function parseSystemLifecyclePayload(
  payload: unknown,
): ActivitySignal | undefined {
  if (payload !== null && typeof payload === 'object' && 'type' in payload) {
    if (payload.type === 'screen-locked') return { type: 'screen-locked' }
    if (payload.type === 'screen-unlocked') return { type: 'screen-unlocked' }
    if (payload.type === 'system-suspended') return { type: 'system-suspended' }
    if (payload.type === 'system-woke') return { type: 'system-woke' }
  }
}

export function createTauriActivitySource(
  options: CreateTauriActivitySourceOptions = {},
): ActivitySource {
  return {
    subscribe(listener: ActivityListener) {
      let nativeWindow: TauriActivityWindow
      try {
        nativeWindow = options.window ?? getCurrentWindow()
      } catch {
        throw new Error('Tauri activity window is unavailable')
      }
      const shouldListenForMacOSLifecycle =
        options.isMacOS ?? isMacOSDesktopRuntime()
      const nativeEvents: TauriLifecycleEvents = options.events ?? { listen }
      let subscribed = true
      const unlisteners = new Set<UnlistenFn>()

      const safelyUnlisten = (unlisten: UnlistenFn) => {
        try {
          unlisten()
        } catch {}
      }

      const register = (registration: () => Promise<UnlistenFn>) => {
        try {
          void registration()
            .then((unlisten) => {
              if (subscribed) {
                unlisteners.add(unlisten)
              } else {
                safelyUnlisten(unlisten)
              }
            })
            .catch(() => {})
        } catch {}
      }

      register(() =>
        nativeWindow.onFocusChanged(({ payload: focused }) => {
          if (!subscribed) return
          if (focused) {
            listener(windowFocused)
            return
          }

          listener(windowBlurred)
          try {
            void nativeWindow
              .isMinimized()
              .then((minimized) => {
                if (subscribed && minimized) listener(windowMinimized)
              })
              .catch(() => {})
          } catch {}
        }),
      )
      if (shouldListenForMacOSLifecycle) {
        register(() =>
          nativeEvents.listen(systemLifecycleEvent, ({ payload }) => {
            if (!subscribed) return
            const signal = parseSystemLifecyclePayload(payload)
            if (signal !== undefined) listener(signal)
          }),
        )
      }

      return () => {
        if (!subscribed) return
        subscribed = false
        for (const unlisten of unlisteners) safelyUnlisten(unlisten)
        unlisteners.clear()
      }
    },
  }
}
