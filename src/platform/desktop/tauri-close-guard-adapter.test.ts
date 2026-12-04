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
  test('syncs desktop_set_close_guard, listens for app://close-requested, and invokes desktop_confirm_close with requestId', async () => {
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
      payload: { requestId: 1 },
    })
    expect(onCloseRequested).toHaveBeenCalledTimes(1)

    await service.confirmClose()
    expect(invoke).toHaveBeenNthCalledWith(2, 'desktop_confirm_close', {
      requestId: 1,
    })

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

  test('cancelClose sends cancelRequestId for the intercepted request and preserves newer request confirmation', async () => {
    const cancelACall = createDeferred<void>()
    const calls: Array<{ command: string; args?: Record<string, unknown> }> = []
    const invoke = vi.fn<TauriCloseGuardInvoke>(async (command, args) => {
      calls.push({ command, args })
      if (
        command === 'desktop_set_close_guard' &&
        args?.cancelRequestId === 1
      ) {
        await cancelACall.promise
      }
    })
    let closeRequestedHandler: EventCallback<unknown> | undefined
    const listen = vi.fn<TauriCloseGuardListen>(async (_event, handler) => {
      closeRequestedHandler = handler
      return () => {}
    })

    const service = createCloseGuardService(
      createTauriCloseGuardAdapter({ invoke, listen }),
    )
    const unsubscribe = service.subscribeCloseRequested(() => {})
    await Promise.resolve()

    const release = service.register()
    await Promise.resolve()
    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
    ])

    // Close A (requestId 1) is intercepted, then cancelled by Keep editing.
    closeRequestedHandler?.({
      event: CLOSE_REQUESTED_EVENT,
      id: 1,
      payload: { requestId: 1 },
    })
    service.cancelClose()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      {
        command: 'desktop_set_close_guard',
        args: { active: true, cancelRequestId: 1 },
      },
    ])

    // While cancel for A is still in flight, close B (requestId 2) arrives and is confirmed.
    closeRequestedHandler?.({
      event: CLOSE_REQUESTED_EVENT,
      id: 2,
      payload: { requestId: 2 },
    })
    await service.confirmClose()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      {
        command: 'desktop_set_close_guard',
        args: { active: true, cancelRequestId: 1 },
      },
      { command: 'desktop_confirm_close', args: { requestId: 2 } },
    ])

    // Releasing the guard while cancel A finishes still lands active: false last.
    release()
    cancelACall.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(calls).toEqual([
      { command: 'desktop_set_close_guard', args: { active: true } },
      {
        command: 'desktop_set_close_guard',
        args: { active: true, cancelRequestId: 1 },
      },
      { command: 'desktop_confirm_close', args: { requestId: 2 } },
      { command: 'desktop_set_close_guard', args: { active: false } },
    ])

    unsubscribe()
  })
})
