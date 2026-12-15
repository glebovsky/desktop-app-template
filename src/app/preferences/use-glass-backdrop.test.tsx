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
import { act, renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, test } from 'vitest'

import { resolveEffectiveGlassBackdrop } from './shell-preferences'
import { useGlassBackdrop } from './use-glass-backdrop'

function createMinimalServices(): AppServices {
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
    hotkeys: createHotkeyService({ subscribe: () => () => {} }),
    theme: createThemeService({
      readPreferences: () => null,
      writePreferences: () => true,
      getSystemTheme: () => 'light',
      subscribeToSystemTheme: () => () => {},
      applyTheme: () => {},
    }),
    preferences: createPreferencesService(storage, 'test.pref'),
    commands: createCommandService(),
    platform: {
      kind: 'browser',
      isMacOS: false,
      prefersReducedMotion: () => false,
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

describe('resolveEffectiveGlassBackdrop()', () => {
  const valid = ['sand', 'sea-glass', 'sunrise', 'mint', 'cobalt'] as const

  test('falls back to default when stored override is empty or unknown', () => {
    expect(resolveEffectiveGlassBackdrop({}, 'sand', valid)).toEqual({
      backdrop: 'sand',
      isOverridden: false,
    })

    expect(
      resolveEffectiveGlassBackdrop(
        { backdrop: 'removed-preset', baseBackdrop: 'sand' },
        'sand',
        valid,
      ),
    ).toEqual({
      backdrop: 'sand',
      isOverridden: false,
    })
  })

  test('invalidates stored override when app defaultGlassBackdrop changes', () => {
    expect(
      resolveEffectiveGlassBackdrop(
        { backdrop: 'cobalt', baseBackdrop: 'sand' },
        'sea-glass',
        valid,
      ),
    ).toEqual({
      backdrop: 'sea-glass',
      isOverridden: false,
    })

    expect(
      resolveEffectiveGlassBackdrop(
        { backdrop: 'cobalt', baseBackdrop: 'sea-glass' },
        'sea-glass',
        valid,
      ),
    ).toEqual({
      backdrop: 'cobalt',
      isOverridden: true,
    })
  })
})

describe('useGlassBackdrop()', () => {
  test('persists valid changes, ignores invalid ids, resets, and prefers sand when default is omitted', () => {
    const services = createMinimalServices()
    const wrapper = ({ children }: PropsWithChildren) => (
      <AppProviders services={services}>{children}</AppProviders>
    )

    const { result } = renderHook(
      () =>
        useGlassBackdrop({
          glassBackdrops: [
            { id: 'cobalt', label: 'Cobalt' },
            { id: 'sand', label: 'Sand' },
            { id: 'mint', label: 'Mint' },
          ],
        }),
      { wrapper },
    )

    // Matches defineAppConfig(): prefers 'sand' when present and defaultGlassBackdrop is omitted
    expect(result.current.defaultBackdrop).toBe('sand')
    expect(result.current.backdrop).toBe('sand')
    expect(result.current.isOverridden).toBe(false)

    act(() => {
      result.current.setBackdrop('mint')
    })
    expect(result.current.backdrop).toBe('mint')
    expect(result.current.isOverridden).toBe(true)

    // Unknown IDs are ignored without mutating state
    act(() => {
      result.current.setBackdrop('does-not-exist')
    })
    expect(result.current.backdrop).toBe('mint')

    act(() => {
      result.current.reset()
    })
    expect(result.current.backdrop).toBe('sand')
    expect(result.current.isOverridden).toBe(false)
  })
})
