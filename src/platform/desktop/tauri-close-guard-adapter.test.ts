import { createCloseGuardService } from '@app/services/close-guard-service'
import type { EventCallback, UnlistenFn } from '@tauri-apps/api/event'
import { describe, expect, test, vi } from 'vitest'

import {
  CLOSE_REQUESTED_EVENT,
  createTauriCloseGuardAdapter,
  type TauriCloseGuardInvoke,
  type TauriCloseGuardListen,
} from './tauri-close-guard-adapter'

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('createTauriCloseGuardAdapter', () => {
  test('syncs desktop_set_close_guard, listens for app://close-requested, and invokes desktop_confirm_close', async () => {
    const invoke = vi.fn<TauriCloseGuardInvoke>(async () => {})
    let closeRequestedHandler: EventCallback<unknown> | undefined
    const unlistenSpy = vi.fn()
    const listen = vi.fn<TauriCloseGuardListen>(async (event, handler) => {
      expect(event).toBe(CLOSE_REQUESTED_EVENT)
      closeRequestedHandler = handler
      return unlistenSpy
    })

    const service = createCloseGuardService(
      createTauriCloseGuardAdapter({ invoke, listen }),
    )
    const onCloseRequested = vi.fn()
    const unsubscribe = service.subscribeCloseRequested(onCloseRequested)

    await Promise.resolve()

    const releaseFirst = service.register()
    const releaseSecond = service.register()
    await Promise.resolve()

    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenNthCalledWith(1, 'desktop_set_close_guard', {
      active: true,
    })

    closeRequestedHandler?.({
      event: CLOSE_REQUESTED_EVENT,
      id: 1,
      payload: null,
    })
    expect(onCloseRequested).toHaveBeenCalledTimes(1)

    await service.confirmClose()
    expect(invoke).toHaveBeenNthCalledWith(2, 'desktop_confirm_close')

    releaseFirst()
    await Promise.resolve()
    expect(invoke).toHaveBeenCalledTimes(2)

    releaseSecond()
    await Promise.resolve()
    expect(invoke).toHaveBeenCalledTimes(3)
    expect(invoke).toHaveBeenNthCalledWith(3, 'desktop_set_close_guard', {
      active: false,
    })

    unsubscribe()
    expect(unlistenSpy).toHaveBeenCalledTimes(1)
  })

  test('serializes overlapping guard toggles so Rust receives the latest active state', async () => {
    const firstCall = createDeferred<void>()
    const calls: Array<{ command: string; args?: Record<string, unknown> }> = []
    const invoke = vi.fn<TauriCloseGuardInvoke>(async (command, args) => {
      calls.push({ command, args })
      if (calls.length === 1) {
        await firstCall.promise
      }
    })

    const service = createCloseGuardService(
      createTauriCloseGuardAdapter({ invoke }),
    )

    const release = service.register()
    release()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
    ])

    firstCall.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      { command: 'desktop_set_close_guard', args: { active: false } },
    ])
  })

  test('cleans up listener if unsubscribed before Tauri listen resolves', async () => {
    const deferredListen = createDeferred<UnlistenFn>()
    const unlistenSpy = vi.fn()
    const listen = vi.fn<TauriCloseGuardListen>(() => deferredListen.promise)

    const service = createCloseGuardService(
      createTauriCloseGuardAdapter({ listen }),
    )
    const onCloseRequested = vi.fn()
    const unsubscribe = service.subscribeCloseRequested(onCloseRequested)

    unsubscribe()
    deferredListen.resolve(unlistenSpy)
    await Promise.resolve()

    expect(unlistenSpy).toHaveBeenCalledTimes(1)
    expect(onCloseRequested).not.toHaveBeenCalled()
  })

  test('cancelClose re-syncs desktop_set_close_guard with the current active state and serializes with release', async () => {
    const cancelCall = createDeferred<void>()
    const calls: Array<{ command: string; args?: Record<string, unknown> }> = []
    const invoke = vi.fn<TauriCloseGuardInvoke>(async (command, args) => {
      calls.push({ command, args })
      if (calls.length === 2) {
        await cancelCall.promise
      }
    })

    const service = createCloseGuardService(
      createTauriCloseGuardAdapter({ invoke }),
    )

    const release = service.register()
    await Promise.resolve()
    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
    ])

    // Clicking "Keep editing" while guarded re-sends active: true so Rust drops pending_action.
    service.cancelClose()
    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      { command: 'desktop_set_close_guard', args: { active: true } },
    ])

    // Releasing the guard while cancelClose is in flight still lands active: false last.
    release()
    cancelCall.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      { command: 'desktop_set_close_guard', args: { active: true } },
      { command: 'desktop_set_close_guard', args: { active: false } },
    ])
  })
})
