import { execFileSync, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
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
  normalizePrefix,
  parseSyncArgs,
  readSyncIgnorePaths,
  syncTemplate,
} from '../../scripts/sync-template.mjs'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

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

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('scripts/sync-template.mjs', () => {
  test('parses flags and reads .templatesyncignore paths', () => {
    const parsed = parseSyncArgs([
      '--remote',
      'upstream',
      '--branch',
      'next',
      '--dry-run',
    ])
    expect(parsed.remote).toBe('upstream')
    expect(parsed.branch).toBe('next')
    expect(parsed.dryRun).toBe(true)

    const withSeparator = parseSyncArgs([
      '--',
      '--prefix',
      'apps/web',
      '--dry-run',
    ])
    expect(withSeparator.prefix).toBe('apps/web')
    expect(withSeparator.dryRun).toBe(true)

    const dryRunWithSeparator = parseSyncArgs(['--', '--dry-run'])
    expect(dryRunWithSeparator.dryRun).toBe(true)

    for (const flag of ['--remote', '--branch', '--root', '--prefix']) {
      expect(() => parseSyncArgs([flag])).toThrow(`Missing value for ${flag}.`)
      expect(() => parseSyncArgs([flag, '--'])).toThrow(
        `Missing value for ${flag}.`,
      )
      expect(() => parseSyncArgs([flag, '--dry-run'])).toThrow(
        `Missing value for ${flag}.`,
      )
    }

    const ignored = readSyncIgnorePaths(process.cwd())
    expect(ignored).toContain('src/app.config.ts')
    expect(ignored).toContain('src/theme/tokens.css')
    expect(ignored).toContain('src/theme/custom.css')
    expect(ignored).toContain('src/features/')
    expect(ignored).toContain('src/routes/')
    expect(ignored).toContain('.template-meta.json')
    expect(ignored).not.toContain('src/theme/base-tokens.css')
    expect(ignored).not.toContain('src/app/config/template-defaults.ts')
  })

  test('refuses to run when working tree is dirty', () => {
    const repo = makeTempDir('sync-dirty-')
    git(repo, 'init', '-b', 'main')
    writeFileSync(join(repo, 'README.md'), 'init\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '-m', 'init')
    writeFileSync(join(repo, 'README.md'), 'dirty\n')

    expect(() => syncTemplate({ root: repo }, { write: () => {} })).toThrow(
      /uncommitted changes/,
    )
  })

  test('syncs upstream template updates while preserving .templatesyncignore paths', () => {
    // 1. Create an upstream template repository
    const upstream = makeTempDir('sync-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src/theme'), { recursive: true })
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      'src/app.config.ts\nsrc/theme/tokens.css\n.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.1.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/app.config.ts'),
      'export const name = "Template"\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/tokens.css'),
      ':root { --accent: red; }\n',
    )
    writeFileSync(
      join(upstream, 'src/shell.ts'),
      'export const version = "1.1.0"\n',
    )
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v1.1.0')
    const upstreamHead = git(upstream, 'rev-parse', 'HEAD')

    // 2. Create an independent downstream app repository (unrelated history, as with GitHub "Use this template")
    const downstream = makeTempDir('sync-downstream-')
    git(downstream, 'init', '-b', 'main')
    git(downstream, 'config', 'user.name', 'Test Bot')
    git(downstream, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(downstream, 'src/theme'), { recursive: true })
    writeFileSync(
      join(downstream, '.templatesyncignore'),
      'src/app.config.ts\nsrc/theme/tokens.css\n.template-meta.json\n',
    )
    writeFileSync(
      join(downstream, '.template-meta.json'),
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
    writeFileSync(
      join(downstream, 'src/app.config.ts'),
      'export const name = "My Custom App"\n',
    )
    writeFileSync(
      join(downstream, 'src/theme/tokens.css'),
      ':root { --accent: blue; }\n',
    )
    writeFileSync(
      join(downstream, 'src/shell.ts'),
      'export const version = "1.0.0"\n',
    )
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'initial app commit')
    git(downstream, 'remote', 'add', 'template', upstream)

    // 3. Dry run first
    const dryResult = syncTemplate(
      { root: downstream, dryRun: true },
      { write: () => {} },
    )
    expect(dryResult.dryRun).toBe(true)
    expect(readFileSync(join(downstream, 'src/shell.ts'), 'utf8')).toContain(
      '1.0.0',
    )

    // 4. Real sync
    const logs: string[] = []
    const result = syncTemplate(
      { root: downstream },
      { write: (line: string) => logs.push(line) },
    )

    expect(result.dryRun).toBe(false)
    expect(result.upstreamCommit).toBe(upstreamHead)
    expect(result.syncBranch).toBe(
      `chore/template-sync-${upstreamHead.slice(0, 7)}`,
    )
    expect(
      logs.some((line) => line.includes('pnpm install && pnpm run check')),
    ).toBe(true)

    // App-owned files preserved!
    expect(readFileSync(join(downstream, 'src/app.config.ts'), 'utf8')).toBe(
      'export const name = "My Custom App"\n',
    )
    expect(readFileSync(join(downstream, 'src/theme/tokens.css'), 'utf8')).toBe(
      ':root { --accent: blue; }\n',
    )

    // Template-owned file updated!
    expect(readFileSync(join(downstream, 'src/shell.ts'), 'utf8')).toBe(
      'export const version = "1.1.0"\n',
    )

    // .template-meta.json updated!
    const meta = JSON.parse(
      readFileSync(join(downstream, '.template-meta.json'), 'utf8'),
    )
    expect(meta.templateCommit).toBe(upstreamHead)
    expect(meta.templateVersion).toBe('1.1.0')
  })

  test('does not leak upstream-added files inside ignored directories while preserving downstream files', () => {
    const upstream = makeTempDir('sync-dir-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src/features'), { recursive: true })
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      'src/features/\n.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.2.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/features/upstream-new.ts'),
      'export const leaked = true\n',
    )
    writeFileSync(
      join(upstream, 'src/shell.ts'),
      'export const version = "1.2.0"\n',
    )
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream adds src/features/upstream-new.ts')

    const downstream = makeTempDir('sync-dir-downstream-')
    git(downstream, 'init', '-b', 'main')
    git(downstream, 'config', 'user.name', 'Test Bot')
    git(downstream, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(downstream, 'src/features'), { recursive: true })
    writeFileSync(
      join(downstream, '.templatesyncignore'),
      'src/features/\n.template-meta.json\n',
    )
    writeFileSync(
      join(downstream, '.template-meta.json'),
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
    writeFileSync(
      join(downstream, 'src/features/custom-page.ts'),
      'export const custom = true\n',
    )
    writeFileSync(
      join(downstream, 'src/shell.ts'),
      'export const version = "1.0.0"\n',
    )
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'initial downstream commit')
    git(downstream, 'remote', 'add', 'template', upstream)

    const result = syncTemplate({ root: downstream }, { write: () => {} })

    expect(result.remainingConflicts).toEqual([])
    expect(existsSync(join(downstream, 'src/features/upstream-new.ts'))).toBe(
      false,
    )
    expect(
      readFileSync(join(downstream, 'src/features/custom-page.ts'), 'utf8'),
    ).toBe('export const custom = true\n')
    expect(git(downstream, 'ls-files', 'src/features')).toBe(
      'src/features/custom-page.ts',
    )
    expect(readFileSync(join(downstream, 'src/shell.ts'), 'utf8')).toBe(
      'export const version = "1.2.0"\n',
    )
  })

  test('exits non-zero when a modify/delete conflict leaves unmerged files and workflow refuses to commit', () => {
    // 1. Create a shared base commit so downstream and upstream share history
    const upstream = makeTempDir('sync-conflict-upstream-')
    git(upstream, 'init', '-b', 'main')
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      '.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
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
    writeFileSync(join(upstream, 'shared.txt'), 'base line\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'base commit')

    // 2. Clone into downstream and delete shared.txt
    const downstream = makeTempDir('sync-conflict-downstream-')
    git(downstream, 'clone', upstream, '.')
    git(downstream, 'config', 'user.name', 'Test Bot')
    git(downstream, 'config', 'user.email', 'test@example.com')
    git(downstream, 'remote', 'rename', 'origin', 'template')
    git(downstream, 'rm', 'shared.txt')
    git(downstream, 'commit', '-m', 'downstream deletes shared.txt')

    // 3. Upstream modifies shared.txt -> guaranteed modify/delete conflict even with -X theirs
    writeFileSync(join(upstream, 'shared.txt'), 'upstream modified line\n')
    git(upstream, 'add', 'shared.txt')
    git(upstream, 'commit', '-m', 'upstream modifies shared.txt')

    // 4. Invoke CLI and verify non-zero exit code + unmerged entry reported
    const scriptPath = resolve(process.cwd(), 'scripts/sync-template.mjs')
    const cli = spawnSync(
      process.execPath,
      [scriptPath, '--root', downstream],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Test Bot',
          GIT_AUTHOR_EMAIL: 'test@example.com',
          GIT_COMMITTER_NAME: 'Test Bot',
          GIT_COMMITTER_EMAIL: 'test@example.com',
        },
      },
    )

    expect(cli.status).toBe(1)
    expect(cli.stderr).toContain('shared.txt')
    expect(git(downstream, 'diff', '--name-only', '--diff-filter=U')).toBe(
      'shared.txt',
    )

    // 5. Verify GitHub workflow refuses to run git add -A while unmerged entries exist
    const workflow = readFileSync(
      resolve(process.cwd(), '.github/workflows/template-sync.yml'),
      'utf8',
    )
    const unmergedCheckIndex = workflow.indexOf(
      'git diff --name-only --diff-filter=U',
    )
    const gitAddIndex = workflow.indexOf('git add -A')
    expect(unmergedCheckIndex).toBeGreaterThan(-1)
    expect(gitAddIndex).toBeGreaterThan(unmergedCheckIndex)
  })

  test('propagates new upstream built-in palettes while preserving downstream tokens.css, custom.css, and app.config.ts', () => {
    const upstream = makeTempDir('sync-layered-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src/theme'), { recursive: true })
    mkdirSync(join(upstream, 'src/app/config'), { recursive: true })

    const syncIgnore = [
      'src/app.config.ts',
      'src/theme/tokens.css',
      'src/theme/custom.css',
      '.template-meta.json',
      '',
    ].join('\n')

    writeFileSync(join(upstream, '.templatesyncignore'), syncIgnore)
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.3.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/theme/base-tokens.css'),
      ':root { --accent: oklch(0.518 0.253 323.949); }\n[data-palette="nord"] { --accent: oklch(0.55 0.12 230); }\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/tokens.css'),
      '/* upstream stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/custom.css'),
      '/* upstream custom stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/app/config/template-defaults.ts'),
      "export const builtInPalettes = [{ id: 'default', label: 'Default' }, { id: 'nord', label: 'Nord' }]\n",
    )
    writeFileSync(
      join(upstream, 'src/app.config.ts'),
      "export const appConfig = defineAppConfig({ name: 'Desktop App' })\n",
    )
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream adds nord palette')

    const downstream = makeTempDir('sync-layered-downstream-')
    git(downstream, 'init', '-b', 'main')
    git(downstream, 'config', 'user.name', 'Test Bot')
    git(downstream, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(downstream, 'src/theme'), { recursive: true })
    mkdirSync(join(downstream, 'src/app/config'), { recursive: true })

    writeFileSync(join(downstream, '.templatesyncignore'), syncIgnore)
    writeFileSync(
      join(downstream, '.template-meta.json'),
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
    writeFileSync(
      join(downstream, 'src/theme/base-tokens.css'),
      ':root { --accent: oklch(0.518 0.253 323.949); }\n',
    )
    writeFileSync(
      join(downstream, 'src/theme/tokens.css'),
      '[data-palette="ocean"] { --accent: oklch(0.48 0.14 225); }\n',
    )
    writeFileSync(
      join(downstream, 'src/theme/custom.css'),
      '.my-custom-widget { border-radius: 1rem; }\n',
    )
    writeFileSync(
      join(downstream, 'src/app/config/template-defaults.ts'),
      "export const builtInPalettes = [{ id: 'default', label: 'Default' }]\n",
    )
    writeFileSync(
      join(downstream, 'src/app.config.ts'),
      "export const appConfig = defineAppConfig({ name: 'Acme Studio', extraPalettes: [{ id: 'ocean', label: 'Ocean' }] })\n",
    )
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'initial downstream app')
    git(downstream, 'remote', 'add', 'template', upstream)

    const logs: string[] = []
    const result = syncTemplate(
      { root: downstream },
      { write: (line: string) => logs.push(line) },
    )

    expect(result.remainingConflicts).toEqual([])
    expect(logs.some((line) => line.includes('[hint]'))).toBe(false)
    // Upstream built-in palette flows into downstream automatically
    expect(
      readFileSync(join(downstream, 'src/theme/base-tokens.css'), 'utf8'),
    ).toContain('[data-palette="nord"]')
    expect(
      readFileSync(
        join(downstream, 'src/app/config/template-defaults.ts'),
        'utf8',
      ),
    ).toContain("id: 'nord'")
    // App-owned overrides remain untouched
    expect(readFileSync(join(downstream, 'src/theme/tokens.css'), 'utf8')).toBe(
      '[data-palette="ocean"] { --accent: oklch(0.48 0.14 225); }\n',
    )
    expect(readFileSync(join(downstream, 'src/theme/custom.css'), 'utf8')).toBe(
      '.my-custom-widget { border-radius: 1rem; }\n',
    )
    expect(readFileSync(join(downstream, 'src/app.config.ts'), 'utf8')).toBe(
      "export const appConfig = defineAppConfig({ name: 'Acme Studio', extraPalettes: [{ id: 'ocean', label: 'Ocean' }] })\n",
    )
  })

  test('upgrades a legacy pre-defineAppConfig downstream app cleanly and prints a migration hint', () => {
    const upstream = makeTempDir('sync-legacy-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src/theme'), { recursive: true })
    mkdirSync(join(upstream, 'src/app/config'), { recursive: true })

    writeFileSync(
      join(upstream, '.templatesyncignore'),
      [
        'src/app.config.ts',
        'src/theme/tokens.css',
        'src/theme/custom.css',
        '.template-meta.json',
        '',
      ].join('\n'),
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.3.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/theme/base-tokens.css'),
      ':root { --accent: oklch(0.518 0.253 323.949); }\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/tokens.css'),
      '/* upstream override stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/custom.css'),
      '/* upstream custom stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/app/config/template-defaults.ts'),
      "export const builtInPalettes = [{ id: 'default', label: 'Default' }]\n",
    )
    writeFileSync(
      join(upstream, 'src/app.config.ts'),
      "export const appConfig = defineAppConfig({ name: 'Desktop App' })\n",
    )
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream introduces layered defaults')

    // Legacy downstream app created before defineAppConfig(), base-tokens.css, and custom.css
    const downstream = makeTempDir('sync-legacy-downstream-')
    git(downstream, 'init', '-b', 'main')
    git(downstream, 'config', 'user.name', 'Test Bot')
    git(downstream, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(downstream, 'src/theme'), { recursive: true })

    writeFileSync(
      join(downstream, '.templatesyncignore'),
      [
        'src/app.config.ts',
        'src/theme/tokens.css',
        '.template-meta.json',
        '',
      ].join('\n'),
    )
    writeFileSync(
      join(downstream, '.template-meta.json'),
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
    const legacyTokensCss = ':root { --accent: oklch(0.5 0.2 250); }\n'
    const legacyAppConfig =
      "export const appConfig = { name: 'Legacy App', palettes: [{ id: 'default', label: 'Default' }] }\n"
    writeFileSync(join(downstream, 'src/theme/tokens.css'), legacyTokensCss)
    writeFileSync(join(downstream, 'src/app.config.ts'), legacyAppConfig)
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'legacy downstream initial commit')
    git(downstream, 'remote', 'add', 'template', upstream)

    const logs: string[] = []
    const result = syncTemplate(
      { root: downstream },
      { write: (line: string) => logs.push(line) },
    )

    expect(result.remainingConflicts).toEqual([])
    expect(existsSync(join(downstream, 'src/theme/base-tokens.css'))).toBe(true)
    expect(existsSync(join(downstream, 'src/theme/custom.css'))).toBe(true)
    expect(
      existsSync(join(downstream, 'src/app/config/template-defaults.ts')),
    ).toBe(true)
    expect(readSyncIgnorePaths(downstream)).toContain('src/theme/custom.css')
    expect(readFileSync(join(downstream, 'src/app.config.ts'), 'utf8')).toBe(
      legacyAppConfig,
    )
    expect(readFileSync(join(downstream, 'src/theme/tokens.css'), 'utf8')).toBe(
      legacyTokensCss,
    )
    expect(
      logs.some(
        (line) =>
          line.startsWith('[hint]') &&
          line.includes('defineAppConfig()') &&
          line.includes('docs/template-guide.md'),
      ),
    ).toBe(true)
  })

  test('normalizes valid prefixes and rejects invalid --prefix values', () => {
    expect(normalizePrefix('apps/app')).toBe('apps/app')
    expect(normalizePrefix(' ./apps/app/ ')).toBe('apps/app')
    expect(normalizePrefix('apps\\desktop\\')).toBe('apps/desktop')

    const parsed = parseSyncArgs(['--prefix', './apps/app/'])
    expect(parsed.prefix).toBe('apps/app')

    expect(() => normalizePrefix('')).toThrow(/Invalid --prefix/)
    expect(() => normalizePrefix('   ')).toThrow(/Invalid --prefix/)
    expect(() => normalizePrefix('.')).toThrow(/Invalid --prefix/)
    expect(() => normalizePrefix('./')).toThrow(/Invalid --prefix/)
    expect(() => normalizePrefix('../outside')).toThrow(/path traversal/)
    expect(() => normalizePrefix('apps/../../outside')).toThrow(
      /path traversal/,
    )
    expect(() => normalizePrefix('/abs/path')).toThrow(/absolute paths/)
    expect(() => normalizePrefix('C:\\abs\\path')).toThrow(/absolute paths/)
    expect(() => parseSyncArgs(['--prefix'])).toThrow(/Missing value/)
    expect(() => parseSyncArgs(['--prefix', '--dry-run'])).toThrow(
      /Missing value/,
    )

    const repo = makeTempDir('sync-invalid-prefix-')
    git(repo, 'init', '-b', 'main')
    writeFileSync(join(repo, 'README.md'), 'root\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '-m', 'init')

    expect(() =>
      syncTemplate({ root: repo, prefix: '../outside' }, { write: () => {} }),
    ).toThrow(/path traversal/)
    expect(() =>
      syncTemplate({ root: repo, prefix: '/tmp/nope' }, { write: () => {} }),
    ).toThrow(/absolute paths/)
    expect(() =>
      syncTemplate({ root: repo, prefix: 'apps/missing' }, { write: () => {} }),
    ).toThrow(/does not exist/)

    writeFileSync(
      join(repo, '.template-meta.json'),
      `${JSON.stringify({ templatePrefix: '../escape' }, null, 2)}\n`,
    )
    expect(() => syncTemplate({ root: repo }, { write: () => {} })).toThrow(
      /path traversal/,
    )
  })

  test('syncs monorepo subfolder added via git subtree --squash across consecutive syncs without touching siblings or repo root', () => {
    // 1. Upstream template v1.0.0
    const upstream = makeTempDir('sync-mono-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src/theme'), { recursive: true })
    mkdirSync(join(upstream, 'src/app/config'), { recursive: true })
    mkdirSync(join(upstream, 'src/features'), { recursive: true })
    mkdirSync(join(upstream, 'src/routes'), { recursive: true })
    mkdirSync(join(upstream, 'src/ui'), { recursive: true })
    mkdirSync(join(upstream, '.github/workflows'), { recursive: true })

    const syncIgnore = [
      'src/app.config.ts',
      'src/theme/tokens.css',
      'src/theme/custom.css',
      'src/features/',
      'src/routes/',
      '.template-meta.json',
      '',
    ].join('\n')

    writeFileSync(join(upstream, '.templatesyncignore'), syncIgnore)
    writeFileSync(
      join(upstream, '.template-meta.json'),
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
    writeFileSync(
      join(upstream, 'src/theme/base-tokens.css'),
      ':root { --accent: oklch(0.518 0.253 323.949); }\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/tokens.css'),
      '/* upstream tokens stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/theme/custom.css'),
      '/* upstream custom stub */\n',
    )
    writeFileSync(
      join(upstream, 'src/app/config/template-defaults.ts'),
      "export const builtInPalettes = [{ id: 'default', label: 'Default' }]\n",
    )
    writeFileSync(
      join(upstream, 'src/app.config.ts'),
      "export const appConfig = defineAppConfig({ name: 'Desktop App' })\n",
    )
    writeFileSync(
      join(upstream, 'src/features/home.ts'),
      'export const templateHome = true\n',
    )
    writeFileSync(
      join(upstream, 'src/routes/index.tsx'),
      'export const templateRoute = true\n',
    )
    writeFileSync(
      join(upstream, 'src/shell.ts'),
      'export const version = "1.0.0"\n',
    )
    writeFileSync(
      join(upstream, 'src/deprecated.ts'),
      'export const legacy = true\n',
    )
    writeFileSync(
      join(upstream, '.github/workflows/template-sync.yml'),
      'name: Template Sync\n',
    )
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v1.0.0')

    // 2. Existing monorepo with sibling apps/site and root workspace files
    const mono = makeTempDir('sync-mono-repo-')
    git(mono, 'init', '-b', 'main')
    git(mono, 'config', 'user.name', 'Test Bot')
    git(mono, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(mono, 'apps/site'), { recursive: true })
    mkdirSync(join(mono, '.github/workflows'), { recursive: true })
    const rootWorkspace = 'packages:\n  - apps/*\n'
    const rootPkg = '{"name": "acme-monorepo", "private": true}\n'
    const rootCi = 'name: Monorepo CI\n'
    const siteHtml = '<!doctype html><h1>Acme Marketing Site</h1>\n'
    writeFileSync(join(mono, 'pnpm-workspace.yaml'), rootWorkspace)
    writeFileSync(join(mono, 'package.json'), rootPkg)
    writeFileSync(join(mono, '.github/workflows/ci.yml'), rootCi)
    writeFileSync(join(mono, 'apps/site/index.html'), siteHtml)
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'initial monorepo')

    // Import template into apps/app using git subtree add --squash (unrelated histories)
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

    // Customize app-owned files under apps/app/ and delete apps/app/.github/ while ignoring .github/
    const customAppConfig =
      "export const appConfig = defineAppConfig({ name: 'Acme Desktop', extraPalettes: [{ id: 'ocean', label: 'Ocean' }] })\n"
    const customTokensCss =
      '[data-palette="ocean"] { --accent: oklch(0.48 0.14 225); }\n'
    const customCss = '.acme-card { border-radius: 1rem; }\n'
    const customFeature = 'export const acmeFeature = true\n'
    const customRoute = 'export const acmeRoute = true\n'
    writeFileSync(join(mono, 'apps/app/src/app.config.ts'), customAppConfig)
    writeFileSync(join(mono, 'apps/app/src/theme/tokens.css'), customTokensCss)
    writeFileSync(join(mono, 'apps/app/src/theme/custom.css'), customCss)
    writeFileSync(
      join(mono, 'apps/app/src/features/custom-page.ts'),
      customFeature,
    )
    writeFileSync(join(mono, 'apps/app/src/routes/custom.tsx'), customRoute)
    rmSync(join(mono, 'apps/app/.github'), { recursive: true, force: true })
    writeFileSync(
      join(mono, 'apps/app/.templatesyncignore'),
      `${syncIgnore}.github/\n`,
    )
    git(mono, 'add', '-A')
    git(mono, 'commit', '-m', 'customize apps/app')

    // 3. Upstream v1.1.0: new built-in palette, new file, modified file, deleted file,
    // and ignored-dir additions (src/features/, src/routes/, .github/)
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.1.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/theme/base-tokens.css'),
      ':root { --accent: oklch(0.518 0.253 323.949); }\n[data-palette="nord"] { --accent: oklch(0.55 0.12 230); }\n',
    )
    writeFileSync(
      join(upstream, 'src/app/config/template-defaults.ts'),
      "export const builtInPalettes = [{ id: 'default', label: 'Default' }, { id: 'nord', label: 'Nord' }]\n",
    )
    writeFileSync(
      join(upstream, 'src/shell.ts'),
      'export const version = "1.1.0"\n',
    )
    writeFileSync(
      join(upstream, 'src/ui/new-widget.ts'),
      'export const widget = "v1.1.0"\n',
    )
    writeFileSync(
      join(upstream, 'src/features/upstream-leaked.ts'),
      'export const shouldNotLeak = true\n',
    )
    writeFileSync(
      join(upstream, 'src/routes/upstream-leaked.tsx'),
      'export const leakedRoute = true\n',
    )
    writeFileSync(
      join(upstream, '.github/workflows/template-sync.yml'),
      'name: Template Sync v1.1.0\n',
    )
    writeFileSync(
      join(upstream, '.github/workflows/upstream-added.yml'),
      'name: Upstream Added Workflow\n',
    )
    rmSync(join(upstream, 'src/deprecated.ts'))
    git(upstream, 'add', '-A')
    git(upstream, 'commit', '-m', 'upstream v1.1.0')
    const upstreamV110 = git(upstream, 'rev-parse', 'HEAD')

    // 4. Dry-run preview with --prefix
    const dryLogs: string[] = []
    const dry = syncTemplate(
      { root: mono, prefix: 'apps/app', dryRun: true },
      { write: (line: string) => dryLogs.push(line) },
    )
    expect(dry.dryRun).toBe(true)
    expect(dry.prefix).toBe('apps/app')
    expect(dryLogs.some((line) => line.includes('into apps/app/'))).toBe(true)
    expect(readFileSync(join(mono, 'apps/app/src/shell.ts'), 'utf8')).toContain(
      '1.0.0',
    )

    // 5. Real Sync #1 with explicit prefix
    const sync1 = syncTemplate(
      { root: mono, prefix: 'apps/app' },
      { write: () => {} },
    )
    expect(sync1.dryRun).toBe(false)
    expect(sync1.prefix).toBe('apps/app')
    expect(sync1.upstreamCommit).toBe(upstreamV110)
    expect(sync1.remainingConflicts).toEqual([])

    // Upstream changes landed strictly under apps/app/
    expect(
      readFileSync(join(mono, 'apps/app/src/theme/base-tokens.css'), 'utf8'),
    ).toContain('[data-palette="nord"]')
    expect(
      readFileSync(
        join(mono, 'apps/app/src/app/config/template-defaults.ts'),
        'utf8',
      ),
    ).toContain("id: 'nord'")
    expect(readFileSync(join(mono, 'apps/app/src/shell.ts'), 'utf8')).toBe(
      'export const version = "1.1.0"\n',
    )
    expect(
      readFileSync(join(mono, 'apps/app/src/ui/new-widget.ts'), 'utf8'),
    ).toBe('export const widget = "v1.1.0"\n')
    expect(existsSync(join(mono, 'apps/app/src/deprecated.ts'))).toBe(false)

    // Zero leaked files at repo root!
    expect(existsSync(join(mono, 'src'))).toBe(false)
    expect(existsSync(join(mono, '.template-meta.json'))).toBe(false)
    expect(existsSync(join(mono, '.templatesyncignore'))).toBe(false)

    // Sibling and root monorepo files 100% untouched!
    expect(readFileSync(join(mono, 'apps/site/index.html'), 'utf8')).toBe(
      siteHtml,
    )
    expect(readFileSync(join(mono, 'pnpm-workspace.yaml'), 'utf8')).toBe(
      rootWorkspace,
    )
    expect(readFileSync(join(mono, 'package.json'), 'utf8')).toBe(rootPkg)
    expect(readFileSync(join(mono, '.github/workflows/ci.yml'), 'utf8')).toBe(
      rootCi,
    )

    // Protected app-owned files preserved and ignored directory has no leaks
    expect(readFileSync(join(mono, 'apps/app/src/app.config.ts'), 'utf8')).toBe(
      customAppConfig,
    )
    expect(
      readFileSync(join(mono, 'apps/app/src/theme/tokens.css'), 'utf8'),
    ).toBe(customTokensCss)
    expect(
      readFileSync(join(mono, 'apps/app/src/theme/custom.css'), 'utf8'),
    ).toBe(customCss)
    expect(
      readFileSync(join(mono, 'apps/app/src/features/custom-page.ts'), 'utf8'),
    ).toBe(customFeature)
    expect(
      existsSync(join(mono, 'apps/app/src/features/upstream-leaked.ts')),
    ).toBe(false)
    expect(
      readFileSync(join(mono, 'apps/app/src/routes/custom.tsx'), 'utf8'),
    ).toBe(customRoute)
    expect(
      existsSync(join(mono, 'apps/app/src/routes/upstream-leaked.tsx')),
    ).toBe(false)
    // Ignored path absent from HEAD (.github/) stays absent despite upstream edits/additions
    expect(existsSync(join(mono, 'apps/app/.github'))).toBe(false)

    // apps/app/.template-meta.json updated including templatePrefix
    const meta1 = JSON.parse(
      readFileSync(join(mono, 'apps/app/.template-meta.json'), 'utf8'),
    )
    expect(meta1.templateCommit).toBe(upstreamV110)
    expect(meta1.templateVersion).toBe('1.1.0')
    expect(meta1.templatePrefix).toBe('apps/app')

    // Commit Sync #1 so we can test a second consecutive sync!
    git(mono, 'commit', '-m', 'chore: sync template v1.1.0 into apps/app')

    // 6. Upstream v1.2.0: another modify, add, and delete
    writeFileSync(
      join(upstream, '.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.2.0',
          templateCommit: '',
        },
        null,
        2,
      )}\n`,
    )
    writeFileSync(
      join(upstream, 'src/shell.ts'),
      'export const version = "1.2.0"\n',
    )
    writeFileSync(
      join(upstream, 'src/ui/second-widget.ts'),
      'export const second = true\n',
    )
    rmSync(join(upstream, 'src/ui/new-widget.ts'))
    git(upstream, 'add', '-A')
    git(upstream, 'commit', '-m', 'upstream v1.2.0')
    const upstreamV120 = git(upstream, 'rev-parse', 'HEAD')

    // 7. Real Sync #2 run from inside apps/app WITHOUT --prefix (auto-detected via templatePrefix!)
    const sync2 = syncTemplate(
      { root: resolve(mono, 'apps/app') },
      { write: () => {} },
    )
    expect(sync2.prefix).toBe('apps/app')
    expect(sync2.upstreamCommit).toBe(upstreamV120)
    expect(sync2.remainingConflicts).toEqual([])
    expect(readFileSync(join(mono, 'apps/app/src/shell.ts'), 'utf8')).toBe(
      'export const version = "1.2.0"\n',
    )
    expect(existsSync(join(mono, 'apps/app/src/ui/new-widget.ts'))).toBe(false)
    expect(
      readFileSync(join(mono, 'apps/app/src/ui/second-widget.ts'), 'utf8'),
    ).toBe('export const second = true\n')
    expect(existsSync(join(mono, 'src'))).toBe(false)
    expect(readFileSync(join(mono, 'apps/site/index.html'), 'utf8')).toBe(
      siteHtml,
    )

    const meta2 = JSON.parse(
      readFileSync(join(mono, 'apps/app/.template-meta.json'), 'utf8'),
    )
    expect(meta2.templateCommit).toBe(upstreamV120)
    expect(meta2.templateVersion).toBe('1.2.0')
    expect(meta2.templatePrefix).toBe('apps/app')
  }, 20_000)

  test('auto-detects prefix from subdirectory path when .template-meta.json has no templatePrefix yet', () => {
    const upstream = makeTempDir('sync-autodetect-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src'), { recursive: true })
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      '.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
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
    writeFileSync(join(upstream, 'src/shell.ts'), 'export const v = 1\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v1')

    const mono = makeTempDir('sync-autodetect-mono-')
    git(mono, 'init', '-b', 'main')
    git(mono, 'config', 'user.name', 'Test Bot')
    git(mono, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(mono, 'apps/site'), { recursive: true })
    writeFileSync(join(mono, 'apps/site/index.html'), '<h1>Site</h1>\n')
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'init mono')
    git(mono, 'remote', 'add', 'template', upstream)
    git(mono, 'fetch', 'template', 'main')
    git(
      mono,
      'subtree',
      'add',
      '--prefix=apps/desktop',
      'template',
      'main',
      '--squash',
    )

    // Upstream v2
    writeFileSync(join(upstream, 'src/shell.ts'), 'export const v = 2\n')
    writeFileSync(join(upstream, 'src/added.ts'), 'export const added = true\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v2')

    // Run from inside apps/desktop without --prefix and without templatePrefix in .template-meta.json
    const result = syncTemplate(
      { root: resolve(mono, 'apps/desktop') },
      { write: () => {} },
    )
    expect(result.prefix).toBe('apps/desktop')
    expect(result.remainingConflicts).toEqual([])
    expect(readFileSync(join(mono, 'apps/desktop/src/shell.ts'), 'utf8')).toBe(
      'export const v = 2\n',
    )
    expect(existsSync(join(mono, 'apps/desktop/src/added.ts'))).toBe(true)
    expect(existsSync(join(mono, 'src/added.ts'))).toBe(false)
    expect(readFileSync(join(mono, 'apps/site/index.html'), 'utf8')).toBe(
      '<h1>Site</h1>\n',
    )
    const meta = JSON.parse(
      readFileSync(join(mono, 'apps/desktop/.template-meta.json'), 'utf8'),
    )
    expect(meta.templatePrefix).toBe('apps/desktop')
  }, 20_000)

  test('detects modify/delete conflicts inside a prefixed monorepo subfolder and exits non-zero', () => {
    const upstream = makeTempDir('sync-mono-conflict-upstream-')
    git(upstream, 'init', '-b', 'main')
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      '.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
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
    writeFileSync(join(upstream, 'shared.txt'), 'base line\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream base')

    const mono = makeTempDir('sync-mono-conflict-repo-')
    git(mono, 'init', '-b', 'main')
    git(mono, 'config', 'user.name', 'Test Bot')
    git(mono, 'config', 'user.email', 'test@example.com')
    mkdirSync(join(mono, 'apps/site'), { recursive: true })
    writeFileSync(join(mono, 'apps/site/index.html'), '<h1>Site</h1>\n')
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'init mono')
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
    git(mono, 'rm', 'apps/app/shared.txt')
    git(mono, 'commit', '-m', 'downstream deletes apps/app/shared.txt')

    writeFileSync(join(upstream, 'shared.txt'), 'upstream modified line\n')
    git(upstream, 'add', 'shared.txt')
    git(upstream, 'commit', '-m', 'upstream modifies shared.txt')

    const scriptPath = resolve(process.cwd(), 'scripts/sync-template.mjs')
    const cli = spawnSync(
      process.execPath,
      [scriptPath, '--root', mono, '--prefix', 'apps/app'],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Test Bot',
          GIT_AUTHOR_EMAIL: 'test@example.com',
          GIT_COMMITTER_NAME: 'Test Bot',
          GIT_COMMITTER_EMAIL: 'test@example.com',
        },
      },
    )

    expect(cli.status).toBe(1)
    expect(cli.stderr).toContain('apps/app/shared.txt')
    expect(git(mono, 'diff', '--name-only', '--diff-filter=U')).toBe(
      'apps/app/shared.txt',
    )
    expect(readFileSync(join(mono, 'apps/site/index.html'), 'utf8')).toBe(
      '<h1>Site</h1>\n',
    )

    const workflow = readFileSync(
      resolve(process.cwd(), '.github/workflows/template-sync.yml'),
      'utf8',
    )
    expect(workflow).toContain('prefix:')
    expect(workflow).toContain('--prefix')
  }, 20_000)

  test('rejects Git option injection in --branch and --remote before invoking git fetch', () => {
    const upstream = makeTempDir('sync-inject-upstream-')
    git(upstream, 'init', '-b', 'main')
    writeFileSync(join(upstream, 'README.md'), 'upstream\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'init')

    const downstream = makeTempDir('sync-inject-downstream-')
    git(downstream, 'init', '-b', 'main')
    writeFileSync(join(downstream, 'README.md'), 'downstream\n')
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'init')
    git(downstream, 'remote', 'add', 'template', upstream)

    const payloadDir = makeTempDir('sync-inject-payload-')
    const markerPath = join(payloadDir, 'pwned')
    const payloadPath = join(payloadDir, 'payload.sh')
    writeFileSync(payloadPath, `#!/bin/sh\ntouch "${markerPath}"\nexit 1\n`)
    chmodSync(payloadPath, 0o755)

    expect(() =>
      syncTemplate(
        { root: downstream, branch: `--upload-pack=${payloadPath}` },
        { write: () => {} },
      ),
    ).toThrow(/Invalid --branch/)
    expect(existsSync(markerPath)).toBe(false)

    expect(() =>
      syncTemplate(
        { root: downstream, branch: 'main:refs/heads/pwn' },
        { write: () => {} },
      ),
    ).toThrow(/Invalid --branch/)
    expect(() =>
      syncTemplate(
        { root: downstream, branch: 'bad..branch' },
        { write: () => {} },
      ),
    ).toThrow(/Invalid --branch/)
    expect(() =>
      syncTemplate(
        { root: downstream, remote: `--upload-pack=${payloadPath}` },
        { write: () => {} },
      ),
    ).toThrow(/Invalid --remote/)
    expect(() =>
      syncTemplate(
        { root: downstream, remote: '-template' },
        { write: () => {} },
      ),
    ).toThrow(/Invalid --remote/)
    expect(existsSync(markerPath)).toBe(false)
  })

  test('refuses stale or mismatched templatePrefix in .template-meta.json instead of modifying a sibling app', () => {
    const upstream = makeTempDir('sync-mismatch-upstream-')
    git(upstream, 'init', '-b', 'main')
    mkdirSync(join(upstream, 'src'), { recursive: true })
    writeFileSync(
      join(upstream, '.templatesyncignore'),
      '.template-meta.json\n',
    )
    writeFileSync(
      join(upstream, '.template-meta.json'),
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
    writeFileSync(join(upstream, 'src/shell.ts'), 'export const v = 1\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v1')

    const mono = makeTempDir('sync-mismatch-mono-')
    git(mono, 'init', '-b', 'main')
    git(mono, 'config', 'user.name', 'Test Bot')
    git(mono, 'config', 'user.email', 'test@example.com')
    writeFileSync(join(mono, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n')
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'init mono')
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
    git(
      mono,
      'subtree',
      'add',
      '--prefix=apps/desktop',
      'template',
      'main',
      '--squash',
    )

    // Put stale/copied templatePrefix pointing to sibling apps/app inside apps/desktop/.template-meta.json
    writeFileSync(
      join(mono, 'apps/desktop/.template-meta.json'),
      `${JSON.stringify(
        {
          templateRepo: 'glebovsky/desktop-app-template',
          templateVersion: '1.0.0',
          templateCommit: '',
          templatePrefix: 'apps/app',
        },
        null,
        2,
      )}\n`,
    )
    git(mono, 'add', '.')
    git(mono, 'commit', '-m', 'write stale templatePrefix in apps/desktop')

    // Upstream v2
    writeFileSync(join(upstream, 'src/shell.ts'), 'export const v = 2\n')
    git(upstream, 'add', '.')
    git(upstream, 'commit', '-m', 'upstream v2')

    expect(() =>
      syncTemplate(
        { root: resolve(mono, 'apps/desktop') },
        { write: () => {} },
      ),
    ).toThrow(/Mismatched templatePrefix "apps\/app"/)

    // Both apps/app and apps/desktop remain untouched at v1
    expect(readFileSync(join(mono, 'apps/app/src/shell.ts'), 'utf8')).toBe(
      'export const v = 1\n',
    )
    expect(readFileSync(join(mono, 'apps/desktop/src/shell.ts'), 'utf8')).toBe(
      'export const v = 1\n',
    )
    expect(git(mono, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
  }, 20_000)
})
