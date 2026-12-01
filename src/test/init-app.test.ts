import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'

import {
  initApp,
  parseInitArgs,
  slugifyName,
  toRustLibName,
  validateInitOptions,
} from '../../scripts/init-app.mjs'

const tempDirs: string[] = []

function createTempTemplateFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'template-init-test-'))
  tempDirs.push(dir)

  mkdirSync(join(dir, 'src'), { recursive: true })
  mkdirSync(join(dir, 'src-tauri/src'), { recursive: true })

  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'desktop-app-template', version: '1.0.0' }, null, 2)}\n`,
  )
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><head><title>Desktop App</title></head><body></body></html>\n',
  )
  writeFileSync(
    join(dir, 'src/app.config.ts'),
    `export const appConfig = {\n  name: 'Desktop App',\n  storagePrefix: 'desktop-app-template',\n}\n`,
  )
  writeFileSync(
    join(dir, 'src-tauri/tauri.conf.json'),
    `${JSON.stringify(
      {
        productName: 'Desktop App',
        identifier: 'com.example.desktopapp',
        app: { windows: [{ label: 'main', title: 'Desktop App' }] },
      },
      null,
      2,
    )}\n`,
  )
  writeFileSync(
    join(dir, 'src-tauri/Cargo.toml'),
    `[package]\nname = "desktop-app-template"\ndescription = "Reusable template"\n\n[lib]\nname = "desktop_app_template_lib"\n`,
  )
  writeFileSync(
    join(dir, 'src-tauri/src/main.rs'),
    'fn main() {\n    desktop_app_template_lib::run();\n}\n',
  )
  writeFileSync(
    join(dir, '.template-meta.json'),
    `${JSON.stringify(
      {
        templateRepo: 'glebovsky/desktop-app-template',
        templateVersion: '1.0.0',
        templateCommit: '',
      },
      null,
      2,
    )}\n`,
  )

  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('scripts/init-app.mjs', () => {
  test('parses flags and derives slug and Rust lib names', () => {
    const parsed = parseInitArgs([
      '--name',
      'Acme Notes',
      '--slug',
      'acme-notes',
      '--identifier',
      'com.acme.notes',
      '--dry-run',
    ])
    expect(parsed.name).toBe('Acme Notes')
    expect(parsed.slug).toBe('acme-notes')
    expect(parsed.identifier).toBe('com.acme.notes')
    expect(parsed.dryRun).toBe(true)
    expect(slugifyName('Acme Studio Pro!')).toBe('acme-studio-pro')
    expect(toRustLibName('acme-notes')).toBe('acme_notes_lib')
  })

  test('validates required flags and rejects macOS-unsafe .app identifiers', () => {
    expect(() => validateInitOptions({})).toThrow(/Missing required --name/)
    expect(() =>
      validateInitOptions({ name: 'Demo', identifier: 'com.acme.demo.app' }),
    ).toThrow(/Invalid --identifier/)
    expect(() =>
      validateInitOptions({ name: 'Demo', slug: '99-invalid' }),
    ).toThrow(/Invalid --slug/)
  })

  test('supports --dry-run without mutating files', () => {
    const root = createTempTemplateFixture()
    const logs: string[] = []

    const result = initApp(
      {
        name: 'Acme Studio',
        slug: 'acme-studio',
        identifier: 'com.acme.studio',
        dryRun: true,
        root,
      },
      { write: (line: string) => logs.push(line) },
    )

    expect(result.updatedFiles).toContain('package.json')
    expect(logs.some((line) => line.startsWith('[dry-run]'))).toBe(true)
    expect(
      JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name,
    ).toBe('desktop-app-template')
  })

  test('renames app consistently across web, config, and Tauri manifests', () => {
    const root = createTempTemplateFixture()

    initApp(
      {
        name: 'Acme Studio',
        slug: 'acme-studio',
        identifier: 'com.acme.studio',
        root,
      },
      { write: () => {} },
    )

    expect(
      JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name,
    ).toBe('acme-studio')
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain(
      '<title>Acme Studio</title>',
    )

    const appConfig = readFileSync(join(root, 'src/app.config.ts'), 'utf8')
    expect(appConfig).toContain("name: 'Acme Studio'")
    expect(appConfig).toContain("storagePrefix: 'acme-studio'")

    const tauriConf = JSON.parse(
      readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'),
    )
    expect(tauriConf.productName).toBe('Acme Studio')
    expect(tauriConf.identifier).toBe('com.acme.studio')
    expect(tauriConf.app.windows[0].title).toBe('Acme Studio')

    const cargoToml = readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8')
    expect(cargoToml).toContain('name = "acme-studio"')
    expect(cargoToml).toContain('name = "acme_studio_lib"')
    expect(cargoToml).toContain(
      'description = "Acme Studio desktop application"',
    )

    const mainRs = readFileSync(join(root, 'src-tauri/src/main.rs'), 'utf8')
    expect(mainRs).toContain('acme_studio_lib::run();')
  })

  test('keeps e2e/smoke.spec.ts compatible with renamed initialized apps', () => {
    const root = createTempTemplateFixture()
    const smokeSpecSource = readFileSync(
      resolve(process.cwd(), 'e2e/smoke.spec.ts'),
      'utf8',
    )
    mkdirSync(join(root, 'e2e'), { recursive: true })
    writeFileSync(join(root, 'e2e/smoke.spec.ts'), smokeSpecSource)

    initApp(
      {
        name: 'Acme Studio',
        slug: 'acme-studio',
        identifier: 'com.acme.studio',
        root,
      },
      { write: () => {} },
    )

    const initializedConfig = readFileSync(
      join(root, 'src/app.config.ts'),
      'utf8',
    )
    const nameMatch = initializedConfig.match(/name:\s*'([^']+)'/)
    expect(nameMatch?.[1]).toBe('Acme Studio')

    const initializedSmoke = readFileSync(
      join(root, 'e2e/smoke.spec.ts'),
      'utf8',
    )
    expect(initializedSmoke).not.toContain('Desktop App')
    expect(initializedSmoke).toContain("getByRole('heading', { level: 1 })")
    expect(`Welcome to ${nameMatch?.[1]}`).toMatch(/^Welcome to .+$/)
  })
})
