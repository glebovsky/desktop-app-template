import { describe, expect, test, vi } from 'vitest'

import {
  checkExternalUrl,
  EXTERNAL_URL_PROTOCOLS,
  openCheckedExternalUrl,
} from './external-url'

describe('checkExternalUrl', () => {
  test('allows only the https: and mailto: protocols', () => {
    expect(EXTERNAL_URL_PROTOCOLS).toEqual(['https:', 'mailto:'])
  })

  test('accepts https URLs and returns the normalized href', () => {
    expect(checkExternalUrl('https://example.com/docs?page=2#intro')).toEqual({
      ok: true,
      href: 'https://example.com/docs?page=2#intro',
    })
    expect(checkExternalUrl('  HTTPS://Example.COM  ')).toEqual({
      ok: true,
      href: 'https://example.com/',
    })
  })

  test('accepts mailto URLs', () => {
    expect(checkExternalUrl('mailto:hello@example.com?subject=Hi')).toEqual({
      ok: true,
      href: 'mailto:hello@example.com?subject=Hi',
    })
  })

  test.each([
    ['http://example.com', 'http:'],
    ['file:///etc/passwd', 'file:'],
    ['javascript:alert(1)', 'javascript:'],
    ['data:text/html,<script>alert(1)</script>', 'data:'],
    ['tel:+15555550100', 'tel:'],
    ['ftp://example.com/file', 'ftp:'],
    ['myapp://open', 'myapp:'],
    ['tauri://localhost', 'tauri:'],
    ['about:blank', 'about:'],
    ['blob:https://example.com/7f8a1b', 'blob:'],
    ['javascript:https://example.com', 'javascript:'],
    ['http://example.com/?next=https://example.com', 'http:'],
  ])('rejects %s by its protocol', (url, protocol) => {
    expect(checkExternalUrl(url)).toEqual({
      ok: false,
      reason: 'protocol-not-allowed',
      protocol,
    })
  })

  test.each([
    '',
    '   ',
    'example.com',
    '/relative/path',
    'https://',
    'https://exa mple.com',
    '://example.com',
  ])('rejects the malformed URL %j', (url) => {
    expect(checkExternalUrl(url)).toEqual({ ok: false, reason: 'malformed' })
  })

  test('rejects a value that is not a string', () => {
    expect(checkExternalUrl(undefined as unknown as string)).toEqual({
      ok: false,
      reason: 'malformed',
    })
  })
})

describe('openCheckedExternalUrl', () => {
  test('opens the normalized URL and resolves true', async () => {
    const open = vi.fn()
    const warn = vi.fn()

    await expect(
      openCheckedExternalUrl('HTTPS://Example.com', open, { warn }),
    ).resolves.toBe(true)

    expect(open).toHaveBeenCalledExactlyOnceWith('https://example.com/')
    expect(warn).not.toHaveBeenCalled()
  })

  test('waits for an asynchronous open', async () => {
    let finish: () => void = () => {}
    const open = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    let settled = false

    const result = openCheckedExternalUrl('https://example.com', open).then(
      (opened) => {
        settled = true
        return opened
      },
    )
    await Promise.resolve()
    expect(settled).toBe(false)

    finish()
    await expect(result).resolves.toBe(true)
  })

  test('resolves false without opening a rejected URL, and logs the reason without the URL', async () => {
    const open = vi.fn()
    const warn = vi.fn()

    await expect(
      openCheckedExternalUrl('http://example.com/?token=secret', open, {
        warn,
      }),
    ).resolves.toBe(false)
    await expect(
      openCheckedExternalUrl('not a url', open, { warn }),
    ).resolves.toBe(false)

    expect(open).not.toHaveBeenCalled()
    expect(warn.mock.calls).toEqual([
      [
        'Refused to open an external URL',
        { reason: 'protocol-not-allowed', protocol: 'http:' },
      ],
      ['Refused to open an external URL', { reason: 'malformed' }],
    ])
  })

  test('resolves false and logs the cause when open throws or rejects', async () => {
    const warn = vi.fn()

    await expect(
      openCheckedExternalUrl(
        'https://example.com',
        () => {
          throw new Error('popup blocked')
        },
        { warn },
      ),
    ).resolves.toBe(false)
    await expect(
      openCheckedExternalUrl(
        'https://example.com',
        () =>
          Promise.reject({ code: 'openFailed', message: 'no handler found' }),
        { warn },
      ),
    ).resolves.toBe(false)
    await expect(
      openCheckedExternalUrl(
        'https://example.com',
        () => Promise.reject('command not allowed'),
        { warn },
      ),
    ).resolves.toBe(false)
    await expect(
      openCheckedExternalUrl(
        'https://example.com',
        () => Promise.reject(null),
        { warn },
      ),
    ).resolves.toBe(false)

    expect(warn.mock.calls).toEqual([
      ['Could not open an external URL', { cause: 'popup blocked' }],
      ['Could not open an external URL', { cause: 'no handler found' }],
      ['Could not open an external URL', { cause: 'command not allowed' }],
      ['Could not open an external URL', { cause: 'Unknown error' }],
    ])
  })

  test('works without a log', async () => {
    await expect(
      openCheckedExternalUrl('file:///etc/passwd', vi.fn()),
    ).resolves.toBe(false)
  })
})
