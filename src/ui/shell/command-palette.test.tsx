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
import { createNoopUpdateService } from '@app/services/update-service'
import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { CommandPalette } from './command-palette'

function createTestServices(): AppServices {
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
      'command-palette.test',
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
    closeGuard: createNoopCloseGuardService(),
  }
}

describe('CommandPalette', () => {
  test('uses 16px mobile font size with desktop sm scale on search input to prevent iOS Safari zoom', async () => {
    render(
      <AppProviders services={createTestServices()}>
        <CommandPalette open onOpenChange={vi.fn()} isMacOS />
      </AppProviders>,
    )

    const input = await screen.findByRole('combobox', {
      name: 'Search commands',
    })
    expect(input).toHaveClass('text-base', 'md:text-sm')
    expect(input).not.toHaveClass('text-sm')
  })
})
