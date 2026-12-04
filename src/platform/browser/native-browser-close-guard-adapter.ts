import type { CloseGuardAdapter } from '@app/services/close-guard-service'

export interface BrowserBeforeUnloadEvent {
  preventDefault(): void
  returnValue: string | boolean
}

export type BrowserBeforeUnloadListener = (
  event: BrowserBeforeUnloadEvent,
) => void

export interface NativeBrowserCloseGuardWindow {
  addEventListener(
    type: 'beforeunload',
    listener: BrowserBeforeUnloadListener,
  ): void
  removeEventListener(
    type: 'beforeunload',
    listener: BrowserBeforeUnloadListener,
  ): void
}

export interface NativeBrowserCloseGuardEnvironment {
  readonly window?: NativeBrowserCloseGuardWindow
}

function defaultNativeBrowserCloseGuardEnvironment(): NativeBrowserCloseGuardEnvironment {
  return {
    window:
      typeof globalThis.window !== 'undefined'
        ? (globalThis.window as unknown as NativeBrowserCloseGuardWindow)
        : undefined,
  }
}

export function createNativeBrowserCloseGuardAdapter(
  environment: NativeBrowserCloseGuardEnvironment = defaultNativeBrowserCloseGuardEnvironment(),
): CloseGuardAdapter {
  let attached = false

  const handleBeforeUnload: BrowserBeforeUnloadListener = (event) => {
    event.preventDefault()
    event.returnValue = ''
  }

  return {
    setActive(active) {
      const target = environment.window
      if (!target) return

      if (active && !attached) {
        attached = true
        target.addEventListener('beforeunload', handleBeforeUnload)
      } else if (!active && attached) {
        attached = false
        target.removeEventListener('beforeunload', handleBeforeUnload)
      }
    },
  }
}
