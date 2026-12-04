import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createNoopCloseGuardService } from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import {
  type ConnectivityListener,
  createConnectivityService,
} from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import { createNoopLogService } from '@app/services/log-service'
import type { BuildManifest } from '@app/services/platform-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import { createNoopUpdateService } from '@app/services/update-service'
import { QueryClient } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { HomePage } from './pages/home-page'

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function createHomeTestHarness(options: {
  readonly initialOnline?: boolean
  readonly getBuildManifest: (signal?: AbortSignal) => Promise<BuildManifest>
}) {
  let online = options.initialOnline ?? true
  const listeners = new Set<ConnectivityListener>()
  const connectivity = createConnectivityService({
    isOnline: () => online,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  })

  const services: AppServices = {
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
    connectivity,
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
      'home.test',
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
      getBuildManifest: options.getBuildManifest,
      openExternal: async () => true,
    },
    updates: createNoopUpdateService(),
    log: createNoopLogService(),
    closeGuard: createNoopCloseGuardService(),
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 0,
        refetchOnWindowFocus: true,
      },
    },
  })

  const rootRoute = createRootRoute({ component: HomePage })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  const view = render(
    <AppProviders services={services} queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  )

  return {
    view,
    setOnline(next: boolean) {
      act(() => {
        online = next
        for (const listener of listeners) listener(next)
      })
    },
  }
}

describe('HomePage BuildManifestCard', () => {
  test('renders loading skeletons then transitions to loaded build manifest', async () => {
    const deferred = createDeferred<BuildManifest>()
    const getBuildManifest = vi.fn(() => deferred.promise)

    createHomeTestHarness({ getBuildManifest })

    const loading = await screen.findByTestId('build-manifest-loading')
    expect(loading).toHaveAttribute('role', 'status')
    expect(loading).toHaveAttribute('aria-busy', 'true')
    expect(loading.querySelectorAll('[data-slot="skeleton"]').length).toBe(6)

    deferred.resolve({
      buildId: '1.0.0-abc123',
      version: '1.0.0',
      builtAt: '2026-05-01T12:00:00.000Z',
    })

    expect(await screen.findByTestId('build-manifest-loaded')).toBeVisible()
    expect(screen.getByTestId('build-manifest-version')).toHaveTextContent(
      '1.0.0',
    )
    expect(screen.getByTestId('build-manifest-build-id')).toHaveTextContent(
      '1.0.0-abc123',
    )
    expect(screen.getByTestId('build-manifest-built-at')).toHaveTextContent(
      '2026-05-01T12:00:00.000Z',
    )
    expect(getBuildManifest).toHaveBeenCalledTimes(1)
  })

  test('renders error state and recovers when clicking Try again', async () => {
    const user = userEvent.setup()
    let shouldFail = true
    const getBuildManifest = vi.fn(async () => {
      if (shouldFail) {
        throw new Error('Failed to load build manifest (HTTP 503)')
      }
      return {
        buildId: '1.0.0-recovered',
        version: '1.0.0',
        builtAt: '2026-05-01T12:05:00.000Z',
      }
    })

    createHomeTestHarness({ getBuildManifest })

    const errorBox = await screen.findByTestId('build-manifest-error')
    expect(errorBox).toHaveAttribute('role', 'alert')
    expect(errorBox).toHaveTextContent(
      'Failed to load build manifest (HTTP 503)',
    )

    shouldFail = false
    await user.click(screen.getByTestId('build-manifest-retry'))

    expect(await screen.findByTestId('build-manifest-loaded')).toBeVisible()
    expect(screen.getByTestId('build-manifest-build-id')).toHaveTextContent(
      '1.0.0-recovered',
    )
    expect(getBuildManifest).toHaveBeenCalledTimes(2)
  })

  test('shows offline state when starting offline and resumes automatically when reconnected', async () => {
    const getBuildManifest = vi.fn(async () => ({
      buildId: '1.0.0-after-reconnect',
      version: '1.0.0',
      builtAt: '2026-05-01T12:10:00.000Z',
    }))

    const harness = createHomeTestHarness({
      initialOnline: false,
      getBuildManifest,
    })

    const offlineBox = await screen.findByTestId('build-manifest-offline')
    expect(offlineBox).toHaveAttribute('role', 'status')
    expect(offlineBox).toHaveTextContent(/Offline/i)
    expect(getBuildManifest).not.toHaveBeenCalled()

    harness.setOnline(true)

    expect(await screen.findByTestId('build-manifest-loaded')).toBeVisible()
    expect(screen.getByTestId('build-manifest-build-id')).toHaveTextContent(
      '1.0.0-after-reconnect',
    )
    expect(getBuildManifest).toHaveBeenCalledTimes(1)
  })

  test('pauses manual refresh while offline and resumes it when back online', async () => {
    const user = userEvent.setup()
    let callCount = 0
    const getBuildManifest = vi.fn(async () => {
      callCount += 1
      return {
        buildId: `1.0.0-build-${callCount}`,
        version: '1.0.0',
        builtAt: '2026-05-01T12:15:00.000Z',
      }
    })

    const harness = createHomeTestHarness({
      initialOnline: true,
      getBuildManifest,
    })

    expect(
      await screen.findByTestId('build-manifest-build-id'),
    ).toHaveTextContent('1.0.0-build-1')

    harness.setOnline(false)
    expect(
      await screen.findByTestId('build-manifest-paused'),
    ).toHaveTextContent(/Offline/i)

    await user.click(screen.getByTestId('build-manifest-refresh'))
    expect(screen.getByTestId('build-manifest-paused')).toHaveTextContent(
      /Refresh paused while offline/i,
    )
    expect(getBuildManifest).toHaveBeenCalledTimes(1)

    harness.setOnline(true)
    await waitFor(() => {
      expect(screen.getByTestId('build-manifest-build-id')).toHaveTextContent(
        '1.0.0-build-2',
      )
    })
    expect(
      screen.queryByTestId('build-manifest-paused'),
    ).not.toBeInTheDocument()
    expect(getBuildManifest).toHaveBeenCalledTimes(2)
  })
})
