import { afterEach, describe, expect, test, vi } from 'vitest'

import { createNativeBrowserPlatformService } from './native-browser-platform-service'

describe('native browser platform service: openExternal', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('requests a new tab without an opener or a referrer, and resolves true once the request is made', async () => {
    // With `noopener`, `window.open` returns `null` for an opened tab and for
    // a blocked popup alike. `true` means the browser was asked, nothing more.
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const platform = createNativeBrowserPlatformService()

    await expect(
      platform.openExternal('https://example.com/docs'),
    ).resolves.toBe(true)

    expect(open).toHaveBeenCalledExactlyOnceWith(
      'https://example.com/docs',
      '_blank',
      'noopener,noreferrer',
    )
  })

  test('requests a mailto URL the same way', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const platform = createNativeBrowserPlatformService()

    await expect(
      platform.openExternal('mailto:hello@example.com'),
    ).resolves.toBe(true)

    expect(open).toHaveBeenCalledExactlyOnceWith(
      'mailto:hello@example.com',
      '_blank',
      'noopener,noreferrer',
    )
  })

  test.each([
    'http://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'myapp://open',
    'not a url',
    '',
  ])('refuses %j, logs a warning, and opens nothing', async (url) => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const warn = vi.fn()
    const platform = createNativeBrowserPlatformService({ log: { warn } })

    await expect(platform.openExternal(url)).resolves.toBe(false)

    expect(open).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Refused to open an external URL',
      expect.objectContaining({ reason: expect.any(String) }),
    )
  })

  test('resolves false when window.open throws', async () => {
    vi.spyOn(window, 'open').mockImplementation(() => {
      throw new Error('blocked')
    })
    const warn = vi.fn()
    const platform = createNativeBrowserPlatformService({ log: { warn } })

    await expect(platform.openExternal('https://example.com')).resolves.toBe(
      false,
    )
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'Could not open an external URL',
      { cause: 'blocked' },
    )
  })
})

describe('native browser platform service: getBuildManifest', () => {
  test('fetches and parses version.json with cache no-store and AbortSignal', async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            buildId: '1.0.0-abc123',
            version: '1.0.0',
            builtAt: '2026-01-02T03:04:05.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    const platform = createNativeBrowserPlatformService({
      baseUrl: '/app',
      fetch: fetchMock as unknown as typeof fetch,
    })

    await expect(platform.getBuildManifest(controller.signal)).resolves.toEqual(
      {
        buildId: '1.0.0-abc123',
        version: '1.0.0',
        builtAt: '2026-01-02T03:04:05.000Z',
      },
    )
    expect(fetchMock).toHaveBeenCalledWith('/app/version.json', {
      cache: 'no-store',
      signal: controller.signal,
    })
  })

  test('rejects on HTTP error or invalid manifest payload', async () => {
    const failingPlatform = createNativeBrowserPlatformService({
      baseUrl: '/',
      fetch: vi.fn(
        async () => new Response('missing', { status: 404 }),
      ) as unknown as typeof fetch,
    })
    await expect(failingPlatform.getBuildManifest()).rejects.toThrow(
      'Failed to load build manifest (HTTP 404)',
    )

    const malformedPlatform = createNativeBrowserPlatformService({
      baseUrl: '/',
      fetch: vi.fn(
        async () =>
          new Response(JSON.stringify({ buildId: 'only-id' }), { status: 200 }),
      ) as unknown as typeof fetch,
    })
    await expect(malformedPlatform.getBuildManifest()).rejects.toThrow(
      'Build manifest is missing required fields',
    )
  })
})
