import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function parseSyncArgs(argv) {
  const options = {
    remote: 'template',
    branch: 'main',
    dryRun: false,
    root: process.cwd(),
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '--remote') {
      options.remote = argv[++index] ?? options.remote
    } else if (arg === '--branch') {
      options.branch = argv[++index] ?? options.branch
    } else if (arg === '--root') {
      options.root = resolve(argv[++index] ?? process.cwd())
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  return options
}

export function readSyncIgnorePaths(root) {
  const ignoreFile = resolve(root, '.templatesyncignore')
  if (!existsSync(ignoreFile)) return []

  return readFileSync(ignoreFile, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

function defaultRunGit(args, { cwd, allowFailure = false } = {}) {
  try {
    return {
      ok: true,
      stdout: execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim(),
    }
  } catch (error) {
    if (allowFailure) {
      return {
        ok: false,
        stdout: error.stdout?.toString?.() ?? '',
        stderr: error.stderr?.toString?.() ?? String(error),
      }
    }
    throw error
  }
}

export function syncTemplate(
  rawOptions = {},
  { runGit = defaultRunGit, write = console.log } = {},
) {
  const remote = rawOptions.remote ?? 'template'
  const branch = rawOptions.branch ?? 'main'
  const dryRun = Boolean(rawOptions.dryRun)
  const root = resolve(rawOptions.root ?? process.cwd())

  const ignoredPaths = readSyncIgnorePaths(root)
  const metaPath = resolve(root, '.template-meta.json')
  const meta = existsSync(metaPath)
    ? JSON.parse(readFileSync(metaPath, 'utf8'))
    : {
        templateRepo: 'glebovsky/desktop-app-template',
        templateVersion: '1.0.0',
        templateCommit: '',
      }

  const upstreamRef = `${remote}/${branch}`
  const status = runGit(['status', '--porcelain'], { cwd: root })
  if (status.stdout.length > 0) {
    throw new Error(
      'Working tree has uncommitted changes. Commit or stash them before running template:sync.',
    )
  }

  const remoteCheck = runGit(['remote', 'get-url', remote], {
    cwd: root,
    allowFailure: true,
  })
  if (!remoteCheck.ok) {
    const repoUrl = `https://github.com/${meta.templateRepo}.git`
    if (dryRun) {
      write(`[dry-run] Would add remote "${remote}" -> ${repoUrl}`)
    } else {
      runGit(['remote', 'add', remote, repoUrl], { cwd: root })
      write(`[remote] Added "${remote}" -> ${repoUrl}`)
    }
  }

  if (dryRun) {
    write(`[dry-run] Would fetch ${remote} ${branch}`)
    write(`[dry-run] Would create sync branch and merge ${upstreamRef}`)
    write(
      `[dry-run] Protected paths (${ignoredPaths.length}): ${ignoredPaths.join(', ')}`,
    )
    return {
      dryRun: true,
      upstreamRef,
      ignoredPaths,
      syncBranch: null,
      upstreamCommit: null,
    }
  }

  runGit(['fetch', remote, branch], { cwd: root })
  const upstreamCommit = runGit(['rev-parse', upstreamRef], {
    cwd: root,
  }).stdout
  const shortSha = upstreamCommit.slice(0, 7)
  const syncBranch = `chore/template-sync-${shortSha}`

  const existingBranch = runGit(
    ['show-ref', '--verify', `refs/heads/${syncBranch}`],
    { cwd: root, allowFailure: true },
  )
  if (existingBranch.ok) {
    runGit(['checkout', syncBranch], { cwd: root })
  } else {
    runGit(['checkout', '-b', syncBranch], { cwd: root })
  }

  const baseCheck = runGit(['merge-base', 'HEAD', upstreamRef], {
    cwd: root,
    allowFailure: true,
  })
  const mergeArgs = ['merge', '--no-commit', '--no-ff', '-X', 'theirs']
  if (!baseCheck.ok) {
    mergeArgs.push('--allow-unrelated-histories')
  }
  mergeArgs.push(upstreamRef)

  const mergeResult = runGit(mergeArgs, { cwd: root, allowFailure: true })

  // A genuine merge conflict still sets MERGE_HEAD; any other failure (e.g. missing git user
  // identity or invalid ref) aborts before touching the working tree and must not be swallowed.
  if (!mergeResult.ok) {
    const mergeHead = runGit(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], {
      cwd: root,
      allowFailure: true,
    })
    if (!mergeHead.ok) {
      throw new Error(
        `git merge failed without starting a merge: ${mergeResult.stderr || mergeResult.stdout || 'unknown error'}`,
      )
    }
  }

  // Restore all app-owned paths declared in .templatesyncignore from HEAD.
  const restoredPaths = []
  for (const ignorePath of ignoredPaths) {
    const normalizedPath = ignorePath.replace(/\/+$/, '')
    if (!normalizedPath || normalizedPath === '.') continue
    const existsInHead = runGit(['cat-file', '-e', `HEAD:${normalizedPath}`], {
      cwd: root,
      allowFailure: true,
    })
    // Remove merged index + worktree entries first so upstream-added files inside
    // ignored directories cannot leak into the downstream repository.
    runGit(['rm', '-rf', '--ignore-unmatch', '--', normalizedPath], {
      cwd: root,
      allowFailure: true,
    })
    // Working tree was verified clean before sync, so any untracked files under
    // this ignored path were introduced by the merge and must be cleaned up.
    runGit(['clean', '-fd', '--', normalizedPath], {
      cwd: root,
      allowFailure: true,
    })
    if (existsInHead.ok) {
      runGit(['checkout', 'HEAD', '--', normalizedPath], {
        cwd: root,
      })
      restoredPaths.push(ignorePath)
    }
  }

  // Update .template-meta.json with the synced upstream commit & version.
  const upstreamMetaRaw = runGit(
    ['show', `${upstreamRef}:.template-meta.json`],
    { cwd: root, allowFailure: true },
  )
  const nextMeta = { ...meta, templateCommit: upstreamCommit }
  if (upstreamMetaRaw.ok && upstreamMetaRaw.stdout) {
    try {
      const upstreamMeta = JSON.parse(upstreamMetaRaw.stdout)
      if (upstreamMeta.templateVersion) {
        nextMeta.templateVersion = upstreamMeta.templateVersion
      }
    } catch {}
  }
  writeFileSync(metaPath, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8')
  runGit(['add', '.template-meta.json'], { cwd: root })

  const unmerged = runGit(['diff', '--name-only', '--diff-filter=U'], {
    cwd: root,
    allowFailure: true,
  })
  const remainingConflicts = unmerged.stdout
    ? unmerged.stdout.split(/\r?\n/).filter(Boolean)
    : []

  write(
    `[sync] Prepared branch ${syncBranch} from ${upstreamRef} (${shortSha})`,
  )
  write(`[sync] Preserved ${restoredPaths.length} app-owned path(s)`)
  if (remainingConflicts.length > 0) {
    write(
      `[sync] Unresolved conflicts remain in: ${remainingConflicts.join(', ')}`,
    )
  }

  const templateDefaultsPath = resolve(
    root,
    'src/app/config/template-defaults.ts',
  )
  const appConfigPath = resolve(root, 'src/app.config.ts')
  if (existsSync(templateDefaultsPath) && existsSync(appConfigPath)) {
    const appConfigSource = readFileSync(appConfigPath, 'utf8')
    if (!/\bdefineAppConfig\s*\(/.test(appConfigSource)) {
      write(
        '[hint] src/app.config.ts does not use defineAppConfig(); wrap it in defineAppConfig() (see docs/template-guide.md) so future upstream themes and shell defaults flow in automatically.',
      )
    }
  }

  write('[next] Review changes, then run: pnpm install && pnpm run check')

  return {
    dryRun: false,
    upstreamRef,
    upstreamCommit,
    syncBranch,
    ignoredPaths,
    restoredPaths,
    remainingConflicts,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const parsed = parseSyncArgs(process.argv.slice(2))
    if (parsed.help) {
      console.log(
        'Usage: pnpm run template:sync -- [--remote template] [--branch main] [--dry-run]',
      )
    } else {
      const result = syncTemplate(parsed)
      if (result.remainingConflicts && result.remainingConflicts.length > 0) {
        console.error(
          `Template sync stopped with ${result.remainingConflicts.length} unresolved conflict(s): ${result.remainingConflicts.join(', ')}`,
        )
        process.exitCode = 1
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
