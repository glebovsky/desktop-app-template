import type { ShellLabelsOverride } from '@app/config/shell-labels'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createNoopCloseGuardService } from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import { createNoopConnectivityService } from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import { createNoopLogService } from '@app/services/log-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import type {
  UpdateListener,
  UpdateService,
  UpdateState,
} from '@app/services/update-service'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster, toast } from '@ui/primitives/sonner'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { UpdateNotifier } from './update-notifier'

interface ControlledUpdateService {
  readonly service: UpdateService
  readonly setState: (next: UpdateState) => void
  readonly startSpy: ReturnType<typeof vi.fn>
  readonly stopSpy: ReturnType<typeof vi.fn>
  readonly applyUpdateSpy: ReturnType<typeof vi.fn>
  readonly dismissSpy: ReturnType<typeof vi.fn>
}

function createControlledUpdateService(
  initialState: UpdateState = { status: 'idle', currentVersion: '1.0.0' },
  canCheckManually = false,
): ControlledUpdateService {
  let state: UpdateState = initialState
  const listeners = new Set<UpdateListener>()
  const stopSpy = vi.fn()
  const startSpy = vi.fn(() => stopSpy)
  const applyUpdateSpy = vi.fn(async () => {})
  const dismissSpy = vi.fn(() => {
    state = { status: 'idle', currentVersion: '1.0.0' }
    for (const listener of listeners) listener()
  })

  const setState = (next: UpdateState) => {
    state = next
    for (const listener of listeners) listener()
  }

  const service: UpdateService = {
    capabilities: { canCheckManually },
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start: startSpy,
    checkForUpdates: async () => {},
    applyUpdate: applyUpdateSpy,
    dismiss: dismissSpy,
  }

  return {
    service,
    setState,
    startSpy,
    stopSpy,
    applyUpdateSpy,
    dismissSpy,
  }
}

function createTestServices(updates: UpdateService): AppServices {
  const storage = createMemoryPreferencesStorage()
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
    preferences: createPreferencesService(storage, 'update-notifier.test'),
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
    updates,
    log: createNoopLogService(),
    closeGuard: createNoopCloseGuardService(),
  }
}

function renderNotifier(
  controlled: ControlledUpdateService,
  labels?: ShellLabelsOverride,
) {
  const services = createTestServices(controlled.service)
  return render(
    <AppProviders services={services} labels={labels}>
      <UpdateNotifier />
      <Toaster />
    </AppProviders>,
  )
}

afterEach(() => {
  toast.dismiss()
})

describe('UpdateNotifier', () => {
  test('starts and cleans up updates service via AppProviders', () => {
    const controlled = createControlledUpdateService()
    const view = renderNotifier(controlled)

    expect(controlled.startSpy).toHaveBeenCalledTimes(1)
    expect(controlled.stopSpy).not.toHaveBeenCalled()

    view.unmount()
    expect(controlled.stopSpy).toHaveBeenCalledTimes(1)
  })

  test('renders persistent web reload toast with Refresh and Dismiss actions', async () => {
    const user = userEvent.setup()
    const controlled = createControlledUpdateService()
    renderNotifier(controlled)

    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'reload',
        currentVersion: '1.0.0',
        nextVersion: '1.2.0',
      })
    })

    expect(await screen.findByText('A new version is available')).toBeVisible()
    const description = screen.getByText('Refresh to load version 1.2.0.')
    expect(description).toBeVisible()
    expect(description).toHaveClass('cn-toast-description')

    const toastItem = document.querySelector('[data-sonner-toast]')
    expect(toastItem).not.toBeNull()
    expect(toastItem).toHaveClass('cn-toast')
    expect(toastItem).not.toHaveAttribute('data-rich-colors', 'true')

    const refreshButton = screen.getByRole('button', { name: 'Refresh' })
    expect(refreshButton).toHaveClass('cn-toast-action')
    await user.click(refreshButton)
    expect(controlled.applyUpdateSpy).toHaveBeenCalledTimes(1)

    const dismissButton = screen.getByRole('button', { name: 'Dismiss' })
    expect(dismissButton).toHaveClass('cn-toast-cancel')
    await user.click(dismissButton)
    expect(controlled.dismissSpy).toHaveBeenCalledTimes(1)
  })

  test('renders fallback web description when nextVersion is null (e.g. vite:preloadError)', async () => {
    const controlled = createControlledUpdateService()
    renderNotifier(controlled)

    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'reload',
        currentVersion: '1.0.0',
        nextVersion: null,
      })
    })

    expect(await screen.findByText('A new version is available')).toBeVisible()
    expect(
      screen.getByText('Refresh to load the latest version.'),
    ).toBeVisible()
  })

  test('transitions desktop install toast through downloading progress and installing in place using a single toast ID', async () => {
    const user = userEvent.setup()
    const controlled = createControlledUpdateService(
      { status: 'idle', currentVersion: '1.0.0' },
      true,
    )
    renderNotifier(controlled)

    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
      })
    })

    expect(await screen.findByText('Update available')).toBeVisible()
    expect(screen.getByText('Version 2.0.0 is ready to install.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Update' }))
    expect(controlled.applyUpdateSpy).toHaveBeenCalledTimes(1)

    // Indeterminate download progress
    act(() => {
      controlled.setState({
        status: 'downloading',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
        progress: { downloadedBytes: 128, totalBytes: null },
      })
    })

    expect(await screen.findByText('Downloading update...')).toBeVisible()
    expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument()

    // Determinate percentage progress updates in place
    act(() => {
      controlled.setState({
        status: 'downloading',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
        progress: { downloadedBytes: 640, totalBytes: 1000 },
      })
    })

    expect(await screen.findByText('Downloading update (64%)...')).toBeVisible()
    expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1)

    // Installing state updates in place
    act(() => {
      controlled.setState({
        status: 'installing',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
      })
    })

    expect(await screen.findByText('Installing update...')).toBeVisible()
    expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1)
  })

  test('keeps background up-to-date and error silent while showing toasts for manual checks', async () => {
    const controlled = createControlledUpdateService()
    renderNotifier(controlled)

    // Background up-to-date stays silent
    act(() => {
      controlled.setState({
        status: 'up-to-date',
        manual: false,
        currentVersion: '1.0.0',
      })
    })
    await waitFor(() => {
      expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(0)
    })

    // Background error stays silent
    act(() => {
      controlled.setState({
        status: 'error',
        manual: false,
        message: 'Offline',
      })
    })
    await waitFor(() => {
      expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(0)
    })

    // Manual up-to-date displays confirmation toast
    act(() => {
      controlled.setState({
        status: 'up-to-date',
        manual: true,
        currentVersion: '1.0.0',
      })
    })
    expect(await screen.findByText("You're up to date")).toBeVisible()
    expect(
      screen.getByText('Version 1.0.0 is the latest version.'),
    ).toBeVisible()

    // Manual error updates the same toast to an error toast
    act(() => {
      controlled.setState({
        status: 'error',
        manual: true,
        message: 'Could not reach update server',
      })
    })
    expect(await screen.findByText('Update check failed')).toBeVisible()
    expect(screen.getByText('Could not reach update server')).toBeVisible()
    expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1)
  })

  test('dismisses a prior available toast when transitioning to silent background up-to-date or error', async () => {
    const controlled = createControlledUpdateService()
    renderNotifier(controlled)

    // Show an infinite-duration available toast first
    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'reload',
        currentVersion: '1.0.0',
        nextVersion: '1.2.0',
      })
    })
    expect(await screen.findByText('A new version is available')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeVisible()

    // Background up-to-date must clear the stale toast without calling dismiss()
    act(() => {
      controlled.setState({
        status: 'up-to-date',
        manual: false,
        currentVersion: '1.0.0',
      })
    })
    await waitFor(() => {
      expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(0)
    })
    expect(
      screen.queryByRole('button', { name: 'Refresh' }),
    ).not.toBeInTheDocument()
    expect(controlled.dismissSpy).not.toHaveBeenCalled()

    // Show another available toast, then transition to silent background error
    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
      })
    })
    expect(await screen.findByText('Update available')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Update' })).toBeVisible()

    act(() => {
      controlled.setState({
        status: 'error',
        manual: false,
        message: 'Offline',
      })
    })
    await waitFor(() => {
      expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(0)
    })
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument()
    expect(controlled.dismissSpy).not.toHaveBeenCalled()
  })

  test('renders custom localized update labels from ShellLabelsProvider', async () => {
    const controlled = createControlledUpdateService()
    renderNotifier(controlled, {
      updates: {
        webAvailableTitle: 'Доступна новая версия',
        webAvailableVersionDescription:
          'Обновите страницу до версии {version}.',
        webAction: 'Обновить',
        dismiss: 'Скрыть',
      },
    })

    act(() => {
      controlled.setState({
        status: 'available',
        actionKind: 'reload',
        currentVersion: '1.0.0',
        nextVersion: '1.3.0',
      })
    })

    expect(await screen.findByText('Доступна новая версия')).toBeVisible()
    expect(screen.getByText('Обновите страницу до версии 1.3.0.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Обновить' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Скрыть' })).toBeVisible()
  })
})
