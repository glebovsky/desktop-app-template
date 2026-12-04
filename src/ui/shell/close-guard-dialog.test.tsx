import type { ShellLabelsOverride } from '@app/config/shell-labels'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import {
  type CloseGuardService,
  createCloseGuardService,
} from '@app/services/close-guard-service'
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
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import {
  CLOSE_REQUESTED_EVENT,
  createTauriCloseGuardAdapter,
  type TauriCloseGuardInvoke,
  type TauriCloseGuardListen,
} from '@/platform/desktop/tauri-close-guard-adapter'
import { CloseGuardDialog } from './close-guard-dialog'

function createControlledCloseGuard() {
  const listeners = new Set<() => void>()
  const confirmCloseSpy = vi.fn(async () => {})
  const cancelCloseSpy = vi.fn()

  const service = createCloseGuardService({
    setActive: () => {},
    subscribeCloseRequested: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    confirmClose: confirmCloseSpy,
    cancelClose: cancelCloseSpy,
  })

  return {
    service,
    confirmCloseSpy,
    cancelCloseSpy,
    triggerCloseRequested: () => {
      for (const listener of [...listeners]) {
        listener()
      }
    },
  }
}

function createTestServices(closeGuard: CloseGuardService): AppServices {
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
      'close-guard-dialog.test',
    ),
    commands: createCommandService(),
    platform: {
      kind: 'desktop',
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

describe('CloseGuardDialog', () => {
  test('opens on close-requested, handles Keep editing and Discard changes cleanly', async () => {
    const user = userEvent.setup()
    const controlled = createControlledCloseGuard()
    const services = createTestServices(controlled.service)

    render(
      <AppProviders services={services}>
        <CloseGuardDialog />
      </AppProviders>,
    )

    expect(screen.queryByTestId('close-guard-dialog')).not.toBeInTheDocument()

    act(() => {
      controlled.triggerCloseRequested()
    })

    expect(await screen.findByText('Unsaved changes')).toBeVisible()
    expect(
      screen.getByText(
        'You have unsaved changes that will be lost if you leave now.',
      ),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(controlled.cancelCloseSpy).toHaveBeenCalledTimes(1)
    expect(controlled.confirmCloseSpy).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByTestId('close-guard-dialog')).not.toBeInTheDocument()
    })

    // Triggering another close request re-opens the dialog cleanly.
    act(() => {
      controlled.triggerCloseRequested()
    })
    expect(await screen.findByText('Unsaved changes')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Discard changes' }))

    expect(controlled.confirmCloseSpy).toHaveBeenCalledTimes(1)
    expect(controlled.cancelCloseSpy).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByTestId('close-guard-dialog')).not.toBeInTheDocument()
    })
  })

  test('renders localized labels from ShellLabelsProvider', async () => {
    const controlled = createControlledCloseGuard()
    const services = createTestServices(controlled.service)
    const labels: ShellLabelsOverride = {
      closeGuard: {
        title: 'Несохранённые изменения',
        description: 'Изменения будут потеряны при закрытии.',
        discard: 'Закрыть без сохранения',
        keepEditing: 'Продолжить',
      },
    }

    render(
      <AppProviders services={services} labels={labels}>
        <CloseGuardDialog />
      </AppProviders>,
    )

    act(() => {
      controlled.triggerCloseRequested()
    })

    expect(await screen.findByText('Несохранённые изменения')).toBeVisible()
    expect(
      screen.getByText('Изменения будут потеряны при закрытии.'),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Продолжить' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Закрыть без сохранения' }),
    ).toBeInTheDocument()
  })

  test('Keep editing triggers cancelClose through the production Tauri adapter', async () => {
    const user = userEvent.setup()
    const invoke = vi.fn<TauriCloseGuardInvoke>(async () => {})
    let closeRequestedHandler: Parameters<TauriCloseGuardListen>[1] | undefined
    const listen = vi.fn<TauriCloseGuardListen>(async (_event, handler) => {
      closeRequestedHandler = handler
      return () => {}
    })

    const closeGuard = createCloseGuardService(
      createTauriCloseGuardAdapter({ invoke, listen }),
    )
    const release = closeGuard.register()
    const services = createTestServices(closeGuard)

    render(
      <AppProviders services={services}>
        <CloseGuardDialog />
      </AppProviders>,
    )

    await waitFor(() => {
      expect(closeRequestedHandler).toBeDefined()
    })

    act(() => {
      closeRequestedHandler?.({
        event: CLOSE_REQUESTED_EVENT,
        id: 1,
        payload: { requestId: 42 },
      })
    })

    expect(await screen.findByText('Unsaved changes')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledTimes(2)
    })
    expect(invoke).toHaveBeenNthCalledWith(1, 'desktop_set_close_guard', {
      active: true,
    })
    expect(invoke).toHaveBeenNthCalledWith(2, 'desktop_set_close_guard', {
      active: true,
      cancelRequestId: 42,
    })
    expect(invoke).not.toHaveBeenCalledWith(
      'desktop_confirm_close',
      expect.anything(),
    )

    release()
  })
})
