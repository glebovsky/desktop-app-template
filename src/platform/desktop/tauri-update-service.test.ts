import { describe, expect, test, vi } from 'vitest'

import {
  createTauriUpdateService,
  type DesktopUpdaterProgressPayload,
  type TauriUpdaterCommand,
  type TauriUpdaterInvoke,
  UPDATER_PROGRESS_EVENT,
} from './tauri-update-service'

async function flushAsyncWork(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('createTauriUpdateService', () => {
  test('exposes canCheckManually: true and stays dormant when updater is unconfigured', async () => {
    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_updater_status') {
        return { configured: false, currentVersion: '1.0.0' }
      }
      throw new Error(`Unexpected command: ${command}`)
    })
    const setTimeoutSpy = vi.fn()
    const setIntervalSpy = vi.fn()

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      setTimeout: setTimeoutSpy,
      setInterval: setIntervalSpy,
    })

    expect(service.capabilities).toEqual({ canCheckManually: true })

    const stop = service.start()
    await flushAsyncWork()

    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('desktop_updater_status')
    expect(service.getState()).toEqual({
      status: 'unconfigured',
      currentVersion: '1.0.0',
    })
    expect(setTimeoutSpy).not.toHaveBeenCalled()
    expect(setIntervalSpy).not.toHaveBeenCalled()

    // Manual checks remain no-ops when unconfigured
    await service.checkForUpdates({ manual: true })
    expect(invoke).toHaveBeenCalledTimes(1)

    stop()
  })

  test('schedules delayed startup and periodic background checks when configured and cleans up on stop', async () => {
    const timers: {
      onStartup?: () => void
      onPoll?: () => void
    } = {}
    const clearTimeoutSpy = vi.fn()
    const clearIntervalSpy = vi.fn()

    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_updater_status') {
        return { configured: true, currentVersion: '1.0.0' }
      }
      if (command === 'desktop_check_for_update') {
        return { status: 'up-to-date', currentVersion: '1.0.0' }
      }
      return undefined
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      startupDelayMs: 5_000,
      pollIntervalMs: 14_400_000,
      setTimeout: (cb, ms) => {
        expect(ms).toBe(5_000)
        timers.onStartup = cb
        return 'startup-timer'
      },
      clearTimeout: clearTimeoutSpy,
      setInterval: (cb, ms) => {
        expect(ms).toBe(14_400_000)
        timers.onPoll = cb
        return 'poll-interval'
      },
      clearInterval: clearIntervalSpy,
    })

    const stop = service.start()
    await flushAsyncWork()

    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })
    expect(timers.onStartup).toBeDefined()
    expect(timers.onPoll).toBeDefined()

    timers.onStartup?.()
    await flushAsyncWork()
    expect(invoke).toHaveBeenCalledWith('desktop_check_for_update')
    expect(service.getState()).toEqual({
      status: 'up-to-date',
      manual: false,
      currentVersion: '1.0.0',
    })

    timers.onPoll?.()
    await flushAsyncWork()
    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === 'desktop_check_for_update'),
    ).toHaveLength(2)

    stop()
    expect(clearIntervalSpy).toHaveBeenCalledWith('poll-interval')
  })

  test('clears pending startup timer when stopped before startup delay fires', async () => {
    const clearTimeoutSpy = vi.fn()
    const clearIntervalSpy = vi.fn()

    const service = createTauriUpdateService({
      invoke: vi.fn(async () => ({
        configured: true,
        currentVersion: '1.0.0',
      })) as TauriUpdaterInvoke,
      setTimeout: () => 'startup-timer',
      clearTimeout: clearTimeoutSpy,
      setInterval: () => 'poll-interval',
      clearInterval: clearIntervalSpy,
    })

    const stop = service.start()
    await flushAsyncWork()
    stop()

    expect(clearTimeoutSpy).toHaveBeenCalledWith('startup-timer')
    expect(clearIntervalSpy).toHaveBeenCalledWith('poll-interval')
  })

  test('transitions checking -> available/up-to-date/error, deduplicates concurrent checks, and respects dismiss', async () => {
    const deferred: {
      resolve?: (value: unknown) => void
    } = {}
    let nextResponse: () => Promise<unknown> = () =>
      new Promise((resolve) => {
        deferred.resolve = resolve
      })

    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_updater_status') {
        return { configured: true, currentVersion: '1.0.0' }
      }
      return await nextResponse()
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
    })
    const states: string[] = []
    const unsubscribe = service.subscribe(() => {
      states.push(service.getState().status)
    })

    // Start background check and join with manual check -> upgrades manual flag without double-invoking
    const bgCheck = service.checkForUpdates({ manual: false })
    const manualJoin = service.checkForUpdates({ manual: true })

    expect(invoke).toHaveBeenCalledTimes(1)
    expect(service.getState()).toEqual({
      status: 'checking',
      manual: true,
      currentVersion: expect.any(String),
    })

    deferred.resolve?.({
      status: 'up-to-date',
      currentVersion: '1.0.0',
    })
    await Promise.all([bgCheck, manualJoin])

    expect(service.getState()).toEqual({
      status: 'up-to-date',
      manual: true,
      currentVersion: '1.0.0',
    })

    // Available update
    nextResponse = async () => ({
      status: 'available',
      currentVersion: '1.0.0',
      nextVersion: '1.2.0',
      notes: 'Release notes',
    })
    await service.checkForUpdates({ manual: false })
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '1.2.0',
      notes: 'Release notes',
    })

    // Dismiss suppresses repeat background checks for the same version
    service.dismiss()
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })

    await service.checkForUpdates({ manual: false })
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })

    // Manual check re-surfaces the dismissed version
    await service.checkForUpdates({ manual: true })
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '1.2.0',
      notes: 'Release notes',
    })

    // Dismiss again, then a newer version surfaces on background check
    service.dismiss()
    nextResponse = async () => ({
      status: 'available',
      currentVersion: '1.0.0',
      nextVersion: '1.3.0',
    })
    await service.checkForUpdates({ manual: false })
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '1.3.0',
      notes: null,
    })

    // Structured Rust error surfaces cleanly on manual check
    nextResponse = async () => {
      throw { code: 'check-failed', message: 'Offline' }
    }
    await service.checkForUpdates({ manual: true })
    expect(service.getState()).toEqual({
      status: 'error',
      manual: true,
      message: 'Offline',
      currentVersion: '1.0.0',
    })

    expect(states.length).toBeGreaterThan(0)
    unsubscribe()
  })

  test('streams app://updater-progress events during applyUpdate() and transitions downloading -> installing', async () => {
    let progressHandler:
      | ((event: { payload: DesktopUpdaterProgressPayload }) => void)
      | undefined
    const unlistenSpy = vi.fn()
    const installDeferred: { resolve?: () => void } = {}

    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_check_for_update') {
        return {
          status: 'available',
          currentVersion: '1.0.0',
          nextVersion: '2.0.0',
        }
      }
      if (command === 'desktop_install_update') {
        await new Promise<void>((resolve) => {
          installDeferred.resolve = resolve
        })
        return undefined
      }
      return undefined
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      listen: async (event, cb) => {
        expect(event).toBe(UPDATER_PROGRESS_EVENT)
        progressHandler = cb as never
        return unlistenSpy
      },
    })

    await service.checkForUpdates({ manual: true })
    expect(service.getState().status).toBe('available')

    const installPromise = service.applyUpdate()
    await flushAsyncWork()

    expect(service.getState()).toEqual({
      status: 'downloading',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
      progress: { downloadedBytes: 0, totalBytes: null },
    })

    // Checks while downloading are ignored
    await service.checkForUpdates({ manual: true })
    expect(
      invoke.mock.calls.filter(([cmd]) => cmd === 'desktop_check_for_update'),
    ).toHaveLength(1)

    // Chunk progress updates state
    progressHandler?.({
      payload: { downloadedBytes: 512, totalBytes: 1024 },
    })
    expect(service.getState()).toEqual({
      status: 'downloading',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
      progress: { downloadedBytes: 512, totalBytes: 1024 },
    })

    // Download finish transitions to installing before restart completes
    progressHandler?.({
      payload: { downloadedBytes: 1024, totalBytes: 1024, finished: true },
    })
    expect(service.getState()).toEqual({
      status: 'installing',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
    })

    installDeferred.resolve?.()
    await installPromise

    expect(unlistenSpy).toHaveBeenCalledTimes(1)
    expect(service.getState()).toEqual({
      status: 'installing',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
    })
  })

  test('surfaces manual error and detaches listener when desktop_install_update fails', async () => {
    const unlistenSpy = vi.fn()
    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_check_for_update') {
        return {
          status: 'available',
          currentVersion: '1.0.0',
          nextVersion: '2.0.0',
        }
      }
      if (command === 'desktop_install_update') {
        throw { code: 'install-failed', message: 'Invalid update signature' }
      }
      return undefined
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      listen: async () => unlistenSpy,
    })

    await service.checkForUpdates({ manual: true })
    await service.applyUpdate()

    expect(unlistenSpy).toHaveBeenCalledTimes(1)
    expect(service.getState()).toEqual({
      status: 'error',
      manual: true,
      message: 'Invalid update signature',
      currentVersion: '1.0.0',
    })
  })

  test('invalidates in-flight manual checks and installs on stop so stale results never publish or leak across restart', async () => {
    const checkDeferreds: Array<{
      resolve: (value: unknown) => void
      reject: (reason?: unknown) => void
    }> = []
    const installDeferred: { resolve?: () => void } = {}
    const unlistenSpy = vi.fn()

    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_updater_status') {
        return { configured: true, currentVersion: '1.0.0' }
      }
      if (command === 'desktop_check_for_update') {
        return await new Promise((resolve, reject) => {
          checkDeferreds.push({ resolve, reject })
        })
      }
      if (command === 'desktop_install_update') {
        await new Promise<void>((resolve) => {
          installDeferred.resolve = resolve
        })
        return undefined
      }
      return undefined
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      listen: async () => unlistenSpy,
      setTimeout: () => 'startup-timer',
      clearTimeout: () => {},
      setInterval: () => 'poll-interval',
      clearInterval: () => {},
    })

    // 1. Start service, start a manual check, then stop before it settles
    const stop1 = service.start()
    await flushAsyncWork()

    const staleManualCheck = service.checkForUpdates({ manual: true })
    expect(service.getState().status).toBe('checking')

    const listenerAfterStop = vi.fn()
    const unsubscribe = service.subscribe(listenerAfterStop)
    stop1()

    checkDeferreds[0]?.resolve({
      status: 'available',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
    })
    await staleManualCheck

    expect(listenerAfterStop).not.toHaveBeenCalled()
    expect(service.getState().status).not.toBe('available')

    // 2. Restart service, start a manual check that fails after stop, ensure restarted session can check cleanly
    const stop2 = service.start()
    await flushAsyncWork()
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })

    const secondManualCheck = service.checkForUpdates({ manual: true })
    const stop2AndRestart = () => {
      stop2()
      return service.start()
    }
    const stop3 = stop2AndRestart()
    await flushAsyncWork()

    // Old failing manual check from session 2 must not pollute session 3
    checkDeferreds[1]?.reject(new Error('Stale network failure'))
    await secondManualCheck
    expect(service.getState()).toEqual({
      status: 'idle',
      currentVersion: '1.0.0',
    })

    // Fresh manual check in session 3 succeeds cleanly
    const freshCheck = service.checkForUpdates({ manual: true })
    checkDeferreds[2]?.resolve({
      status: 'available',
      currentVersion: '1.0.0',
      nextVersion: '2.1.0',
    })
    await freshCheck
    expect(service.getState()).toEqual({
      status: 'available',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.1.0',
      notes: null,
    })

    // 3. Stopping during applyUpdate() detaches listener and ignores late completion
    const inFlightApply = service.applyUpdate()
    await flushAsyncWork()
    expect(service.getState().status).toBe('downloading')
    stop3()
    expect(unlistenSpy).toHaveBeenCalledTimes(1)

    installDeferred.resolve?.()
    await inFlightApply
    expect(service.getState().status).toBe('downloading')

    unsubscribe()
  })

  test('does not detach a restarted session progress listener when a stale install listen() settles later', async () => {
    const listenDeferreds: Array<{
      resolve: (unlisten: () => void) => void
      handler: (event: { payload: DesktopUpdaterProgressPayload }) => void
    }> = []
    const unlistenSpies = [vi.fn(), vi.fn()]
    const installDeferred: { resolve?: () => void } = {}

    const invoke = vi.fn(async (command: TauriUpdaterCommand) => {
      if (command === 'desktop_updater_status') {
        return { configured: true, currentVersion: '1.0.0' }
      }
      if (command === 'desktop_check_for_update') {
        return {
          status: 'available',
          currentVersion: '1.0.0',
          nextVersion: '2.0.0',
        }
      }
      if (command === 'desktop_install_update') {
        await new Promise<void>((resolve) => {
          installDeferred.resolve = resolve
        })
        return undefined
      }
      return undefined
    })

    const service = createTauriUpdateService({
      invoke: invoke as TauriUpdaterInvoke,
      listen: async (_event, cb) =>
        await new Promise<() => void>((resolve) => {
          listenDeferreds.push({
            resolve,
            handler: cb as never,
          })
        }),
      setTimeout: () => 'startup-timer',
      clearTimeout: () => {},
      setInterval: () => 'poll-interval',
      clearInterval: () => {},
    })

    // Session 1 starts an install whose listen() promise stays pending when stopped
    const stop1 = service.start()
    await flushAsyncWork()
    await service.checkForUpdates({ manual: true })
    const staleApply = service.applyUpdate()
    expect(listenDeferreds).toHaveLength(1)

    stop1()

    // Session 2 restarts, finds the update, starts a live install, and resolves its listener
    const stop2 = service.start()
    await flushAsyncWork()
    await service.checkForUpdates({ manual: true })
    const liveApply = service.applyUpdate()
    expect(listenDeferreds).toHaveLength(2)

    listenDeferreds[1]?.resolve(unlistenSpies[1])
    await flushAsyncWork()

    // Both listeners have not been detached yet
    expect(unlistenSpies[0]).not.toHaveBeenCalled()
    expect(unlistenSpies[1]).not.toHaveBeenCalled()

    // Now session 1's stale listen() resolves -> must unlisten ONLY itself, leaving session 2 attached
    listenDeferreds[0]?.resolve(unlistenSpies[0])
    await staleApply

    expect(unlistenSpies[0]).toHaveBeenCalledTimes(1)
    expect(unlistenSpies[1]).not.toHaveBeenCalled()

    // Session 2 continues receiving progress and installing events cleanly
    listenDeferreds[1]?.handler({
      payload: { downloadedBytes: 500, totalBytes: 1000 },
    })
    expect(service.getState()).toEqual({
      status: 'downloading',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
      progress: { downloadedBytes: 500, totalBytes: 1000 },
    })

    listenDeferreds[1]?.handler({
      payload: { downloadedBytes: 1000, totalBytes: 1000, finished: true },
    })
    expect(service.getState()).toEqual({
      status: 'installing',
      actionKind: 'install',
      currentVersion: '1.0.0',
      nextVersion: '2.0.0',
    })

    installDeferred.resolve?.()
    await liveApply
    expect(unlistenSpies[1]).toHaveBeenCalledTimes(1)

    stop2()
    expect(unlistenSpies[1]).toHaveBeenCalledTimes(1)
  })
})
