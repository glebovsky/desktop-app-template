import { useCloseGuard } from '@app/close-guard/use-close-guard'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createCommandService } from '@app/services/command-service'
import { createNoopConnectivityService } from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import { createNoopLogService } from '@app/services/log-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import { createNoopUpdateService } from '@app/services/update-service'
import { render } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import {
  type BrowserBeforeUnloadEvent,
  type BrowserBeforeUnloadListener,
  createNativeBrowserCloseGuardAdapter,
  type NativeBrowserCloseGuardWindow,
} from '@/platform/browser/native-browser-close-guard-adapter'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import {
  type CloseGuardService,
  createCloseGuardService,
  createNoopCloseGuardService,
} from './close-guard-service'

function createServicesWithCloseGuard(
  closeGuard: CloseGuardService,
): AppServices {
  return {
    files: {
      capabilities: {
        open: 'unsupported',
        saveAs: 'unsupported',
        download: false,
      },
      openFile: async () => ({ status: 'cancelled' }),
      saveFile: async () => ({ status: 'cancelled' }),
      release: () => {},
    },
    clipboard: createClipboardService(
      {
        writeText: async () => ({ status: 'completed' }),
        clear: async () => ({ status: 'completed' }),
      },
      { write: 'available', clear: 'reliable' },
    ),
    activity: createActivityService({ subscribe: () => () => {} }),
    connectivity: createNoopConnectivityService(),
    hotkeys: createHotkeyService(createNativeBrowserHotkeySource()),
    theme: createThemeService(
      {
        readPreferences: () => null,
        writePreferences: () => true,
        getSystemTheme: () => 'light',
        subscribeToSystemTheme: () => () => {},
        applyTheme: () => {},
      },
      {
        defaultPalette: appConfig.defaultPalette,
        validPalettes: appConfig.palettes.map((palette) => palette.id),
      },
    ),
    preferences: createPreferencesService(
      createMemoryPreferencesStorage(),
      'close-guard.test',
    ),
    commands: createCommandService(),
    platform: {
      kind: 'browser',
      isMacOS: true,
      prefersReducedMotion: () => true,
      subscribeReducedMotion: () => () => {},
      subscribeOpenSettings: () => () => {},
      subscribeCheckForUpdates: () => () => {},
      isFullscreen: async () => false,
      subscribeFullscreenChange: () => () => {},
      revealWindow: async () => {},
      getBuildManifest: async () => ({
        buildId: 'test-build',
        version: '1.0.0',
        builtAt: '2026-01-01T00:00:00.000Z',
      }),
      openExternal: async () => true,
    },
    updates: createNoopUpdateService(),
    log: createNoopLogService(),
    closeGuard,
  }
}

describe('CloseGuardService', () => {
  test('counts overlapping guards and makes each release idempotent', () => {
    const setActive = vi.fn()
    const service = createCloseGuardService({ setActive })
    const changes = vi.fn()
    const unsubscribe = service.subscribe(changes)

    expect(service.hasActiveGuards()).toBe(false)

    const releaseFirst = service.register()
    expect(service.hasActiveGuards()).toBe(true)
    expect(setActive).toHaveBeenCalledTimes(1)
    expect(setActive).toHaveBeenLastCalledWith(true)
    expect(changes).toHaveBeenCalledTimes(1)

    const releaseSecond = service.register()
    expect(service.hasActiveGuards()).toBe(true)
    expect(setActive).toHaveBeenCalledTimes(1)
    expect(changes).toHaveBeenCalledTimes(1)

    // Releasing the same guard twice must only decrement once.
    releaseFirst()
    releaseFirst()
    expect(service.hasActiveGuards()).toBe(true)
    expect(setActive).toHaveBeenCalledTimes(1)
    expect(changes).toHaveBeenCalledTimes(1)

    releaseSecond()
    expect(service.hasActiveGuards()).toBe(false)
    expect(setActive).toHaveBeenCalledTimes(2)
    expect(setActive).toHaveBeenLastCalledWith(false)
    expect(changes).toHaveBeenCalledTimes(2)

    // Extra releases after zero remain no-ops.
    releaseSecond()
    expect(setActive).toHaveBeenCalledTimes(2)

    unsubscribe()
    unsubscribe()
    const releaseThird = service.register()
    expect(changes).toHaveBeenCalledTimes(2)
    releaseThird()
  })

  test('forwards close-requested events, confirmClose, and cancelClose to the adapter', async () => {
    let emitCloseRequested: (() => void) | undefined
    const adapterUnsubscribe = vi.fn()
    const subscribeCloseRequested = vi.fn((listener: () => void) => {
      emitCloseRequested = listener
      return adapterUnsubscribe
    })
    const confirmClose = vi.fn(async () => {})
    const cancelClose = vi.fn()

    const service = createCloseGuardService({
      setActive: () => {},
      subscribeCloseRequested,
      confirmClose,
      cancelClose,
    })

    const listenerA = vi.fn()
    const listenerB = vi.fn()
    const unsubscribeA = service.subscribeCloseRequested(listenerA)
    const unsubscribeB = service.subscribeCloseRequested(listenerB)

    expect(subscribeCloseRequested).toHaveBeenCalledTimes(1)

    emitCloseRequested?.()
    expect(listenerA).toHaveBeenCalledTimes(1)
    expect(listenerB).toHaveBeenCalledTimes(1)

    await service.confirmClose()
    expect(confirmClose).toHaveBeenCalledTimes(1)

    service.cancelClose()
    expect(cancelClose).toHaveBeenCalledTimes(1)

    unsubscribeA()
    expect(adapterUnsubscribe).not.toHaveBeenCalled()

    unsubscribeB()
    expect(adapterUnsubscribe).toHaveBeenCalledTimes(1)
  })

  test('createNoopCloseGuardService tracks guards without platform side effects', async () => {
    const service = createNoopCloseGuardService()
    const onCloseRequested = vi.fn()
    const unsubscribe = service.subscribeCloseRequested(onCloseRequested)

    expect(service.hasActiveGuards()).toBe(false)
    const release = service.register()
    expect(service.hasActiveGuards()).toBe(true)
    release()
    expect(service.hasActiveGuards()).toBe(false)

    await expect(service.confirmClose()).resolves.toBeUndefined()
    expect(() => service.cancelClose()).not.toThrow()
    expect(onCloseRequested).not.toHaveBeenCalled()
    unsubscribe()
  })
})

describe('createNativeBrowserCloseGuardAdapter', () => {
  test('attaches beforeunload only while a guard is active and cancels unload', () => {
    const listeners = new Set<BrowserBeforeUnloadListener>()
    const addEventListener = vi.fn(
      (_type: 'beforeunload', listener: BrowserBeforeUnloadListener) => {
        listeners.add(listener)
      },
    )
    const removeEventListener = vi.fn(
      (_type: 'beforeunload', listener: BrowserBeforeUnloadListener) => {
        listeners.delete(listener)
      },
    )
    const fakeWindow: NativeBrowserCloseGuardWindow = {
      addEventListener,
      removeEventListener,
    }

    const service = createCloseGuardService(
      createNativeBrowserCloseGuardAdapter({ window: fakeWindow }),
    )
    const closeRequested = vi.fn()
    const unsubscribe = service.subscribeCloseRequested(closeRequested)

    expect(addEventListener).not.toHaveBeenCalled()
    expect(listeners.size).toBe(0)

    const releaseFirst = service.register()
    const releaseSecond = service.register()
    expect(addEventListener).toHaveBeenCalledTimes(1)
    expect(addEventListener).toHaveBeenCalledWith(
      'beforeunload',
      expect.any(Function),
    )
    expect(listeners.size).toBe(1)

    const event: BrowserBeforeUnloadEvent = {
      preventDefault: vi.fn(),
      returnValue: true,
    }
    for (const listener of listeners) {
      listener(event)
    }
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
    expect(event.returnValue).toBe('')
    expect(closeRequested).not.toHaveBeenCalled()

    releaseFirst()
    expect(removeEventListener).not.toHaveBeenCalled()
    expect(listeners.size).toBe(1)

    releaseSecond()
    expect(removeEventListener).toHaveBeenCalledTimes(1)
    expect(listeners.size).toBe(0)

    unsubscribe()
  })
})

function GuardedEditor({ dirty }: { readonly dirty: boolean }) {
  useCloseGuard(dirty)
  return <div>{dirty ? 'Dirty' : 'Clean'}</div>
}

describe('useCloseGuard', () => {
  test('registers while active is true and releases on false or unmount', () => {
    const setActive = vi.fn()
    const closeGuard = createCloseGuardService({ setActive })
    const services = createServicesWithCloseGuard(closeGuard)

    const { rerender, unmount } = render(
      <AppProviders services={services}>
        <GuardedEditor dirty={false} />
      </AppProviders>,
    )

    expect(closeGuard.hasActiveGuards()).toBe(false)
    expect(setActive).not.toHaveBeenCalled()

    rerender(
      <AppProviders services={services}>
        <GuardedEditor dirty />
      </AppProviders>,
    )
    expect(closeGuard.hasActiveGuards()).toBe(true)
    expect(setActive).toHaveBeenLastCalledWith(true)

    rerender(
      <AppProviders services={services}>
        <GuardedEditor dirty={false} />
      </AppProviders>,
    )
    expect(closeGuard.hasActiveGuards()).toBe(false)
    expect(setActive).toHaveBeenLastCalledWith(false)

    rerender(
      <AppProviders services={services}>
        <GuardedEditor dirty />
      </AppProviders>,
    )
    expect(closeGuard.hasActiveGuards()).toBe(true)

    unmount()
    expect(closeGuard.hasActiveGuards()).toBe(false)
    expect(setActive).toHaveBeenLastCalledWith(false)
  })
})
