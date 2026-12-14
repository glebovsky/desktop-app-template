import {
  defineModule,
  type AppConfig,
} from '@app/modules/define-module'
import {
  getModuleShortcuts,
  getNavigationGroups,
  getShellNavigation,
} from '@app/modules/registry'
import {
  type ActivitySignal,
  createActivityService,
} from '@app/services/activity-service'
import { createClipboardService } from '@app/services/clipboard-service'
import { createCommandService } from '@app/services/command-service'
import {
  createConnectivityService,
  createNoopConnectivityService,
} from '@app/services/connectivity-service'
import {
  createHotkeyService,
  formatHotkey,
  type HotkeyPress,
} from '@app/services/hotkey-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
  definePreference,
} from '@app/services/preferences-service'
import {
  type AppliedTheme,
  createThemeService,
  type ResolvedTheme,
  type ThemePreferences,
} from '@app/services/theme-service'
import { describe, expect, test, vi } from 'vitest'
import { z } from 'zod'

import { createNativeBrowserActivitySource } from '@/platform/browser/native-browser-activity-source'
import { createNativeBrowserConnectivitySource } from '@/platform/browser/native-browser-connectivity-source'

describe('ThemeService', () => {
  test('hydrates stored preferences, follows system changes, and switches palettes', () => {
    let stored: ThemePreferences | null = {
      palette: 'forest',
      preference: 'system',
    }
    let systemTheme: ResolvedTheme = 'light'
    let systemListener: ((theme: ResolvedTheme) => void) | undefined
    const applied: Array<{ theme: AppliedTheme; viewTransition?: boolean }> = []

    const theme = createThemeService(
      {
        readPreferences: () => stored,
        writePreferences: (next) => {
          stored = next
          return true
        },
        getSystemTheme: () => systemTheme,
        subscribeToSystemTheme: (listener) => {
          systemListener = listener
          return () => {
            systemListener = undefined
          }
        },
        applyTheme: (next, options) => {
          applied.push({ theme: next, viewTransition: options?.viewTransition })
        },
      },
      {
        defaultPalette: 'default',
        validPalettes: ['default', 'forest', 'dusk'],
      },
    )

    theme.start()
    expect(theme.getSnapshot()).toEqual({
      palette: 'forest',
      preference: 'system',
      resolved: 'light',
    })

    systemTheme = 'dark'
    systemListener?.('dark')
    expect(theme.getSnapshot().resolved).toBe('dark')

    theme.setPalette('dusk')
    expect(theme.getSnapshot().palette).toBe('dusk')
    expect(applied.at(-1)).toEqual({
      theme: { palette: 'dusk', resolved: 'dark' },
      viewTransition: true,
    })

    theme.setPalette('nonexistent')
    expect(theme.getSnapshot().palette).toBe('dusk')
  })
})

describe('PreferencesService', () => {
  test('validates with Zod, migrates versions, persists, and notifies subscribers', () => {
    const storage = createMemoryPreferencesStorage()
    storage.setItem(
      'app.pref.layout',
      JSON.stringify({ version: 1, data: { collapsed: true } }),
    )

    const layoutPref = definePreference({
      namespace: 'layout',
      version: 2,
      schema: z.object({ open: z.boolean() }),
      defaultValue: { open: true },
      migrate: (_oldVersion, oldValue) => {
        const legacy = oldValue as { collapsed?: boolean }
        return { open: !legacy.collapsed }
      },
    })

    const preferences = createPreferencesService(storage, 'app.pref')
    expect(preferences.get(layoutPref)).toEqual({ open: false })

    const listener = vi.fn()
    const unsubscribe = preferences.subscribe(layoutPref, listener)

    expect(preferences.set(layoutPref, { open: true })).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(preferences.get(layoutPref)).toEqual({ open: true })

    // Invalid value rejected without mutating state
    expect(
      preferences.set(layoutPref, { open: 'nope' } as unknown as {
        open: boolean
      }),
    ).toBe(false)
    expect(preferences.get(layoutPref)).toEqual({ open: true })

    preferences.reset(layoutPref)
    expect(preferences.get(layoutPref)).toEqual({ open: true })
    unsubscribe()
  })
})

describe('ClipboardService', () => {
  test('writes text and supports timed clear and cancellation', async () => {
    vi.useFakeTimers()
    try {
      const writeText = vi.fn().mockResolvedValue({ status: 'completed' })
      const clear = vi.fn().mockResolvedValue({ status: 'completed' })
      const clipboard = createClipboardService(
        { writeText, clear },
        { write: 'available', clear: 'reliable' },
      )

      expect(await clipboard.writeText('')).toEqual({ status: 'failed' })
      expect(await clipboard.writeText('hello', { clearAfterMs: 5_000 })).toEqual(
        { status: 'completed' },
      )
      expect(clear).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5_000)
      expect(clear).toHaveBeenCalledTimes(1)

      await clipboard.writeText('again', { clearAfterMs: 5_000 })
      clipboard.cancelScheduledClear()
      await vi.advanceTimersByTimeAsync(5_000)
      expect(clear).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('ActivityService and NativeBrowserActivitySource', () => {
  test('emits blur, hidden, and idle signals and cleans up timers', () => {
    vi.useFakeTimers()
    try {
      const docListeners = new Map<string, Set<() => void>>()
      const winListeners = new Map<string, Set<() => void>>()
      const doc = {
        visibilityState: 'hidden' as DocumentVisibilityState,
        addEventListener: (type: string, fn: () => void) => {
          const set = docListeners.get(type) ?? new Set()
          set.add(fn)
          docListeners.set(type, set)
        },
        removeEventListener: (type: string, fn: () => void) => {
          docListeners.get(type)?.delete(fn)
        },
      }
      const win = {
        addEventListener: (type: string, fn: () => void) => {
          const set = winListeners.get(type) ?? new Set()
          set.add(fn)
          winListeners.set(type, set)
        },
        removeEventListener: (type: string, fn: () => void) => {
          winListeners.get(type)?.delete(fn)
        },
      }

      const activity = createActivityService(
        createNativeBrowserActivitySource({
          document: doc,
          window: win,
          idleTimeoutMs: 1_000,
        }),
      )

      const received: ActivitySignal[] = []
      const unsubscribe = activity.subscribe((signal) => received.push(signal))

      for (const fn of winListeners.get('blur') ?? []) fn()
      for (const fn of docListeners.get('visibilitychange') ?? []) fn()
      vi.advanceTimersByTime(1_000)

      doc.visibilityState = 'visible'
      for (const fn of docListeners.get('visibilitychange') ?? []) fn()
      for (const fn of winListeners.get('focus') ?? []) fn()

      expect(received).toEqual([
        { type: 'browser-blurred' },
        { type: 'browser-hidden' },
        { type: 'user-idle' },
        { type: 'browser-visible' },
        { type: 'browser-focused' },
      ])

      unsubscribe()
      expect(winListeners.get('blur')?.size ?? 0).toBe(0)
      expect(winListeners.get('focus')?.size ?? 0).toBe(0)
      expect(docListeners.get('visibilitychange')?.size ?? 0).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('ConnectivityService and NativeBrowserConnectivitySource', () => {
  test('reads navigator.onLine, notifies subscribers on online/offline events, deduplicates, and cleans up', () => {
    const winListeners = new Map<string, Set<() => void>>()
    const nav = { onLine: true }
    const win = {
      addEventListener: (type: string, fn: () => void) => {
        const set = winListeners.get(type) ?? new Set()
        set.add(fn)
        winListeners.set(type, set)
      },
      removeEventListener: (type: string, fn: () => void) => {
        winListeners.get(type)?.delete(fn)
      },
    }

    const connectivity = createConnectivityService(
      createNativeBrowserConnectivitySource({ navigator: nav, window: win }),
    )

    expect(connectivity.isOnline()).toBe(true)
    expect(winListeners.get('online')?.size ?? 0).toBe(0)
    expect(winListeners.get('offline')?.size ?? 0).toBe(0)

    const seen: boolean[] = []
    const unsubscribe = connectivity.subscribe((online) => seen.push(online))
    expect(winListeners.get('online')?.size).toBe(1)
    expect(winListeners.get('offline')?.size).toBe(1)

    nav.onLine = false
    for (const fn of winListeners.get('offline') ?? []) fn()
    // Duplicate offline event is ignored
    for (const fn of winListeners.get('offline') ?? []) fn()
    expect(connectivity.isOnline()).toBe(false)

    nav.onLine = true
    for (const fn of winListeners.get('online') ?? []) fn()
    expect(connectivity.isOnline()).toBe(true)
    expect(seen).toEqual([false, true])

    unsubscribe()
    expect(winListeners.get('online')?.size).toBe(0)
    expect(winListeners.get('offline')?.size).toBe(0)
  })

  test('starts offline when navigator.onLine is false and supports noop service', () => {
    const connectivity = createConnectivityService(
      createNativeBrowserConnectivitySource({
        navigator: { onLine: false },
        window: {
          addEventListener: () => {},
          removeEventListener: () => {},
        },
      }),
    )

    expect(connectivity.isOnline()).toBe(false)
    expect(createNoopConnectivityService().isOnline()).toBe(true)
    expect(createNoopConnectivityService(false).isOnline()).toBe(false)
  })
})

describe('HotkeyService and CommandService', () => {
  test('binds and formats hotkeys across macOS and non-macOS', () => {
    let emit: ((press: HotkeyPress) => void) | undefined
    const hotkeys = createHotkeyService({
      subscribe: (listener) => {
        emit = listener
        return () => {
          emit = undefined
        }
      },
    })

    const handler = vi.fn()
    const unbind = hotkeys.bind({ key: 'k', modifiers: ['primary'] }, handler)
    const preventDefault = vi.fn()

    emit?.({
      key: 'K',
      modifiers: new Set(['primary']),
      preventDefault,
    })

    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledTimes(1)
    expect(formatHotkey({ key: 'k', modifiers: ['primary'] }, true)).toBe('⌘K')
    expect(formatHotkey({ key: 'k', modifiers: ['primary'] }, false)).toBe(
      'Ctrl+K',
    )

    unbind()
    expect(emit).toBeUndefined()
  })

  test('registers, searches, executes, and unregisters commands', async () => {
    const commands = createCommandService()
    const run = vi.fn()

    const unregister = commands.register({
      id: 'demo.run',
      label: 'Run Demo Task',
      group: 'Demo',
      keywords: ['example'],
      perform: run,
    })

    expect(commands.search('example')).toHaveLength(1)
    expect(commands.search('missing')).toHaveLength(0)
    expect(await commands.execute('demo.run')).toBe(true)
    expect(run).toHaveBeenCalledTimes(1)

    unregister()
    expect(commands.getAll()).toHaveLength(0)
    expect(await commands.execute('demo.run')).toBe(false)
  })
})

describe('module registry', () => {
  test('resolves active module, breadcrumbs, navigation groups, and shortcuts', () => {
    const config: AppConfig = {
      name: 'Starter',
      tagline: 'Workspace',
      storagePrefix: 'starter',
      defaultPalette: 'default',
      palettes: [{ id: 'default', label: 'Default' }],
      modules: [
        defineModule({
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
        }),
        defineModule({
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
          children: [
            {
              id: 'appearance',
              label: 'Appearance',
              path: '/settings/appearance',
            },
          ],
          shortcuts: [
            {
              id: 'open-settings',
              label: 'Open Settings',
              hotkey: { key: ',', modifiers: ['primary'] },
            },
          ],
        }),
        defineModule({
          id: 'hidden-settings',
          label: 'Hidden Settings',
          path: '/hidden-settings',
          icon: 'settings',
          navGroup: 'none',
          shortcuts: [
            {
              id: 'open-hidden-settings',
              label: 'Open Hidden Settings',
              hotkey: { key: '.', modifiers: ['primary'] },
            },
          ],
        }),
      ],
    }

    expect(getShellNavigation('/settings', config)).toMatchObject({
      activeModuleId: 'settings',
      breadcrumb: ['Starter', 'Settings'],
    })
    expect(getShellNavigation('/hidden-settings', config)).toMatchObject({
      activeModuleId: 'hidden-settings',
      breadcrumb: ['Starter', 'Hidden Settings'],
    })
    expect(getShellNavigation('/settings/appearance', config)).toMatchObject({
      activeModuleId: 'settings',
      breadcrumb: ['Starter', 'Settings / Appearance'],
    })
    expect(getShellNavigation('/settings/does-not-exist', config)).toMatchObject(
      {
        activeModuleId: null,
        breadcrumb: ['Starter', 'Not Found'],
      },
    )
    expect(getNavigationGroups(config).primary.map((m) => m.id)).toEqual([
      'home',
    ])
    expect(getNavigationGroups(config).secondary.map((m) => m.id)).toEqual([
      'settings',
    ])
    expect(getModuleShortcuts(config)).toHaveLength(2)
  })
})
