import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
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

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test Bot',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test Bot',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function writeTemplateFixtureFiles(dir: string): void {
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
    readFileSync(resolve(process.cwd(), 'src/app.config.ts'), 'utf8'),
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
}

function createTempTemplateFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'template-init-test-'))
  tempDirs.push(dir)
  writeTemplateFixtureFiles(dir)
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

    const withSeparator = parseInitArgs([
      '--',
      '--name',
      'Acme Notes',
      '--dry-run',
    ])
    expect(withSeparator.name).toBe('Acme Notes')
    expect(withSeparator.dryRun).toBe(true)
  })

  test('rejects missing values, standalone --, and following flags for value-bearing flags', () => {
    for (const flag of [
      '--name',
      '--slug',
      '--identifier',
      '--root',
      '--prefix',
    ]) {
      expect(() => parseInitArgs([flag])).toThrow(`Missing value for ${flag}.`)
      expect(() => parseInitArgs([flag, '--'])).toThrow(
        `Missing value for ${flag}.`,
      )
      expect(() => parseInitArgs([flag, '--dry-run'])).toThrow(
        `Missing value for ${flag}.`,
      )
    }

    expect(() => parseInitArgs(['--name', '--help'])).toThrow(
      'Missing value for --name.',
    )

    expect(() =>
      parseInitArgs([
        '--',
        '--name',
        '--',
        '--slug',
        'separator-test',
        '--identifier',
        'com.example.separatortest',
        '--dry-run',
      ]),
    ).toThrow('Missing value for --name.')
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

  test('records templatePrefix in .template-meta.json inside a monorepo subfolder but omits it at repo root', () => {
    const parsed = parseInitArgs([
      '--name',
      'Acme Studio',
      '--prefix',
      './apps/app/',
    ])
    expect(parsed.prefix).toBe('apps/app')
    expect(() =>
      validateInitOptions({ name: 'Demo', prefix: '../outside' }),
    ).toThrow(/path traversal/)

    // 1. Standalone git repo at root: templatePrefix must be omitted
    const standalone = createTempTemplateFixture()
    git(standalone, 'init', '-b', 'main')
    git(standalone, 'add', '.')
    git(standalone, 'commit', '-m', 'init standalone')

    initApp(
      {
        name: 'Standalone App',
        slug: 'standalone-app',
        identifier: 'com.acme.standalone',
        root: standalone,
      },
      { write: () => {} },
    )
    const standaloneMeta = JSON.parse(
      readFileSync(join(standalone, '.template-meta.json'), 'utf8'),
    )
    expect(standaloneMeta.templatePrefix).toBeUndefined()

    // 2. Monorepo subfolder imported via git subtree add --squash: auto-detects templatePrefix & upstream split SHA
    const upstream = createTempTemplateFixture()
    git(upstream, 'init', '-b', 'main')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream template')
    const upstreamSha = git(upstream, 'rev-parse', 'HEAD')

    const mono = mkdtempSync(join(tmpdir(), 'template-init-mono-'))
    tempDirs.push(mono)
    git(mono, 'init', '-b', 'main')
    mkdirSync(join(mono, 'apps/site'), { recursive: true })
    writeFileSync(join(mono, 'apps/site/index.html'), '<h1>Site</h1>\n')
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'init monorepo')
    git(mono, 'remote', 'add', 'template', upstream)
    git(mono, 'fetch', 'template', 'main')
    git(
      mono,
      'subtree',
      'add',
      '--prefix=apps/app',
      'template',
      'main',
      '--squash',
    )

    const result = initApp(
      {
        name: 'Acme Monorepo App',
        slug: 'acme-monorepo-app',
        identifier: 'com.acme.monoapp',
        root: join(mono, 'apps/app'),
      },
      { write: () => {} },
    )

    expect(result.options.prefix).toBe('apps/app')
    const monoMeta = JSON.parse(
      readFileSync(join(mono, 'apps/app/.template-meta.json'), 'utf8'),
    )
    expect(monoMeta.templatePrefix).toBe('apps/app')
    expect(monoMeta.templateCommit).toBe(upstreamSha)
  }, 15_000)

  test('rejects --prefix symlink escaping the repository without mutating external files', () => {
    const victim = createTempTemplateFixture()
    writeFileSync(
      join(victim, 'package.json'),
      `${JSON.stringify({ name: 'victim', version: '1.0.0' }, null, 2)}\n`,
    )

    const repo = mkdtempSync(join(tmpdir(), 'template-init-symlink-repo-'))
    tempDirs.push(repo)
    git(repo, 'init', '-b', 'main')
    mkdirSync(join(repo, 'apps'), { recursive: true })
    writeFileSync(join(repo, 'README.md'), 'monorepo\n')
    symlinkSync(victim, join(repo, 'apps/app'))
    git(repo, 'add', 'README.md')
    git(repo, 'commit', '-m', 'init repo')

    expect(() =>
      initApp(
        {
          name: 'Escaped App',
          slug: 'escaped',
          identifier: 'com.acme.escaped',
          root: repo,
          prefix: 'apps/app',
        },
        { write: () => {} },
      ),
    ).toThrow(/escapes repository root/)

    // Passing the symlinked subfolder directly as --root with --prefix must also fail
    expect(() =>
      initApp(
        {
          name: 'Escaped App',
          slug: 'escaped',
          identifier: 'com.acme.escaped',
          root: join(repo, 'apps/app'),
          prefix: 'apps/app',
        },
        { write: () => {} },
      ),
    ).toThrow(/must be run inside a git repository/)

    // Even when the external victim directory is itself a git repository, --prefix cannot escape
    git(victim, 'init', '-b', 'main')
    git(victim, 'add', '.')
    git(victim, 'commit', '-m', 'init external victim repo')
    expect(() =>
      initApp(
        {
          name: 'Escaped App',
          slug: 'escaped',
          identifier: 'com.acme.escaped',
          root: join(repo, 'apps/app'),
          prefix: 'apps/app',
        },
        { write: () => {} },
      ),
    ).toThrow(/escapes repository root/)

    expect(
      JSON.parse(readFileSync(join(victim, 'package.json'), 'utf8')).name,
    ).toBe('victim')
  })
})
