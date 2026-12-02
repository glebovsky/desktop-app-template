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
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ buildId, version, builtAt }, null, 2)}\n`,
      })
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
