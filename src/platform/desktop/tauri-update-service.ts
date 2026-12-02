import type {
  CheckForUpdatesOptions,
  UpdateListener,
  UpdateService,
  UpdateState,
} from '@app/services/update-service'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import {
  type EventCallback,
  listen as tauriListen,
  type UnlistenFn,
} from '@tauri-apps/api/event'

export const UPDATER_PROGRESS_EVENT = 'app://updater-progress' as const

const DEFAULT_STARTUP_DELAY_MS = 10 * 1000
const DEFAULT_POLL_INTERVAL_MS = 4 * 60 * 60 * 1000

export interface DesktopUpdaterStatusResult {
  readonly configured: boolean
  readonly currentVersion: string
}

export type DesktopCheckForUpdateResult =
  | {
      readonly status: 'unconfigured'
      readonly currentVersion: string
    }
  | {
      readonly status: 'up-to-date'
      readonly currentVersion: string
    }
  | {
      readonly status: 'available'
      readonly currentVersion: string
      readonly nextVersion: string
      readonly notes?: string | null
    }

export interface DesktopUpdaterProgressPayload {
  readonly downloadedBytes: number
  readonly totalBytes: number | null
  readonly finished?: boolean
}

export type TauriUpdaterCommand =
  | 'desktop_updater_status'
  | 'desktop_check_for_update'
  | 'desktop_install_update'

export type TauriUpdaterInvoke = <T>(command: TauriUpdaterCommand) => Promise<T>

export type TauriUpdaterListen = (
  event: typeof UPDATER_PROGRESS_EVENT,
  listener: EventCallback<DesktopUpdaterProgressPayload>,
) => Promise<UnlistenFn>

export interface CreateTauriUpdateServiceOptions {
  readonly invoke?: TauriUpdaterInvoke
  readonly listen?: TauriUpdaterListen
  readonly startupDelayMs?: number
  readonly pollIntervalMs?: number
  readonly setTimeout?: (callback: () => void, ms: number) => unknown
  readonly clearTimeout?: (handle: unknown) => void
  readonly setInterval?: (callback: () => void, ms: number) => unknown
  readonly clearInterval?: (handle: unknown) => void
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim()
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error.trim()
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string' &&
    (error as { message: string }).message.trim().length > 0
  ) {
    return (error as { message: string }).message.trim()
  }
  return fallback
}

function parseProgressPayload(
  value: unknown,
): DesktopUpdaterProgressPayload | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (
    typeof record.downloadedBytes !== 'number' ||
    !Number.isFinite(record.downloadedBytes) ||
    record.downloadedBytes < 0
  ) {
    return null
  }
  const totalBytes =
    record.totalBytes === null || record.totalBytes === undefined
      ? null
      : typeof record.totalBytes === 'number' &&
          Number.isFinite(record.totalBytes) &&
          record.totalBytes >= 0
        ? record.totalBytes
        : null
  const finished = record.finished === true

  return {
    downloadedBytes: record.downloadedBytes,
    totalBytes,
    ...(finished ? { finished: true } : {}),
  }
}

export function createTauriUpdateService(
  options: CreateTauriUpdateServiceOptions = {},
): UpdateService {
  const invoke: TauriUpdaterInvoke =
    options.invoke ?? (tauriInvoke as TauriUpdaterInvoke)
  const listen: TauriUpdaterListen =
    options.listen ?? (tauriListen as TauriUpdaterListen)
  const startupDelayMs = options.startupDelayMs ?? DEFAULT_STARTUP_DELAY_MS
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  const setTimeoutFn =
    options.setTimeout ??
    ((callback: () => void, ms: number) => globalThis.setTimeout(callback, ms))
  const clearTimeoutFn =
    options.clearTimeout ??
    ((handle: unknown) =>
      globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>))
  const setIntervalFn =
    options.setInterval ??
    ((callback: () => void, ms: number) => globalThis.setInterval(callback, ms))
  const clearIntervalFn =
    options.clearInterval ??
    ((handle: unknown) =>
      globalThis.clearInterval(handle as ReturnType<typeof setInterval>))

  let currentVersion: string | null =
    typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : null
  let configured: boolean | null = null
  let state: UpdateState = {
    status: 'idle',
    currentVersion,
  }
  let dismissedVersion: string | null = null
  let inFlightCheck: Promise<void> | null = null
  let inFlightCheckManual = false
  let inFlightInstall: Promise<void> | null = null
  let activeProgressUnlisten: UnlistenFn | null = null
  let startupTimeoutHandle: unknown = null
  let pollIntervalHandle: unknown = null
  let sessionId = 0
  let activeCleanup: (() => void) | null = null
  const subscribers = new Set<UpdateListener>()

  const publish = (next: UpdateState) => {
    state = next
    for (const listener of subscribers) listener()
  }

  const clearScheduledTimers = () => {
    if (startupTimeoutHandle !== null) {
      clearTimeoutFn(startupTimeoutHandle)
      startupTimeoutHandle = null
    }
    if (pollIntervalHandle !== null) {
      clearIntervalFn(pollIntervalHandle)
      pollIntervalHandle = null
    }
  }

  const detachProgressListener = (target?: UnlistenFn) => {
    if (!activeProgressUnlisten) return
    if (target !== undefined && activeProgressUnlisten !== target) return
    const unlisten = activeProgressUnlisten
    activeProgressUnlisten = null
    try {
      unlisten()
    } catch {}
  }

  const runCheck = (
    manual: boolean,
    requiredSessionId?: number,
  ): Promise<void> => {
    const checkSession = requiredSessionId ?? sessionId
    if (checkSession !== sessionId) {
      return Promise.resolve()
    }
    if (configured === false || state.status === 'unconfigured') {
      return Promise.resolve()
    }
    if (state.status === 'downloading' || state.status === 'installing') {
      return Promise.resolve()
    }
    if (!manual && state.status === 'available') {
      return Promise.resolve()
    }

    if (inFlightCheck !== null) {
      if (manual && !inFlightCheckManual) {
        inFlightCheckManual = true
        publish({
          status: 'checking',
          manual: true,
          currentVersion,
        })
      }
      return inFlightCheck
    }

    inFlightCheckManual = manual
    publish({
      status: 'checking',
      manual,
      currentVersion,
    })

    let checkPromise: Promise<void> | null = null
    checkPromise = (async () => {
      try {
        const result = await invoke<DesktopCheckForUpdateResult>(
          'desktop_check_for_update',
        )
        if (checkSession !== sessionId) {
          return
        }

        const isManual = inFlightCheckManual
        if (result.currentVersion.trim().length > 0) {
          currentVersion = result.currentVersion.trim()
        }

        if (result.status === 'unconfigured') {
          configured = false
          clearScheduledTimers()
          publish({
            status: 'unconfigured',
            currentVersion,
          })
          return
        }

        configured = true

        if (result.status === 'up-to-date') {
          publish({
            status: 'up-to-date',
            manual: isManual,
            currentVersion,
          })
          return
        }

        const nextVersion = result.nextVersion.trim() || null
        if (
          !isManual &&
          dismissedVersion !== null &&
          nextVersion === dismissedVersion
        ) {
          publish({
            status: 'idle',
            currentVersion,
          })
          return
        }

        dismissedVersion = null
        publish({
          status: 'available',
          actionKind: 'install',
          currentVersion,
          nextVersion,
          notes: result.notes ?? null,
        })
      } catch (error) {
        if (checkSession !== sessionId) {
          return
        }
        publish({
          status: 'error',
          manual: inFlightCheckManual,
          message: extractErrorMessage(error, 'Could not check for updates.'),
          currentVersion,
        })
      } finally {
        if (inFlightCheck === checkPromise) {
          inFlightCheck = null
          inFlightCheckManual = false
        }
      }
    })()

    inFlightCheck = checkPromise
    return checkPromise
  }

  return {
    capabilities: {
      canCheckManually: true,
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
      if (activeCleanup !== null) return activeCleanup

      sessionId += 1
      const currentSession = sessionId
      inFlightCheck = null
      inFlightCheckManual = false
      inFlightInstall = null
      if (
        state.status === 'checking' ||
        state.status === 'downloading' ||
        state.status === 'installing'
      ) {
        publish({
          status: 'idle',
          currentVersion,
        })
      }

      void invoke<DesktopUpdaterStatusResult>('desktop_updater_status')
        .then((result) => {
          if (currentSession !== sessionId) return
          if (result.currentVersion.trim().length > 0) {
            currentVersion = result.currentVersion.trim()
          }
          configured = result.configured

          if (!result.configured) {
            clearScheduledTimers()
            publish({
              status: 'unconfigured',
              currentVersion,
            })
            return
          }

          if (state.status === 'idle') {
            publish({
              status: 'idle',
              currentVersion,
            })
          }

          startupTimeoutHandle = setTimeoutFn(() => {
            startupTimeoutHandle = null
            if (currentSession !== sessionId) return
            void runCheck(false, currentSession)
          }, startupDelayMs)

          pollIntervalHandle = setIntervalFn(() => {
            if (currentSession !== sessionId) return
            void runCheck(false, currentSession)
          }, pollIntervalMs)
        })
        .catch(() => {
          // Keep the updater dormant if startup status cannot be queried.
        })

      let stopped = false
      const stop = () => {
        if (stopped) return
        stopped = true
        sessionId += 1
        activeCleanup = null
        inFlightCheck = null
        inFlightCheckManual = false
        inFlightInstall = null
        clearScheduledTimers()
        detachProgressListener()
      }

      activeCleanup = stop
      return stop
    },
    async checkForUpdates(checkOptions?: CheckForUpdatesOptions) {
      await runCheck(checkOptions?.manual === true, sessionId)
    },
    async applyUpdate() {
      if (inFlightInstall !== null) return inFlightInstall
      if (state.status !== 'available') return

      const versionAtStart = state.currentVersion
      const nextVersion = state.nextVersion
      const installSession = sessionId

      let installPromise: Promise<void> | null = null
      installPromise = (async () => {
        publish({
          status: 'downloading',
          actionKind: 'install',
          currentVersion: versionAtStart,
          nextVersion,
          progress: {
            downloadedBytes: 0,
            totalBytes: null,
          },
        })

        let installActive = true
        let markedInstalling = false
        let ownedUnlisten: UnlistenFn | null = null
        try {
          try {
            const unlisten = await listen(UPDATER_PROGRESS_EVENT, (event) => {
              if (!installActive || installSession !== sessionId) return
              const progress = parseProgressPayload(event.payload)
              if (!progress) return
              if (progress.finished) {
                markedInstalling = true
                publish({
                  status: 'installing',
                  actionKind: 'install',
                  currentVersion: versionAtStart,
                  nextVersion,
                })
                return
              }
              publish({
                status: 'downloading',
                actionKind: 'install',
                currentVersion: versionAtStart,
                nextVersion,
                progress: {
                  downloadedBytes: progress.downloadedBytes,
                  totalBytes: progress.totalBytes,
                },
              })
            })
            if (installActive && installSession === sessionId) {
              ownedUnlisten = unlisten
              activeProgressUnlisten = unlisten
            } else {
              try {
                unlisten()
              } catch {}
            }
          } catch {
            // Progress events are best-effort; continue installation.
          }

          if (installSession !== sessionId) return

          await invoke<void>('desktop_install_update')

          if (installSession === sessionId && !markedInstalling) {
            publish({
              status: 'installing',
              actionKind: 'install',
              currentVersion: versionAtStart,
              nextVersion,
            })
          }
        } catch (error) {
          if (installSession === sessionId) {
            publish({
              status: 'error',
              manual: true,
              message: extractErrorMessage(error, 'Could not install update.'),
              currentVersion: versionAtStart,
            })
          }
        } finally {
          installActive = false
          if (ownedUnlisten !== null) {
            detachProgressListener(ownedUnlisten)
          }
          if (inFlightInstall === installPromise) {
            inFlightInstall = null
          }
        }
      })()

      inFlightInstall = installPromise
      return installPromise
    },
    dismiss() {
      if (state.status !== 'available') return
      dismissedVersion = state.nextVersion
      publish({
        status: 'idle',
        currentVersion: state.currentVersion,
      })
    },
  }
}
