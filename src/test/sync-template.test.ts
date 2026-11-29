import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'

import {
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

    const ignored = readSyncIgnorePaths(process.cwd())
    expect(ignored).toContain('src/app.config.ts')
    expect(ignored).toContain('src/theme/tokens.css')
    expect(ignored).toContain('src/features/')
    expect(ignored).toContain('src/routes/')
    expect(ignored).toContain('.template-meta.json')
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
    writeFileSync(join(upstream, 'src/app.config.ts'), 'export const name = "Template"\n')
    writeFileSync(join(upstream, 'src/theme/tokens.css'), ':root { --accent: red; }\n')
    writeFileSync(join(upstream, 'src/shell.ts'), 'export const version = "1.1.0"\n')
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
    writeFileSync(join(downstream, 'src/app.config.ts'), 'export const name = "My Custom App"\n')
    writeFileSync(join(downstream, 'src/theme/tokens.css'), ':root { --accent: blue; }\n')
    writeFileSync(join(downstream, 'src/shell.ts'), 'export const version = "1.0.0"\n')
    git(downstream, 'add', '.')
    git(downstream, 'commit', '-m', 'initial app commit')
    git(downstream, 'remote', 'add', 'template', upstream)

    // 3. Dry run first
    const dryResult = syncTemplate(
      { root: downstream, dryRun: true },
      { write: () => {} },
    )
    expect(dryResult.dryRun).toBe(true)
    expect(readFileSync(join(downstream, 'src/shell.ts'), 'utf8')).toContain('1.0.0')

    // 4. Real sync
    const logs: string[] = []
    const result = syncTemplate(
      { root: downstream },
      { write: (line: string) => logs.push(line) },
    )

    expect(result.dryRun).toBe(false)
    expect(result.upstreamCommit).toBe(upstreamHead)
    expect(result.syncBranch).toBe(`chore/template-sync-${upstreamHead.slice(0, 7)}`)
    expect(logs.some((line) => line.includes('pnpm install && pnpm run check'))).toBe(true)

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
})
