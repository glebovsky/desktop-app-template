// @vitest-environment node
// vite.config.ts resolves paths from `import.meta.url`, which is only a
// `file:` URL in the Node environment.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

import {
  injectCspMeta,
  parseCspDirectives,
  stripSonnerStyleInjection,
  toWebCsp,
} from '../../vite.config'

interface TauriConfig {
  app: { security: { csp: unknown; devCsp?: unknown } }
}

const readText = (relativePath: string): string =>
  readFileSync(resolve(process.cwd(), relativePath), 'utf8')

const { csp, devCsp } = (
  JSON.parse(readText('src-tauri/tauri.conf.json')) as TauriConfig
).app.security

const sourcesOf = (policy: unknown, directive: string): string[] =>
  parseCspDirectives(policy).find(([name]) => name === directive)?.[1] ?? []

// The only sources Tauri IPC needs: `ipc:` (macOS, Linux, iOS) and
// `http://ipc.localhost` (Windows, Android).
const tauriIpcSources = ['ipc:', 'http://ipc.localhost']

const sampleHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Sample</title>
    <script type="module" src="/assets/index.js"></script>
  </head>
  <body></body>
</html>`

describe('CSP parity between tauri.conf.json csp, devCsp, and the web build', () => {
  test('declares an explicit connect-src that allows same-origin and Tauri IPC in production', () => {
    expect(sourcesOf(csp, 'connect-src')).toEqual(
      expect.arrayContaining(["'self'", ...tauriIpcSources]),
    )
  })

  test('lists every production connect-src origin in devCsp', () => {
    const devSources = sourcesOf(devCsp, 'connect-src')
    const missing = sourcesOf(csp, 'connect-src').filter(
      (source) => !devSources.includes(source),
    )

    expect(
      missing,
      `Add ${missing.join(', ')} to connect-src in app.security.devCsp (src-tauri/tauri.conf.json). It is allowed in csp only, so it would be blocked in dev.`,
    ).toEqual([])
  })

  test('keeps production connect-src free of wildcards, cleartext origins, and loopback hosts', () => {
    const appSources = sourcesOf(csp, 'connect-src').filter(
      (source) => !tauriIpcSources.includes(source),
    )

    for (const source of appSources) {
      expect(
        source,
        `connect-src must not use a wildcard: ${source}`,
      ).not.toContain('*')
      expect(
        source,
        `connect-src must not allow a cleartext origin: ${source}`,
      ).not.toMatch(/^(?:http|ws):/i)
      expect(
        source,
        `connect-src must not allow a loopback host: ${source}`,
      ).not.toMatch(/localhost|127\.0\.0\.1|\[::1\]/i)
    }
  })

  test('keeps script-src and style-src free of unsafe-inline and unsafe-eval in both policies', () => {
    for (const policy of [csp, devCsp]) {
      for (const directive of ['script-src', 'style-src']) {
        const sources = sourcesOf(policy, directive)
        expect(sources).not.toContain("'unsafe-inline'")
        expect(sources).not.toContain("'unsafe-eval'")
      }
    }
  })
})

describe('web build CSP meta tag (vite.config.ts)', () => {
  test('mirrors the tauri.conf.json connect-src and script-src with only the Tauri IPC sources removed', () => {
    const webCsp = toWebCsp(csp)

    expect(sourcesOf(webCsp, 'connect-src')).toEqual(
      sourcesOf(csp, 'connect-src').filter(
        (source) => !tauriIpcSources.includes(source),
      ),
    )
    expect(sourcesOf(webCsp, 'script-src')).toEqual(
      sourcesOf(csp, 'script-src'),
    )
  })

  test('injects the policy right after the charset declaration', () => {
    const html = injectCspMeta(
      sampleHtml,
      "default-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://api.example.com; script-src 'self'",
      {},
    )

    expect(html).toContain(
      `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' https://api.example.com; script-src 'self'" />
    <title>Sample</title>`,
    )
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(
      html.indexOf('<script'),
    )
  })

  test('injects nothing when the Tauri CLI runs the build', () => {
    expect(
      injectCspMeta(sampleHtml, "default-src 'self'", {
        TAURI_ENV_PLATFORM: 'darwin',
      }),
    ).toBe(sampleHtml)
  })

  test.each([
    ['a missing value', undefined],
    ['null', null],
    ['false', false],
    ['an empty string', ''],
    ['a whitespace-only string', '  \n '],
    ['a string of separators only', ' ; ;; '],
    ['an empty directive map', {}],
    ['a list instead of a directive map', ["default-src 'self'"]],
    ['a number', 1],
    ['true', true],
    ['only directives a meta tag cannot carry', "frame-ancestors 'none'"],
  ])('fails the web build when app.security.csp is %s', (_label, value) => {
    expect(() => injectCspMeta(sampleHtml, value, {})).toThrow(
      /`app\.security\.csp` in src-tauri\/tauri\.conf\.json is missing, empty/,
    )
  })

  test.each([
    ['null', { 'default-src': null }],
    ['a number', { 'default-src': 1 }],
    ['a list with a non-string entry', { 'default-src': ["'self'", 1] }],
    ['a nested map', { 'default-src': { self: true } }],
  ])(
    'fails the web build when a directive-map value is %s',
    (_label, value) => {
      expect(() => injectCspMeta(sampleHtml, value, {})).toThrow(
        /Invalid `app\.security\.csp` in src-tauri\/tauri\.conf\.json: directive "default-src" must be a string or a list of strings/,
      )
    },
  )

  test('emits no meta tag only when the Tauri CLI runs the build, even without a policy', () => {
    for (const value of [undefined, null, false, '', {}]) {
      expect(
        injectCspMeta(sampleHtml, value, { TAURI_ENV_PLATFORM: 'darwin' }),
      ).toBe(sampleHtml)
    }
  })

  test('drops desktop-only sources and directives a meta tag cannot carry', () => {
    expect(
      toWebCsp(
        "default-src 'self' asset:; img-src 'self' asset: http://asset.localhost data:; connect-src ipc: http://ipc.localhost; frame-ancestors 'none'; report-uri /csp; sandbox allow-scripts",
      ),
    ).toBe("default-src 'self'; img-src 'self' data:; connect-src 'none'")
  })

  test('accepts the Tauri directive-map form of the policy', () => {
    expect(
      toWebCsp({
        'default-src': "'self'",
        'connect-src': ["'self'", 'ipc:', 'https://api.example.com'],
      }),
    ).toBe("default-src 'self'; connect-src 'self' https://api.example.com")
  })

  test('escapes the policy for the HTML attribute', () => {
    expect(
      injectCspMeta(sampleHtml, 'connect-src https://a.example/?x=1&y="2"', {}),
    ).toContain(
      'content="connect-src https://a.example/?x=1&amp;y=&quot;2&quot;"',
    )
  })

  test('fails the build when index.html has no <head> to carry the policy', () => {
    expect(() =>
      injectCspMeta('<div></div>', "default-src 'self'", {}),
    ).toThrow(/no <head>/)
  })
})

describe('runtime style injection blocked by style-src', () => {
  test('strips the inline <style> injection from the installed Sonner entry', () => {
    const entry = readText('node_modules/sonner/dist/index.mjs')
    const stripped = stripSonnerStyleInjection(entry)

    expect(entry).toMatch(/^__insertCSS\("/m)
    expect(stripped).not.toMatch(/^__insertCSS\(/m)
    expect(stripped.length).toBeLessThan(entry.length)
  })

  test('fails the build when Sonner injects its stylesheet in an unknown way', () => {
    expect(() => stripSonnerStyleInjection('__insertCSS(styles)')).toThrow(
      /Sonner changed how it injects its stylesheet/,
    )
    expect(stripSonnerStyleInjection('export const toast = 1')).toBe(
      'export const toast = 1',
    )
  })

  test('loads the Sonner stylesheet as a same-origin file from the toast primitive', () => {
    expect(readText('src/ui/primitives/sonner.tsx')).toContain(
      'import "sonner/dist/styles.css"',
    )
  })

  test('replaces the Base UI inline <style> element with an adapter rule', () => {
    const adapterCss = readText('src/theme/adapters/shadcn.css')

    expect(readText('src/ui/shell/app-shell.tsx')).toContain(
      '<CSPProvider disableStyleElements>',
    )
    expect(adapterCss).toMatch(
      /\.base-ui-disable-scrollbar\s*\{\s*@apply no-scrollbar;\s*\}/,
    )
  })
})
