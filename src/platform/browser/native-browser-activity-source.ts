import type {
  ActivityListener,
  ActivitySignal,
  ActivitySource,
} from '@app/services/activity-service'

export type BrowserActivityEvent =
  | 'blur'
  | 'focus'
  | 'visibilitychange'
  | 'pointerdown'
  | 'keydown'

interface NativeBrowserEventTarget {
  addEventListener(type: BrowserActivityEvent, listener: () => void): void
  removeEventListener(type: BrowserActivityEvent, listener: () => void): void
}

interface NativeBrowserDocument extends NativeBrowserEventTarget {
  readonly visibilityState: DocumentVisibilityState
}

export interface NativeBrowserActivityEnvironment {
  readonly document: NativeBrowserDocument
  readonly window: NativeBrowserEventTarget
  /** Optional inactivity timeout in ms; emits `user-idle` when elapsed. */
  readonly idleTimeoutMs?: number
}

const browserBlurred: ActivitySignal = { type: 'browser-blurred' }
const browserFocused: ActivitySignal = { type: 'browser-focused' }
const browserHidden: ActivitySignal = { type: 'browser-hidden' }
const browserVisible: ActivitySignal = { type: 'browser-visible' }
const userIdle: ActivitySignal = { type: 'user-idle' }

function defaultNativeBrowserActivityEnvironment(): NativeBrowserActivityEnvironment {
  return {
    document: globalThis.document as NativeBrowserDocument,
    window: globalThis.window as NativeBrowserEventTarget,
  }
}

export function createNativeBrowserActivitySource(
  environment: NativeBrowserActivityEnvironment = defaultNativeBrowserActivityEnvironment(),
): ActivitySource {
  return {
    subscribe(listener: ActivityListener) {
      let idleTimer: ReturnType<typeof setTimeout> | undefined

      const scheduleIdle = () => {
        if (idleTimer !== undefined) {
          clearTimeout(idleTimer)
          idleTimer = undefined
        }
        const timeoutMs = environment.idleTimeoutMs
        if (timeoutMs !== undefined && timeoutMs > 0) {
          idleTimer = setTimeout(() => {
            idleTimer = undefined
            listener(userIdle)
          }, timeoutMs)
        }
      }

      const onWindowBlur = () => listener(browserBlurred)
      const onWindowFocus = () => listener(browserFocused)
      const onVisibilityChange = () => {
        if (environment.document.visibilityState === 'hidden') {
          listener(browserHidden)
        } else if (environment.document.visibilityState === 'visible') {
          listener(browserVisible)
        }
      }
      const onUserInteraction = () => scheduleIdle()

      environment.document.addEventListener(
        'visibilitychange',
        onVisibilityChange,
      )
      environment.window.addEventListener('blur', onWindowBlur)
      environment.window.addEventListener('focus', onWindowFocus)

      if (
        environment.idleTimeoutMs !== undefined &&
        environment.idleTimeoutMs > 0
      ) {
        environment.window.addEventListener('pointerdown', onUserInteraction)
        environment.window.addEventListener('keydown', onUserInteraction)
        scheduleIdle()
      }

      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        if (idleTimer !== undefined) {
          clearTimeout(idleTimer)
          idleTimer = undefined
        }
        environment.document.removeEventListener(
          'visibilitychange',
          onVisibilityChange,
        )
        environment.window.removeEventListener('blur', onWindowBlur)
        environment.window.removeEventListener('focus', onWindowFocus)
        environment.window.removeEventListener('pointerdown', onUserInteraction)
        environment.window.removeEventListener('keydown', onUserInteraction)
      }
    },
  }
}
