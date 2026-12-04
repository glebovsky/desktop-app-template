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

export function createTauriCloseGuardAdapter(
  options: CreateTauriCloseGuardAdapterOptions = {},
): CloseGuardAdapter {
  const invoke: TauriCloseGuardInvoke =
    options.invoke ?? (tauriInvoke as TauriCloseGuardInvoke)
  const listen: TauriCloseGuardListen =
    options.listen ?? (tauriListen as TauriCloseGuardListen)

  let desiredActive = false
  let desiredRevision = 0
  let syncing = false

  const syncGuardState = () => {
    if (syncing) return
    syncing = true

    const run = async () => {
      try {
        while (true) {
          const revision = desiredRevision
          const target = desiredActive
          await invoke('desktop_set_close_guard', { active: target })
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
        void listen(CLOSE_REQUESTED_EVENT, () => {
          if (!subscribed) return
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
      await invoke('desktop_confirm_close')
    },

    cancelClose() {
      desiredRevision += 1
      syncGuardState()
    },
  }
}
