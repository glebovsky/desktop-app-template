import type { ActivitySignal } from '@app/services/activity-service'
import { describe, expect, test, vi } from 'vitest'

import {
  createTauriDesktopFileApi,
  DESKTOP_FILE_SESSION_HEADER,
  DESKTOP_FILE_SUGGESTED_NAME_HEADER,
} from './desktop-file-api'
import { createDesktopFileService } from './desktop-file-service'
import {
  createTauriActivitySource,
  systemLifecycleEvent,
} from './tauri-activity-source'
import { createTauriClipboardApi } from './tauri-clipboard-api'
import {
  checkForUpdatesEvent,
  createTauriPlatformService,
  openSettingsEvent,
} from './tauri-platform-service'

describe('desktop file api and service', () => {
  test('uses generalized x-desktop-file-* headers and supports open/save/release', async () => {
    const invoke = vi.fn(async (command: string) => {
      if (command === 'desktop_open_file') {
        return { sessionId: 'sess-1', name: 'notes.txt' }
      }
      if (command === 'desktop_read_file') {
        return new Uint8Array([1, 2, 3])
      }
      if (command === 'desktop_save_as_file') {
        return { sessionId: 'sess-2', name: 'copy.txt' }
      }
      return undefined
    })

    const api = createTauriDesktopFileApi({ invoke: invoke as never })
    const service = createDesktopFileService(api)

    const opened = await service.openFile()
    expect(opened.status).toBe('opened')
    if (opened.status !== 'opened') return

    const saved = await service.saveFile({
      mode: 'save',
      reference: opened.file.reference,
      bytes: new Uint8Array([4, 5]),
    })
    expect(saved.status).toBe('saved')
    expect(invoke).toHaveBeenCalledWith(
      'desktop_save_file',
      expect.any(Uint8Array),
      { headers: { [DESKTOP_FILE_SESSION_HEADER]: 'sess-1' } },
    )

    const savedAs = await service.saveFile({
      mode: 'save-as',
      suggestedName: 'copy.txt',
      bytes: new Uint8Array([6, 7]),
    })
    expect(savedAs.status).toBe('saved')
    expect(invoke).toHaveBeenCalledWith(
      'desktop_save_as_file',
      expect.any(Uint8Array),
      { headers: { [DESKTOP_FILE_SUGGESTED_NAME_HEADER]: 'copy.txt' } },
    )

    service.release()
    expect(invoke).toHaveBeenCalledWith('desktop_release_file', {
      sessionId: 'sess-2',
    })
  })
})

describe('tauri activity, clipboard, and platform services', () => {
  test('subscribes to app://system-lifecycle and window minimize events', async () => {
    let focusHandler: ((event: { payload: boolean }) => void) | undefined
    let lifecycleHandler: ((event: { payload: unknown }) => void) | undefined

    const source = createTauriActivitySource({
      isMacOS: true,
      window: {
        onFocusChanged: async (cb) => {
          focusHandler = cb as never
          return () => {}
        },
        isMinimized: async () => true,
      },
      events: {
        listen: async (event, cb) => {
          expect(event).toBe(systemLifecycleEvent)
          lifecycleHandler = cb as never
          return () => {}
        },
      },
    })

    const signals: ActivitySignal[] = []
    const unsubscribe = source.subscribe((signal) => signals.push(signal))

    await Promise.resolve()
    focusHandler?.({ payload: false })
    await Promise.resolve()
    focusHandler?.({ payload: true })
    lifecycleHandler?.({ payload: { type: 'screen-locked' } })
    lifecycleHandler?.({ payload: { type: 'screen-unlocked' } })
    lifecycleHandler?.({ payload: { type: 'system-suspended' } })
    lifecycleHandler?.({ payload: { type: 'system-woke' } })
    lifecycleHandler?.({ payload: { type: 'unknown-event' } })

    expect(signals).toEqual([
      { type: 'window-blurred' },
      { type: 'window-minimized' },
      { type: 'window-focused' },
      { type: 'screen-locked' },
      { type: 'screen-unlocked' },
      { type: 'system-suspended' },
      { type: 'system-woke' },
    ])

    unsubscribe()
  })

  test('writes and clears clipboard via native desktop plugin', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const clear = vi.fn().mockResolvedValue(undefined)
    const api = createTauriClipboardApi({ native: { writeText, clear } })

    expect(api.capabilities).toEqual({ write: 'available', clear: 'reliable' })
    expect(await api.writeText('secret')).toEqual({ status: 'completed' })
    expect(await api.clear()).toEqual({ status: 'completed' })
  })

  test('listens to app://open-settings and app://check-for-updates, tracks fullscreen, and reveals window once', async () => {
    let settingsHandler: (() => void) | undefined
    let checkForUpdatesHandler: (() => void) | undefined
    let resizeHandler: (() => void) | undefined
    let fullscreen = false
    const show = vi.fn().mockResolvedValue(undefined)
    const setFocus = vi.fn().mockResolvedValue(undefined)

    const platform = createTauriPlatformService({
      isMacOS: true,
      events: {
        listen: async (event, cb) => {
          if (event === openSettingsEvent) {
            settingsHandler = () => cb({ payload: null } as never)
          } else if (event === checkForUpdatesEvent) {
            checkForUpdatesHandler = () => cb({ payload: null } as never)
          } else {
            throw new Error(`Unexpected platform event: ${event}`)
          }
          return () => {}
        },
      },
      window: {
        isFullscreen: async () => fullscreen,
        onResized: async (cb) => {
          resizeHandler = () => cb({ payload: null } as never)
          return () => {}
        },
        show,
        setFocus,
      },
    })

    const onOpenSettings = vi.fn()
    const unsubSettings = platform.subscribeOpenSettings(onOpenSettings)
    const onCheckForUpdates = vi.fn()
    const unsubUpdates = platform.subscribeCheckForUpdates(onCheckForUpdates)
    await Promise.resolve()
    settingsHandler?.()
    checkForUpdatesHandler?.()
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
    expect(onCheckForUpdates).toHaveBeenCalledTimes(1)

    const fullscreenUpdates: boolean[] = []
    const unsubFullscreen = platform.subscribeFullscreenChange((value) =>
      fullscreenUpdates.push(value),
    )
    await Promise.resolve()
    fullscreen = true
    resizeHandler?.()
    await Promise.resolve()
    expect(fullscreenUpdates).toEqual([false, true])

    await platform.revealWindow()
    await platform.revealWindow()
    expect(show).toHaveBeenCalledTimes(1)
    expect(setFocus).toHaveBeenCalledTimes(1)

    unsubSettings()
    unsubUpdates()
    unsubFullscreen()
  })

  test('openExternal sends the normalized URL to the Rust desktop_open_external command', async () => {
    const invoke = vi.fn().mockResolvedValue(undefined)
    const warn = vi.fn()
    const platform = createTauriPlatformService({
      isMacOS: true,
      invoke,
      log: { warn },
    })

    await expect(
      platform.openExternal('HTTPS://Example.com/docs'),
    ).resolves.toBe(true)
    await expect(
      platform.openExternal('mailto:hello@example.com'),
    ).resolves.toBe(true)

    expect(invoke.mock.calls).toEqual([
      ['desktop_open_external', { url: 'https://example.com/docs' }],
      ['desktop_open_external', { url: 'mailto:hello@example.com' }],
    ])
    expect(warn).not.toHaveBeenCalled()
  })

  test.each([
    'http://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'myapp://open',
    'not a url',
    '',
    `https://example.com/${'a'.repeat(2048)}`,
  ])('openExternal refuses %j before it reaches Rust', async (url) => {
    const invoke = vi.fn().mockResolvedValue(undefined)
    const warn = vi.fn()
    const platform = createTauriPlatformService({
      isMacOS: true,
      invoke,
      log: { warn },
    })

    await expect(platform.openExternal(url)).resolves.toBe(false)

    expect(invoke).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Refused to open an external URL',
      expect.objectContaining({ reason: expect.any(String) }),
    )
  })

  test('openExternal resolves false when the Rust command rejects or invoke throws', async () => {
    const warn = vi.fn()
    const rejecting = createTauriPlatformService({
      isMacOS: true,
      invoke: vi.fn().mockRejectedValue({
        code: 'schemeNotAllowed',
        message: 'Only https: and mailto: URLs can be opened',
      }),
      log: { warn },
    })
    const throwing = createTauriPlatformService({
      isMacOS: true,
      invoke: () => {
        throw new Error('IPC unavailable')
      },
      log: { warn },
    })
    const rateLimited = createTauriPlatformService({
      isMacOS: true,
      invoke: vi.fn().mockRejectedValue({
        code: 'rateLimited',
        message: 'Too many external URLs were opened in a short time',
      }),
      log: { warn },
    })

    await expect(rejecting.openExternal('https://example.com')).resolves.toBe(
      false,
    )
    await expect(throwing.openExternal('https://example.com')).resolves.toBe(
      false,
    )
    await expect(rateLimited.openExternal('https://example.com')).resolves.toBe(
      false,
    )

    expect(warn.mock.calls).toEqual([
      [
        'Could not open an external URL',
        { cause: 'Only https: and mailto: URLs can be opened' },
      ],
      ['Could not open an external URL', { cause: 'IPC unavailable' }],
      [
        'Could not open an external URL',
        { cause: 'Too many external URLs were opened in a short time' },
      ],
    ])
  })

  test('getBuildManifest fetches and parses version.json from the app origin', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            buildId: '1.0.0-desktop',
            version: '1.0.0',
            builtAt: '2026-01-01T00:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    const platform = createTauriPlatformService({
      isMacOS: true,
      baseUrl: '/',
      fetch: fetchMock as unknown as typeof fetch,
    })

    await expect(platform.getBuildManifest()).resolves.toEqual({
      buildId: '1.0.0-desktop',
      version: '1.0.0',
      builtAt: '2026-01-01T00:00:00.000Z',
    })
    expect(fetchMock).toHaveBeenCalledWith('/version.json', {
      cache: 'no-store',
      signal: undefined,
    })
  })
})
