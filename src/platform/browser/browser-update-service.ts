import type {
  UpdateListener,
  UpdateService,
  UpdateState,
} from '@app/services/update-service'

const DEFAULT_POLL_INTERVAL_MS = 5 * 60 * 1000
const DEFAULT_VISIBILITY_THROTTLE_MS = 30 * 1000
const DEFAULT_FETCH_TIMEOUT_MS = 10 * 1000

export interface BrowserUpdateServiceOptions {
  readonly enabled?: boolean
  readonly buildId?: string
  readonly currentVersion?: string | null
  readonly baseUrl?: string
  readonly pollIntervalMs?: number
  readonly visibilityThrottleMs?: number
  readonly fetchTimeoutMs?: number
  readonly fetch?: typeof fetch
  readonly now?: () => number
  readonly setInterval?: (callback: () => void, ms: number) => unknown
  readonly clearInterval?: (handle: unknown) => void
  readonly setTimeout?: (callback: () => void, ms: number) => unknown
  readonly clearTimeout?: (handle: unknown) => void
  readonly subscribeVisibility?: (
    listener: (visible: boolean) => void,
  ) => () => void
  readonly subscribePreloadError?: (listener: () => void) => () => void
  readonly reload?: () => void
}

interface ParsedBuildManifest {
  readonly buildId: string
  readonly version: string | null
}

function resolveManifestUrl(baseUrl: string): string {
  return baseUrl.endsWith('/')
    ? `${baseUrl}version.json`
    : `${baseUrl}/version.json`
}

function parseBuildManifest(value: unknown): ParsedBuildManifest | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (typeof record.buildId !== 'string') return null
  const nextBuildId = record.buildId.trim()
  if (nextBuildId.length === 0) return null

  const nextVersion =
    typeof record.version === 'string' && record.version.trim().length > 0
      ? record.version.trim()
      : null

  return {
    buildId: nextBuildId,
    version: nextVersion,
  }
}

function defaultSubscribeVisibility(
  listener: (visible: boolean) => void,
): () => void {
  if (typeof document === 'undefined') return () => {}
  const onVisibilityChange = () => {
    listener(document.visibilityState === 'visible')
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  return () => {
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

function defaultSubscribePreloadError(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const onPreloadError = (event: Event) => {
    event.preventDefault()
    listener()
  }
  window.addEventListener('vite:preloadError', onPreloadError)
  return () => {
    window.removeEventListener('vite:preloadError', onPreloadError)
  }
}

function defaultReload(): void {
  if (typeof window !== 'undefined') {
    window.location.reload()
  }
}

export function createBrowserUpdateService(
  options: BrowserUpdateServiceOptions = {},
): UpdateService {
  const buildId =
    options.buildId ??
    (typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev')
  const currentVersion =
    options.currentVersion !== undefined
      ? options.currentVersion
      : typeof __APP_VERSION__ === 'string'
        ? __APP_VERSION__
        : null
  const enabled = options.enabled ?? (!import.meta.env.DEV && buildId !== 'dev')
  const manifestUrl = resolveManifestUrl(
    options.baseUrl ?? import.meta.env.BASE_URL ?? '/',
  )
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  const visibilityThrottleMs =
    options.visibilityThrottleMs ?? DEFAULT_VISIBILITY_THROTTLE_MS
  const fetchTimeoutMs = options.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS
  const fetchFn: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const now = options.now ?? (() => Date.now())
  const setIntervalFn =
    options.setInterval ??
    ((callback: () => void, ms: number) => globalThis.setInterval(callback, ms))
  const clearIntervalFn =
    options.clearInterval ??
    ((handle: unknown) =>
      globalThis.clearInterval(handle as ReturnType<typeof setInterval>))
  const setTimeoutFn =
    options.setTimeout ??
    ((callback: () => void, ms: number) => globalThis.setTimeout(callback, ms))
  const clearTimeoutFn =
    options.clearTimeout ??
    ((handle: unknown) =>
      globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>))
  const subscribeVisibility =
    options.subscribeVisibility ?? defaultSubscribeVisibility
  const subscribePreloadError =
    options.subscribePreloadError ?? defaultSubscribePreloadError
  const reload = options.reload ?? defaultReload

  let state: UpdateState = {
    status: 'idle',
    currentVersion,
  }
  let latestDetectedBuildId: string | null = null
  let dismissedBuildId: string | null = null
  let lastCheckAt: number | null = null
  let inFlightCheck: Promise<void> | null = null
  let sessionId = 0
  let activeCleanup: (() => void) | null = null
  const subscribers = new Set<UpdateListener>()

  const publish = (next: UpdateState) => {
    state = next
    for (const listener of subscribers) listener()
  }

  const runCheck = (requiredSessionId?: number): Promise<void> => {
    if (!enabled) return Promise.resolve()
    if (inFlightCheck !== null) return inFlightCheck

    lastCheckAt = now()
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null
    let timeoutHandle: unknown = null
    let timedOut = false
    let checkPromise: Promise<void> | null = null

    const fetchAndApply = async (): Promise<void> => {
      const response = await fetchFn(manifestUrl, {
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
      })
      if (!response.ok || timedOut) return

      const manifest = parseBuildManifest(await response.json())
      if (manifest === null || timedOut) return

      if (requiredSessionId !== undefined && requiredSessionId !== sessionId) {
        return
      }

      if (manifest.buildId === buildId) {
        return
      }

      latestDetectedBuildId = manifest.buildId
      if (dismissedBuildId === manifest.buildId) {
        return
      }

      dismissedBuildId = null
      if (
        state.status === 'available' &&
        state.actionKind === 'reload' &&
        state.currentVersion === currentVersion &&
        state.nextVersion === manifest.version
      ) {
        return
      }

      publish({
        status: 'available',
        actionKind: 'reload',
        currentVersion,
        nextVersion: manifest.version,
      })
    }

    const timeoutPromise = new Promise<void>((resolve) => {
      timeoutHandle = setTimeoutFn(() => {
        timedOut = true
        controller?.abort()
        resolve()
      }, fetchTimeoutMs)
    })

    checkPromise = (async () => {
      try {
        await Promise.race([
          fetchAndApply().catch(() => {
            // Silently ignore transient fetch, abort, network, or JSON parse failures.
          }),
          timeoutPromise,
        ])
      } finally {
        if (timeoutHandle !== null) {
          clearTimeoutFn(timeoutHandle)
          timeoutHandle = null
        }
        if (inFlightCheck === checkPromise) {
          inFlightCheck = null
        }
      }
    })()

    inFlightCheck = checkPromise
    return checkPromise
  }

  return {
    capabilities: {
      canCheckManually: false,
    },
    getState() {
      return state
    },
    subscribe(listener) {
      subscribers.add(listener)
      return () => {
        subscribers.delete(listener)
      }
    },
    start() {
      if (!enabled) return () => {}
      if (activeCleanup !== null) return activeCleanup

      sessionId += 1
      const currentSession = sessionId

      const intervalHandle = setIntervalFn(() => {
        void runCheck(currentSession)
      }, pollIntervalMs)

      const unsubscribeVisibility = subscribeVisibility((visible) => {
        if (!visible) return
        if (
          lastCheckAt !== null &&
          now() - lastCheckAt < visibilityThrottleMs
        ) {
          return
        }
        void runCheck(currentSession)
      })

      const unsubscribePreloadError = subscribePreloadError(() => {
        dismissedBuildId = null
        if (state.status === 'available') return
        publish({
          status: 'available',
          actionKind: 'reload',
          currentVersion,
          nextVersion: null,
        })
      })

      let stopped = false
      const stop = () => {
        if (stopped) return
        stopped = true
        sessionId += 1
        activeCleanup = null
        clearIntervalFn(intervalHandle)
        unsubscribeVisibility()
        unsubscribePreloadError()
      }

      activeCleanup = stop
      return stop
    },
    async checkForUpdates() {
      await runCheck()
    },
    async applyUpdate() {
      reload()
    },
    dismiss() {
      if (state.status !== 'available') return
      dismissedBuildId = latestDetectedBuildId
      publish({
        status: 'idle',
        currentVersion,
      })
    },
  }
}
