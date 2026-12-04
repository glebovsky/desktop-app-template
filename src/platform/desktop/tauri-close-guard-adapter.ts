import type { CloseGuardAdapter } from '@app/services/close-guard-service'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'
import {
  type EventCallback,
  listen as tauriListen,
  type UnlistenFn,
} from '@tauri-apps/api/event'

export const CLOSE_REQUESTED_EVENT = 'app://close-requested' as const

export type TauriCloseGuardCommand =
  | 'desktop_set_close_guard'
  | 'desktop_confirm_close'

export type TauriCloseGuardInvoke = (
  command: TauriCloseGuardCommand,
  args?: Record<string, unknown>,
) => Promise<void>

export type TauriCloseGuardListen = (
  event: typeof CLOSE_REQUESTED_EVENT,
  listener: EventCallback<unknown>,
) => Promise<UnlistenFn>

export interface CreateTauriCloseGuardAdapterOptions {
  readonly invoke?: TauriCloseGuardInvoke
  readonly listen?: TauriCloseGuardListen
}

function parseRequestId(payload: unknown): number | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined
  const record = payload as Record<string, unknown>
  if (
    typeof record.requestId === 'number' &&
    Number.isSafeInteger(record.requestId) &&
    record.requestId > 0
  ) {
    return record.requestId
  }
  return undefined
}

export function createTauriCloseGuardAdapter(
  options: CreateTauriCloseGuardAdapterOptions = {},
): CloseGuardAdapter {
  const invoke: TauriCloseGuardInvoke =
    options.invoke ?? (tauriInvoke as TauriCloseGuardInvoke)
  const listen: TauriCloseGuardListen =
    options.listen ?? (tauriListen as TauriCloseGuardListen)

  let desiredActive = false
  let desiredRevision = 0
  let pendingRequestId: number | undefined
  let pendingCancelRequestId: number | undefined
  let syncing = false

  const syncGuardState = () => {
    if (syncing) return
    syncing = true

    const run = async () => {
      try {
        while (true) {
          const revision = desiredRevision
          const target = desiredActive
          const cancelRequestId = pendingCancelRequestId
          pendingCancelRequestId = undefined

          await invoke(
            'desktop_set_close_guard',
            cancelRequestId !== undefined
              ? { active: target, cancelRequestId }
              : { active: target },
          )

          if (desiredRevision === revision) break
        }
      } catch {
        // Best-effort sync; avoid unhandled rejections if desktop IPC is unavailable.
      } finally {
        syncing = false
      }
    }

    void run()
  }

  return {
    setActive(active) {
      desiredActive = active
      if (!active) {
        pendingRequestId = undefined
      }
      desiredRevision += 1
      syncGuardState()
    },

    subscribeCloseRequested(listener) {
      let subscribed = true
      let activeUnlisten: UnlistenFn | undefined

      const safelyUnlisten = (unlisten: UnlistenFn) => {
        try {
          unlisten()
        } catch {}
      }

      try {
        void listen(CLOSE_REQUESTED_EVENT, ({ payload }) => {
          if (!subscribed) return
          pendingRequestId = parseRequestId(payload)
          listener()
        })
          .then((unlisten) => {
            if (subscribed) {
              activeUnlisten = unlisten
            } else {
              safelyUnlisten(unlisten)
            }
          })
          .catch(() => {})
      } catch {}

      return () => {
        if (!subscribed) return
        subscribed = false
        if (activeUnlisten !== undefined) {
          const unlisten = activeUnlisten
          activeUnlisten = undefined
          safelyUnlisten(unlisten)
        }
      }
    },

    async confirmClose() {
      const requestId = pendingRequestId
      pendingRequestId = undefined
      await invoke(
        'desktop_confirm_close',
        requestId !== undefined ? { requestId } : undefined,
      )
    },

    cancelClose() {
      if (pendingRequestId === undefined) return
      pendingCancelRequestId = pendingRequestId
      pendingRequestId = undefined
      desiredRevision += 1
      syncGuardState()
    },
  }
}
