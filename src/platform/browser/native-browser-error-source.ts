import type {
  CapturedErrorListener,
  LogContext,
  LogErrorSource,
} from '@app/services/log-service'

export type BrowserErrorEventType = 'error' | 'unhandledrejection'

/** The fields read from `ErrorEvent` and `PromiseRejectionEvent`. */
export interface NativeBrowserErrorEvent {
  readonly error?: unknown
  readonly message?: string
  readonly filename?: string
  readonly lineno?: number
  readonly colno?: number
  readonly reason?: unknown
}

export interface NativeBrowserErrorTarget {
  addEventListener(
    type: BrowserErrorEventType,
    listener: (event: NativeBrowserErrorEvent) => void,
  ): void
  removeEventListener(
    type: BrowserErrorEventType,
    listener: (event: NativeBrowserErrorEvent) => void,
  ): void
}

function defaultNativeBrowserErrorTarget():
  | NativeBrowserErrorTarget
  | undefined {
  return typeof window === 'undefined'
    ? undefined
    : (window as NativeBrowserErrorTarget)
}

function windowErrorContext(event: NativeBrowserErrorEvent): LogContext {
  return {
    source: 'window.error',
    ...(event.filename ? { filename: event.filename } : {}),
    ...(event.lineno ? { lineno: event.lineno } : {}),
    ...(event.colno ? { colno: event.colno } : {}),
  }
}

/** Reports uncaught `window` errors and unhandled promise rejections. */
export function createNativeBrowserErrorSource(
  target:
    | NativeBrowserErrorTarget
    | undefined = defaultNativeBrowserErrorTarget(),
): LogErrorSource {
  return {
    subscribe(listener: CapturedErrorListener) {
      if (target === undefined) return () => {}

      const onError = (event: NativeBrowserErrorEvent) => {
        // Cross-origin script errors carry a message but no error object.
        listener(
          event.error ?? (event.message || 'Unknown error'),
          windowErrorContext(event),
        )
      }
      const onUnhandledRejection = (event: NativeBrowserErrorEvent) => {
        listener(event.reason, { source: 'unhandledrejection' })
      }

      target.addEventListener('error', onError)
      target.addEventListener('unhandledrejection', onUnhandledRejection)

      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        target.removeEventListener('error', onError)
        target.removeEventListener('unhandledrejection', onUnhandledRejection)
      }
    },
  }
}
