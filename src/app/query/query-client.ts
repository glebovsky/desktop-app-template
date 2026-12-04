import type { ActivityService } from '@app/services/activity-service'
import type { ConnectivityService } from '@app/services/connectivity-service'
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query'

export const DEFAULT_QUERY_STALE_TIME_MS = 30_000
export const DEFAULT_QUERY_RETRY_COUNT = 1

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_QUERY_STALE_TIME_MS,
        retry: DEFAULT_QUERY_RETRY_COUNT,
        refetchOnWindowFocus: true,
      },
    },
  })
}

export interface QueryManagerServices {
  readonly connectivity: ConnectivityService
  readonly activity: ActivityService
}

export function connectQueryManagers(
  services: QueryManagerServices,
): () => void {
  onlineManager.setOnline(services.connectivity.isOnline())
  onlineManager.setEventListener((setOnline) => {
    setOnline(services.connectivity.isOnline())
    return services.connectivity.subscribe(setOnline)
  })

  focusManager.setEventListener((setFocused) => {
    let windowFocused = true
    let screenLocked = false
    let systemSuspended = false

    const syncFocus = () => {
      setFocused(windowFocused && !screenLocked && !systemSuspended)
    }

    return services.activity.subscribe((signal) => {
      switch (signal.type) {
        case 'browser-focused':
        case 'browser-visible':
        case 'window-focused':
          windowFocused = true
          screenLocked = false
          systemSuspended = false
          syncFocus()
          break
        case 'browser-blurred':
        case 'browser-hidden':
        case 'window-blurred':
        case 'window-minimized':
          windowFocused = false
          syncFocus()
          break
        case 'screen-locked':
          screenLocked = true
          syncFocus()
          break
        case 'screen-unlocked':
          screenLocked = false
          syncFocus()
          break
        case 'system-suspended':
          systemSuspended = true
          syncFocus()
          break
        case 'system-woke':
          systemSuspended = false
          syncFocus()
          break
        case 'user-idle':
          break
      }
    })
  })

  let active = true
  return () => {
    if (!active) return
    active = false
    onlineManager.setEventListener(() => undefined)
    onlineManager.setOnline(true)
    focusManager.setEventListener(() => undefined)
    focusManager.setFocused(undefined)
  }
}
