import {
  type ActivityListener,
  type ActivitySignal,
  createActivityService,
} from '@app/services/activity-service'
import {
  type ConnectivityListener,
  createConnectivityService,
} from '@app/services/connectivity-service'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  connectQueryManagers,
  createAppQueryClient,
  DEFAULT_QUERY_RETRY_COUNT,
  DEFAULT_QUERY_STALE_TIME_MS,
} from './query-client'

function createControlledConnectivity(initialOnline = true) {
  let online = initialOnline
  const listeners = new Set<ConnectivityListener>()
  const unsubscribed = vi.fn()

  const service = createConnectivityService({
    isOnline: () => online,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        unsubscribed()
      }
    },
  })

  return {
    service,
    unsubscribed,
    listenerCount: () => listeners.size,
    setOnline(next: boolean) {
      online = next
      for (const listener of listeners) listener(next)
    },
  }
}

function createControlledActivity() {
  const listeners = new Set<ActivityListener>()
  const unsubscribed = vi.fn()

  const service = createActivityService({
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        unsubscribed()
      }
    },
  })

  return {
    service,
    unsubscribed,
    listenerCount: () => listeners.size,
    emit(signal: ActivitySignal) {
      for (const listener of listeners) listener(signal)
    },
  }
}

describe('QueryClient defaults and manager wiring', () => {
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.()
    }
    onlineManager.setOnline(true)
    focusManager.setFocused(undefined)
  })

  test('creates QueryClient with deliberate staleTime, retry, and refetchOnWindowFocus defaults', () => {
    const client = createAppQueryClient()
    expect(client.getDefaultOptions().queries).toMatchObject({
      staleTime: DEFAULT_QUERY_STALE_TIME_MS,
      retry: DEFAULT_QUERY_RETRY_COUNT,
      refetchOnWindowFocus: true,
    })
  })

  test('connects onlineManager to ConnectivityService and pauses/resumes queries', async () => {
    const connectivity = createControlledConnectivity(false)
    const activity = createControlledActivity()
    const client = createAppQueryClient()
    client.mount()

    const disconnect = connectQueryManagers({
      connectivity: connectivity.service,
      activity: activity.service,
    })
    cleanups.push(() => {
      disconnect()
      client.unmount()
    })

    expect(onlineManager.isOnline()).toBe(false)

    const queryFn = vi.fn(async () => 'manifest-v1')
    const fetchPromise = client.fetchQuery({
      queryKey: ['connectivity-test'],
      queryFn,
    })

    // While offline, the query pauses without calling queryFn
    await Promise.resolve()
    const query = client
      .getQueryCache()
      .find({ queryKey: ['connectivity-test'] })
    expect(query?.state.fetchStatus).toBe('paused')
    expect(queryFn).not.toHaveBeenCalled()

    // Coming back online resumes and completes the query
    connectivity.setOnline(true)
    expect(onlineManager.isOnline()).toBe(true)
    await expect(fetchPromise).resolves.toBe('manifest-v1')
    expect(queryFn).toHaveBeenCalledTimes(1)

    // Going offline flips onlineManager back to false
    connectivity.setOnline(false)
    expect(onlineManager.isOnline()).toBe(false)
  })

  test('disconnecting while offline does not emit a synthetic reconnect or resume paused queries', async () => {
    const connectivity = createControlledConnectivity(false)
    const activity = createControlledActivity()
    const client = createAppQueryClient()
    client.mount()

    const disconnect = connectQueryManagers({
      connectivity: connectivity.service,
      activity: activity.service,
    })
    cleanups.push(() => {
      disconnect()
      client.unmount()
    })

    const queryFn = vi.fn(async () => 'should-not-run')
    const fetchPromise = client.fetchQuery({
      queryKey: ['offline-teardown-test'],
      queryFn,
    })
    void fetchPromise.catch(() => {})

    await Promise.resolve()
    const query = client
      .getQueryCache()
      .find({ queryKey: ['offline-teardown-test'] })
    expect(query?.state.fetchStatus).toBe('paused')
    expect(queryFn).not.toHaveBeenCalled()

    // Simulate QueryManagerBridge layout-effect cleanup running before QueryClientProvider unmounts
    disconnect()
    await Promise.resolve()
    await Promise.resolve()

    expect(onlineManager.isOnline()).toBe(false)
    expect(query?.state.fetchStatus).toBe('paused')
    expect(queryFn).not.toHaveBeenCalled()

    client.cancelQueries({ queryKey: ['offline-teardown-test'] })
    client.unmount()
  })

  test('connects focusManager to ActivityService across desktop and browser signals and cleans up listeners', () => {
    const connectivity = createControlledConnectivity(true)
    const activity = createControlledActivity()

    const disconnect = connectQueryManagers({
      connectivity: connectivity.service,
      activity: activity.service,
    })

    const focusChanges: boolean[] = []
    const unsubFocus = focusManager.subscribe((focused) =>
      focusChanges.push(focused),
    )
    cleanups.push(unsubFocus)

    // Desktop blur/focus
    activity.emit({ type: 'window-blurred' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'window-focused' })
    expect(focusManager.isFocused()).toBe(true)

    // Browser hidden/visible and blur/focus
    activity.emit({ type: 'browser-hidden' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'browser-visible' })
    expect(focusManager.isFocused()).toBe(true)

    activity.emit({ type: 'browser-blurred' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'browser-focused' })
    expect(focusManager.isFocused()).toBe(true)

    // System lifecycle unfocus signals; user-idle does not unfocus
    activity.emit({ type: 'user-idle' })
    expect(focusManager.isFocused()).toBe(true)

    activity.emit({ type: 'window-minimized' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'window-focused' })
    expect(focusManager.isFocused()).toBe(true)

    // Screen lock/unlock and sleep/wake round trips recover even when the window stays key
    activity.emit({ type: 'screen-locked' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'screen-unlocked' })
    expect(focusManager.isFocused()).toBe(true)

    activity.emit({ type: 'system-suspended' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'system-woke' })
    expect(focusManager.isFocused()).toBe(true)

    // Combined lock + sleep stays unfocused after wake until the screen actually unlocks
    activity.emit({ type: 'screen-locked' })
    activity.emit({ type: 'system-suspended' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'system-woke' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'screen-unlocked' })
    expect(focusManager.isFocused()).toBe(true)

    // A backgrounded or minimized window does not spuriously refocus on wake/unlock
    activity.emit({ type: 'window-blurred' })
    activity.emit({ type: 'screen-locked' })
    activity.emit({ type: 'system-suspended' })
    activity.emit({ type: 'system-woke' })
    activity.emit({ type: 'screen-unlocked' })
    expect(focusManager.isFocused()).toBe(false)
    activity.emit({ type: 'window-focused' })
    expect(focusManager.isFocused()).toBe(true)

    expect(focusChanges).toEqual([
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
    ])

    // Cleanup unsubscribes both services without emitting synthetic state transitions
    disconnect()
    expect(connectivity.listenerCount()).toBe(0)
    expect(activity.listenerCount()).toBe(0)
    expect(connectivity.unsubscribed).toHaveBeenCalledTimes(1)
    expect(activity.unsubscribed).toHaveBeenCalledTimes(1)
  })
})
