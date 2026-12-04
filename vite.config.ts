import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

function readPackageVersion(): string {
  const raw = readFileSync(new URL('./package.json', import.meta.url), 'utf8')
  const parsed = JSON.parse(raw) as { version?: unknown }
  return typeof parsed.version === 'string' && parsed.version.trim().length > 0
    ? parsed.version.trim()
    : '0.0.0'
}

function createBuildManifestPlugin(): Plugin {
  const version = readPackageVersion()
  let buildId = 'dev'
  let builtAt = new Date().toISOString()
  let base = '/'

  const renderManifest = () =>
    `${JSON.stringify({ buildId, version, builtAt }, null, 2)}\n`

  return {
    name: 'app-build-manifest',
    config(_config, { command }) {
      const isProductionBuild = command === 'build' && !process.env.VITEST
      builtAt = new Date().toISOString()

      if (isProductionBuild) {
        const envBuildId = process.env.APP_BUILD_ID?.trim()
        buildId =
          envBuildId && envBuildId.length > 0
            ? envBuildId
            : `${version}-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`
      } else {
        buildId = 'dev'
      }

      return {
        define: {
          __APP_BUILD_ID__: JSON.stringify(buildId),
          __APP_VERSION__: JSON.stringify(version),
        },
      }
    },
    configResolved(resolved) {
      base = resolved.base || '/'
    },
    configureServer(server) {
      const manifestPath = base.endsWith('/')
        ? `${base}version.json`
        : `${base}/version.json`
      server.middlewares.use((req, res, next) => {
        const pathname = req.url?.split('?')[0]
        if (
          (req.method === 'GET' || req.method === 'HEAD') &&
          pathname === manifestPath
        ) {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          if (req.method === 'HEAD') {
            res.end()
          } else {
            res.end(renderManifest())
          }
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: renderManifest(),
      })
    },
  }
}

const CSP_CONFIG_KEY = '`app.security.csp` in src-tauri/tauri.conf.json'

// Sources that only resolve inside the Tauri webview (IPC and asset protocols).
const DESKTOP_ONLY_CSP_SOURCE =
  /^(?:(?:ipc|asset|tauri):|https?:\/\/(?:ipc|asset|tauri)\.localhost)$/

// Directives the CSP spec ignores when the policy is delivered through <meta>.
const META_UNSUPPORTED_CSP_DIRECTIVES = new Set([
  'frame-ancestors',
  'report-uri',
  'sandbox',
])

/**
 * Parses a Tauri `app.security.csp` value (a policy string, or a map of
 * directive name to a source string or source list) into ordered directives.
 */
export function parseCspDirectives(csp: unknown): Array<[string, string[]]> {
  const splitSources = (value: string): string[] =>
    value.split(/\s+/).filter(Boolean)

  if (typeof csp === 'string') {
    return csp
      .split(';')
      .map(splitSources)
      .filter((tokens) => tokens.length > 0)
      .map(([name, ...sources]) => [name.toLowerCase(), sources])
  }

  if (csp !== null && typeof csp === 'object' && !Array.isArray(csp)) {
    return Object.entries(csp).map(([name, value]) => {
      const sources = Array.isArray(value) ? value : [value]
      if (!sources.every((source) => typeof source === 'string')) {
        throw new Error(
          `Invalid ${CSP_CONFIG_KEY}: directive "${name}" must be a string or a list of strings.`,
        )
      }
      return [name.toLowerCase(), splitSources(sources.join(' '))]
    })
  }

  return []
}

/**
 * Converts the desktop policy into the one the web build enforces: the same
 * directives, minus Tauri-only sources and directives a meta tag cannot carry.
 * Returns `null` when the value holds no directive a meta tag can carry.
 */
export function toWebCsp(csp: unknown): string | null {
  const directives = parseCspDirectives(csp)
    .filter(([name]) => !META_UNSUPPORTED_CSP_DIRECTIVES.has(name))
    .map(([name, sources]) => {
      const webSources = sources.filter(
        (source) => !DESKTOP_ONLY_CSP_SOURCE.test(source),
      )
      // A directive whose sources were all desktop-only must stay closed.
      return [name, ...(webSources.length > 0 ? webSources : ["'none'"])].join(
        ' ',
      )
    })

  return directives.length > 0 ? directives.join('; ') : null
}

/**
 * Adds the web policy to `index.html` as a CSP meta tag. Leaves the HTML
 * untouched when the Tauri CLI runs the build (`TAURI_ENV_PLATFORM`), because
 * Tauri sends its own policy with nonces and a second policy would intersect.
 * That is the only case without a meta tag: a web build with no usable policy
 * throws, so it cannot ship unprotected.
 */
export function injectCspMeta(
  html: string,
  csp: unknown,
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.TAURI_ENV_PLATFORM) {
    return html
  }

  const policy = toWebCsp(csp)
  if (policy === null) {
    throw new Error(
      `Cannot build the web app without a Content Security Policy: ${CSP_CONFIG_KEY} is missing, empty, or has no directive a meta tag can carry. Set it to a policy string or a directive map.`,
    )
  }

  const content = policy.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const meta = `<meta http-equiv="Content-Security-Policy" content="${content}" />`
  // Keep the charset declaration first (it must sit in the first 1024 bytes)
  // and the policy ahead of every script and stylesheet it governs.
  const anchor =
    html.match(/<meta\s[^>]*charset=[^>]*>/i) ?? html.match(/<head[^>]*>/i)

  if (anchor?.index === undefined) {
    throw new Error(
      'Cannot inject the Content Security Policy: index.html has no <head>.',
    )
  }

  const insertAt = anchor.index + anchor[0].length
  return `${html.slice(0, insertAt)}\n    ${meta}${html.slice(insertAt)}`
}

function readTauriProductionCsp(): unknown {
  const raw = readFileSync(
    new URL('./src-tauri/tauri.conf.json', import.meta.url),
    'utf8',
  )
  const parsed = JSON.parse(raw) as {
    app?: { security?: { csp?: unknown } }
  }
  return parsed.app?.security?.csp
}

function createCspMetaPlugin(): Plugin {
  return {
    name: 'app-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return injectCspMeta(html, readTauriProductionCsp())
    },
  }
}

const SONNER_ENTRY = /[\\/]sonner[\\/]dist[\\/]index\.m?js(?:\?|$)/
const SONNER_STYLE_INJECTION = /^__insertCSS\("(?:[^"\\]|\\.)*"\);?$/m

/**
 * Removes the call that makes Sonner append its stylesheet as an inline
 * `<style>` at import time. `style-src 'self'` blocks that element on web and
 * desktop, so `src/ui/primitives/sonner.tsx` imports `sonner/dist/styles.css`
 * instead and the bundle serves it as a same-origin stylesheet.
 */
export function stripSonnerStyleInjection(code: string): string {
  if (!code.includes('__insertCSS(')) {
    return code
  }

  const stripped = code.replace(SONNER_STYLE_INJECTION, '')
  if (stripped === code) {
    throw new Error(
      'Sonner changed how it injects its stylesheet. Update stripSonnerStyleInjection() in vite.config.ts so the production build stays free of inline <style> elements.',
    )
  }

  return stripped
}

function createSonnerStylesheetPlugin(): Plugin {
  return {
    name: 'app-sonner-stylesheet',
    apply: 'build',
    transform: {
      filter: { id: SONNER_ENTRY },
      handler(code) {
        return { code: stripSonnerStyleInjection(code), map: null }
      },
    },
  }
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@app': fileURLToPath(new URL('./src/app', import.meta.url)),
      '@ui': fileURLToPath(new URL('./src/ui', import.meta.url)),
      src: fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    createBuildManifestPlugin(),
    createCspMetaPlugin(),
    createSonnerStylesheetPlugin(),
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  server: {
    port: 1420,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    setupFiles: ['./src/test/setup.ts'],
  },
})
