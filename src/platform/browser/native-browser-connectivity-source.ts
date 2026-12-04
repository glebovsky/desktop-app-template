import type {
  ConnectivityListener,
  ConnectivitySource,
} from '@app/services/connectivity-service'

export type BrowserConnectivityEvent = 'online' | 'offline'

interface NativeBrowserConnectivityWindow {
  addEventListener(type: BrowserConnectivityEvent, listener: () => void): void
  removeEventListener(
    type: BrowserConnectivityEvent,
    listener: () => void,
  ): void
}

interface NativeBrowserNavigator {
  readonly onLine: boolean
}

export interface NativeBrowserConnectivityEnvironment {
  readonly navigator?: NativeBrowserNavigator
  readonly window?: NativeBrowserConnectivityWindow
}

function defaultNativeBrowserConnectivityEnvironment(): NativeBrowserConnectivityEnvironment {
  return {
    navigator:
      typeof globalThis.navigator !== 'undefined'
        ? (globalThis.navigator as NativeBrowserNavigator)
        : undefined,
    window:
      typeof globalThis.window !== 'undefined'
        ? (globalThis.window as NativeBrowserConnectivityWindow)
        : undefined,
  }
}

export function createNativeBrowserConnectivitySource(
  environment: NativeBrowserConnectivityEnvironment = defaultNativeBrowserConnectivityEnvironment(),
): ConnectivitySource {
  const readNavigatorOnline = () => environment.navigator?.onLine ?? true
  let activeSubscriptions = 0
  let online = readNavigatorOnline()

  return {
    isOnline() {
      return activeSubscriptions > 0 ? online : readNavigatorOnline()
    },
    subscribe(listener: ConnectivityListener) {
      const target = environment.window
      if (!target) return () => {}

      if (activeSubscriptions === 0) {
        online = readNavigatorOnline()
      }
      activeSubscriptions += 1

      const onOnline = () => {
        online = true
        listener(true)
      }
      const onOffline = () => {
        online = false
        listener(false)
      }

      target.addEventListener('online', onOnline)
      target.addEventListener('offline', onOffline)

      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        activeSubscriptions = Math.max(0, activeSubscriptions - 1)
        target.removeEventListener('online', onOnline)
        target.removeEventListener('offline', onOffline)
      }
    },
  }
}
