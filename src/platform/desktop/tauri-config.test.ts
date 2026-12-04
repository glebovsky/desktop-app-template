import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

interface TauriConfig {
  identifier: string
  app: {
    windows: Array<{
      label?: string
      decorations?: boolean
      hiddenTitle?: boolean
      titleBarStyle?: string
      visible?: boolean
      trafficLightPosition?: {
        x: number
        y: number
      }
    }>
    security: {
      csp: string
      devCsp?: string
      freezePrototype?: boolean
    }
  }
}

interface TauriCapability {
  identifier: string
  windows: string[]
  permissions: string[]
}

interface PackageManifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

const readJson = <T>(relativePath: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), relativePath), 'utf8')) as T

const readPermissionSet = (relativePath: string): string[] => {
  const contents = readFileSync(resolve(process.cwd(), relativePath), 'utf8')
  const permissions = contents.match(/permissions\s*=\s*\[([\s\S]*?)\]/)?.[1]

  if (!permissions) {
    throw new Error(`Could not read permissions from ${relativePath}`)
  }

  return Array.from(
    permissions.matchAll(/"([^"]+)"/g),
    ([, permission]) => permission,
  )
}

const expectedPermissions = [
  'desktop-file-service',
  'desktop-updater',
  'desktop-log',
  'desktop-open-external',
  'desktop-close-guard',
  'clipboard-manager:allow-write-text',
  'clipboard-manager:allow-clear',
  'core:event:allow-listen',
  'core:event:allow-unlisten',
  'core:window:allow-start-dragging',
  'core:window:allow-is-minimized',
  'core:window:allow-is-fullscreen',
  'core:window:allow-show',
  'core:window:allow-set-focus',
]

describe('minimal Tauri desktop boundary', () => {
  const config = readJson<TauriConfig>('src-tauri/tauri.conf.json')
  const capability = readJson<TauriCapability>(
    'src-tauri/capabilities/default.json',
  )
  const packageManifest = readJson<PackageManifest>('package.json')
  const cargoManifest = readFileSync(
    resolve(process.cwd(), 'src-tauri/Cargo.toml'),
    'utf8',
  )

  test('pins the exact least-privilege capability allowlist for main', () => {
    expect(capability.identifier).toBe('default')
    expect(capability.windows).toEqual(['main'])
    expect(capability.permissions).toEqual(expectedPermissions)
  })

  test('rejects broad system, window, or clipboard read/image/HTML permissions', () => {
    expect(JSON.stringify(capability.permissions)).not.toMatch(
      /allow-emit|invoke|fs|shell|global-shortcut|clipboard-manager:allow-read/,
    )
    expect(capability.permissions).not.toContain('core:window:default')
    expect(
      capability.permissions.filter((permission) =>
        permission.startsWith('core:window:'),
      ),
    ).toEqual([
      'core:window:allow-start-dragging',
      'core:window:allow-is-minimized',
      'core:window:allow-is-fullscreen',
      'core:window:allow-show',
      'core:window:allow-set-focus',
    ])
    expect(capability.permissions).not.toContain(
      'clipboard-manager:allow-read-text',
    )
    expect(capability.permissions).not.toContain(
      'clipboard-manager:allow-read-image',
    )
    expect(capability.permissions).not.toContain(
      'clipboard-manager:allow-write-image',
    )
    expect(capability.permissions).not.toContain(
      'clipboard-manager:allow-write-html',
    )
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-dialog',
    )
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-fs',
    )
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-updater',
    )
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-process',
    )
    expect(packageManifest.devDependencies).not.toHaveProperty(
      '@tauri-apps/plugin-updater',
    )
    expect(packageManifest.devDependencies).not.toHaveProperty(
      '@tauri-apps/plugin-process',
    )
    expect(capability.permissions).not.toContain('updater:default')
    expect(capability.permissions).not.toContain('process:default')
    expect(cargoManifest).not.toContain('tauri-plugin-process')
  })

  test('defines the exact five custom desktop file-service permissions', () => {
    expect(
      readPermissionSet('src-tauri/permissions/desktop-file-service.toml'),
    ).toEqual([
      'allow-desktop-open-file',
      'allow-desktop-read-file',
      'allow-desktop-save-file',
      'allow-desktop-save-as-file',
      'allow-desktop-release-file',
    ])
  })

  test('defines the exact three custom desktop updater facade permissions', () => {
    expect(
      readPermissionSet('src-tauri/permissions/desktop-updater.toml'),
    ).toEqual([
      'allow-desktop-updater-status',
      'allow-desktop-check-for-update',
      'allow-desktop-install-update',
    ])
  })

  test('defines the single custom desktop log permission without the log plugin API', () => {
    expect(readPermissionSet('src-tauri/permissions/desktop-log.toml')).toEqual(
      ['allow-desktop-log'],
    )
    expect(
      capability.permissions.filter((permission) =>
        permission.startsWith('log:'),
      ),
    ).toEqual([])
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-log',
    )
    expect(packageManifest.devDependencies).not.toHaveProperty(
      '@tauri-apps/plugin-log',
    )
  })

  test('defines the single custom open-external permission and keeps the opener plugin away from the webview', () => {
    expect(
      readPermissionSet('src-tauri/permissions/desktop-open-external.toml'),
    ).toEqual(['allow-desktop-open-external'])
    expect(
      capability.permissions.filter((permission) =>
        permission.startsWith('opener:'),
      ),
    ).toEqual([])
    expect(packageManifest.dependencies).not.toHaveProperty(
      '@tauri-apps/plugin-opener',
    )
    expect(packageManifest.devDependencies).not.toHaveProperty(
      '@tauri-apps/plugin-opener',
    )

    // The crate is a dependency for its Rust `open_url` function only. The
    // plugin itself must stay unregistered, or its commands and its
    // link-click init script would reach the webview.
    const rustEntry = readFileSync(
      resolve(process.cwd(), 'src-tauri/src/lib.rs'),
      'utf8',
    )
    expect(cargoManifest).toContain('tauri-plugin-opener = ')
    expect(rustEntry).not.toMatch(/tauri_plugin_opener::(init|Builder)/)
    expect(rustEntry).toContain('.plugin(navigation_lock::init())')
  })

  test('defines the exact two custom desktop close-guard permissions without window close or destroy permissions', () => {
    expect(
      readPermissionSet('src-tauri/permissions/desktop-close-guard.toml'),
    ).toEqual(['allow-desktop-set-close-guard', 'allow-desktop-confirm-close'])
    expect(capability.permissions).not.toContain('core:window:allow-close')
    expect(capability.permissions).not.toContain('core:window:allow-destroy')
  })

  test('registers exactly the commands the app manifest declares', () => {
    const quotedNames = (source: string, pattern: RegExp): string[] =>
      Array.from(
        source.match(pattern)?.[1].matchAll(/"?(desktop_\w+)"?/g) ?? [],
        ([, name]) => name,
      )
    const buildScript = readFileSync(
      resolve(process.cwd(), 'src-tauri/build.rs'),
      'utf8',
    )
    const rustEntry = readFileSync(
      resolve(process.cwd(), 'src-tauri/src/lib.rs'),
      'utf8',
    )
    const expectedCommands = [
      'desktop_open_file',
      'desktop_read_file',
      'desktop_save_file',
      'desktop_save_as_file',
      'desktop_release_file',
      'desktop_updater_status',
      'desktop_check_for_update',
      'desktop_install_update',
      'desktop_log',
      'desktop_open_external',
      'desktop_set_close_guard',
      'desktop_confirm_close',
    ]

    expect(quotedNames(buildScript, /\.commands\(&\[([\s\S]*?)\]\)/)).toEqual(
      expectedCommands,
    )
    expect(quotedNames(rustEntry, /generate_handler!\[([\s\S]*?)\]/)).toEqual(
      expectedCommands,
    )
  })

  test('enforces strict CSP script-src and separates dev sources', () => {
    expect(config.app.security.csp).not.toMatch(
      /(?<!http:\/\/ipc\.)localhost|localhost(?![;\s]|$)|ws:|unsafe-eval/,
    )
    expect(config.app.security.csp).toContain("style-src-attr 'unsafe-inline'")
    expect(config.app.security.devCsp).toContain('http://localhost:1420')
    expect(config.app.security.devCsp).toContain('ws://localhost:1420')
    expect(config.app.security.devCsp).not.toMatch(/unsafe-eval/)

    for (const policy of [
      config.app.security.csp,
      config.app.security.devCsp,
    ]) {
      const scriptSources = policy
        ?.split(';')
        .find((directive) => directive.trim().startsWith('script-src '))
        ?.trim()
        .split(/\s+/)
        .slice(1)
      expect(scriptSources).toEqual(
        policy === config.app.security.csp
          ? ["'self'"]
          : ["'self'", 'http://localhost:1420'],
      )
    }
  })

  test('freezes Object.prototype in the desktop webview', () => {
    expect(config.app.security.freezePrototype).toBe(true)
  })

  test('uses anti-flash hidden startup and native macOS overlay chrome', () => {
    const mainWindow = config.app.windows[0]

    expect(mainWindow.label).toBe('main')
    expect(mainWindow.visible).toBe(false)
    expect(mainWindow.decorations).toBe(true)
    expect(mainWindow.titleBarStyle).toBe('Overlay')
    expect(mainWindow.hiddenTitle).toBe(true)
    expect(mainWindow.trafficLightPosition).toEqual({ x: 16, y: 17 })
    expect(config.identifier).not.toMatch(/\.app$/)
  })

  test('pins macOS lifecycle observer crates in Cargo.toml', () => {
    const sectionStart = '[target.\'cfg(target_os = "macos")\'.dependencies]'
    const macOSDependencies = cargoManifest
      .slice(cargoManifest.indexOf(sectionStart))
      .split('\n[dev-dependencies]')[0]
      .trim()

    expect(macOSDependencies).toBe(
      `
${sectionStart}
block2 = "0.6.2"
objc2-app-kit = { version = "0.3.2", default-features = false, features = [
  "NSWorkspace",
] }
objc2-foundation = { version = "0.3.2", default-features = false, features = [
  "NSDistributedNotificationCenter",
  "NSOperation",
  "block2",
] }`.trim(),
    )
  })

  test('documents scripts, prerequisites, and exact narrow capability allowlist in README.md', () => {
    const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8')

    expect(readme).toContain('pnpm run doctor')
    expect(readme).toContain('pnpm run tauri:dev')
    expect(readme).toContain('pnpm run tauri:build')
    expect(readme).toContain('does not grant broad system permissions')
    expect(readme).toContain('freezePrototype')
    expect(readme).toContain('Xcode')
    for (const permission of expectedPermissions) {
      expect(readme).toContain(`\`${permission}\``)
    }
  })
})
