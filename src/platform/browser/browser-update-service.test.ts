import { describe, expect, test, vi } from 'vitest'

import { createBrowserUpdateService } from './browser-update-service'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function flushAsyncWork(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('createBrowserUpdateService', () => {
  test('exposes canCheckManually: false and stays dormant in dev mode by default', async () => {
    const fetchSpy = vi.fn<typeof fetch>()
    const setIntervalSpy = vi.fn()
    const subscribeVisibilitySpy = vi.fn(() => () => {})
    const subscribePreloadErrorSpy = vi.fn(() => () => {})

    const service = createBrowserUpdateService({
      fetch: fetchSpy,
      setInterval: setIntervalSpy,
      subscribeVisibility: subscribeVisibilitySpy,
      subscribePreloadError: subscribePreloadErrorSpy,
    })

    expect(service.capabilities).toEqual({ canCheckManually: false })
    expect(service.getState().status).toBe('idle')

    const stop = service.start()
    await service.checkForUpdates()
    stop()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(setIntervalSpy).not.toHaveBeenCalled()
    expect(subscribeVisibilitySpy).not.toHaveBeenCalled()
    expect(subscribePreloadErrorSpy).not.toHaveBeenCalled()
    expect(service.getState().status).toBe('idle')
  })

  test('detects a buildId mismatch from version.json using cache: no-store and transitions to available', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        buildId: '1.1.0-abc',
        version: '1.1.0',
        builtAt: '2026-01-02T00:00:00.000Z',
      }),
    )
    const listener = vi.fn()

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: '1.0.0-old',
      currentVersion: '1.0.0',
      baseUrl: '/app',
      fetch: fetchSpy,
    })

    const unsubscribe = service.subscribe(listener)
    await service.checkForUpdates()
    unsubscribe()

    expect(fetchSpy).toHaveBeenCalledWith(
      '/app/version.json',
      expect.objectContaining({
        cache: 'no-store',
        signal: expect.any(AbortSignal),
      }),
    )
    expect(listener).toHaveBeenCalledTimes(1)
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: '1.1.0',
    })
  })

  test('stays idle when manifest buildId matches the running bundle', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        buildId: '1.0.0-same',
        version: '1.0.0',
        builtAt: '2026-01-01T00:00:00.000Z',
      }),
    )
    const listener = vi.fn()

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: '1.0.0-same',
      currentVersion: '1.0.0',
      fetch: fetchSpy,
    })

    service.subscribe(listener)
    await service.checkForUpdates()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(listener).not.toHaveBeenCalled()
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })
  })

  test('polls on interval, throttles visibility checks, and cleans up on stop', async () => {
    let currentTime = 1_000
    const hooks: {
      onInterval?: () => void
      onVisibility?: (visible: boolean) => void
    } = {}
    const clearIntervalSpy = vi.fn()
    const unsubscribeVisibilitySpy = vi.fn()
    const unsubscribePreloadSpy = vi.fn()

    const fetchSpy = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        buildId: 'build-1',
        version: '1.0.0',
      }),
    )

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      pollIntervalMs: 300_000,
      visibilityThrottleMs: 30_000,
      now: () => currentTime,
      fetch: fetchSpy,
      setInterval: (cb) => {
        hooks.onInterval = cb
        return 'timer-1'
      },
      clearInterval: clearIntervalSpy,
      subscribeVisibility: (listener) => {
        hooks.onVisibility = listener
        return unsubscribeVisibilitySpy
      },
      subscribePreloadError: () => unsubscribePreloadSpy,
    })

    const stop = service.start()
    expect(fetchSpy).toHaveBeenCalledTimes(0)

    // Hidden transitions do not poll
    hooks.onVisibility?.(false)
    await flushAsyncWork()
    expect(fetchSpy).toHaveBeenCalledTimes(0)

    // First visible return triggers a check
    hooks.onVisibility?.(true)
    await flushAsyncWork()
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    // Subsequent visible return within 30s is throttled
    currentTime += 15_000
    hooks.onVisibility?.(true)
    await flushAsyncWork()
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    // After throttle window passes, visible return polls again
    currentTime += 15_000
    hooks.onVisibility?.(true)
    await flushAsyncWork()
    expect(fetchSpy).toHaveBeenCalledTimes(2)

    // Periodic interval triggers a poll
    currentTime += 300_000
    hooks.onInterval?.()
    await flushAsyncWork()
    expect(fetchSpy).toHaveBeenCalledTimes(3)

    // Cleanup unregisters interval and listeners
    stop()
    expect(clearIntervalSpy).toHaveBeenCalledWith('timer-1')
    expect(unsubscribeVisibilitySpy).toHaveBeenCalledTimes(1)
    expect(unsubscribePreloadSpy).toHaveBeenCalledTimes(1)
  })

  test('transitions immediately to available on vite:preloadError', () => {
    const hooks: { onPreloadError?: () => void } = {}
    const listener = vi.fn()

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      setInterval: () => 'timer',
      clearInterval: () => {},
      subscribeVisibility: () => () => {},
      subscribePreloadError: (cb) => {
        hooks.onPreloadError = cb
        return () => {}
      },
    })

    service.subscribe(listener)
    const stop = service.start()

    hooks.onPreloadError?.()

    expect(listener).toHaveBeenCalledTimes(1)
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: null,
    })

    stop()
  })

  test('handles native window vite:preloadError event and prevents default crash', () => {
    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      setInterval: () => 'timer',
      clearInterval: () => {},
      subscribeVisibility: () => () => {},
    })

    const stop = service.start()
    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: null,
    })

    stop()
  })

  test('stays silent on network, HTTP, and JSON parse errors during background checks', async () => {
    const responses: Array<() => Promise<Response>> = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.resolve(new Response('Not found', { status: 404 })),
      () =>
        Promise.resolve(
          new Response('not-json', {
            status: 200,
            headers: { 'content-type': 'text/html' },
          }),
        ),
      () => Promise.resolve(jsonResponse({ version: '1.2.0' })),
    ]
    let index = 0
    const fetchSpy = vi.fn<typeof fetch>(() => {
      const next = responses[index]
      index += 1
      return next()
    })
    const listener = vi.fn()

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      fetch: fetchSpy,
    })

    service.subscribe(listener)
    for (let i = 0; i < responses.length; i += 1) {
      await service.checkForUpdates()
    }

    expect(fetchSpy).toHaveBeenCalledTimes(responses.length)
    expect(listener).not.toHaveBeenCalled()
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })
  })

  test('suppresses dismissed buildId and re-notifies when a newer buildId or preload error arrives', async () => {
    let manifest = { buildId: 'build-2', version: '1.1.0' }
    const hooks: { onPreloadError?: () => void } = {}

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      fetch: vi.fn<typeof fetch>(async () => jsonResponse(manifest)),
      setInterval: () => 'timer',
      clearInterval: () => {},
      subscribeVisibility: () => () => {},
      subscribePreloadError: (cb) => {
        hooks.onPreloadError = cb
        return () => {}
      },
    })

    const stop = service.start()

    // First deploy detected
    await service.checkForUpdates()
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: '1.1.0',
    })

    // User dismisses build-2 -> returns to idle
    service.dismiss()
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })

    // Subsequent poll still seeing build-2 stays dismissed
    await service.checkForUpdates()
    expect(service.getState().status).toBe('idle')

    // Newer deploy build-3 re-notifies
    manifest = { buildId: 'build-3', version: '1.2.0' }
    await service.checkForUpdates()
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: '1.2.0',
    })

    // Dismissing build-3 and hitting vite:preloadError re-notifies immediately
    service.dismiss()
    expect(service.getState().status).toBe('idle')
    hooks.onPreloadError?.()
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: null,
    })

    stop()
  })

  test('aborts a stalled fetch on timeout, ignores its late resolution, and recovers on subsequent checks', async () => {
    const signals: AbortSignal[] = []
    const stalled: { resolve?: (response: Response) => void } = {}
    const timeoutCallbacks: Array<() => void> = []
    const clearTimeoutSpy = vi.fn()
    let callCount = 0

    const fetchSpy = vi.fn<typeof fetch>((_input, init) => {
      callCount += 1
      if (init?.signal) {
        signals.push(init.signal)
      }
      if (callCount === 1) {
        // Never settles on abort to verify Promise.race + timedOut guard
        return new Promise<Response>((resolve) => {
          stalled.resolve = resolve
        })
      }
      return Promise.resolve(
        jsonResponse({
          buildId: 'build-2',
          version: '1.1.0',
        }),
      )
    })

    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      currentVersion: '1.0.0',
      fetchTimeoutMs: 5_000,
      fetch: fetchSpy,
      setTimeout: (cb) => {
        timeoutCallbacks.push(cb)
        return `timeout-${timeoutCallbacks.length}`
      },
      clearTimeout: clearTimeoutSpy,
    })

    const firstCheck = service.checkForUpdates()
    const deduplicatedCheck = service.checkForUpdates()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(signals[0]?.aborted).toBe(false)

    // Timeout aborts the stalled request and clears inFlightCheck
    timeoutCallbacks[0]?.()
    await Promise.all([firstCheck, deduplicatedCheck])
    expect(signals[0]?.aborted).toBe(true)
    expect(service.getState().status).toBe('idle')

    // Even if the timed-out fetch later resolves, stale data is ignored
    stalled.resolve?.(
      jsonResponse({
        buildId: 'stale-build',
        version: '0.9.9',
      }),
    )
    await flushAsyncWork()
    expect(service.getState().status).toBe('idle')

    // Subsequent check issues a fresh fetch and detects the update
    await service.checkForUpdates()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(clearTimeoutSpy).toHaveBeenCalledWith('timeout-2')
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'reload',
      currentVersion: '1.0.0',
      nextVersion: '1.1.0',
    })
  })

  test('calls reload when applyUpdate() is invoked', async () => {
    const reloadSpy = vi.fn()
    const service = createBrowserUpdateService({
      enabled: true,
      buildId: 'build-1',
      reload: reloadSpy,
    })

    await service.applyUpdate()
    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })
})
