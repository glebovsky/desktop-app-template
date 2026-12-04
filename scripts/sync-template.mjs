import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SUBTREE_COMMIT_PATTERN = /^[0-9a-f]{7,40}$/i

function hasControlOrWhitespace(value) {
  if (/\s/.test(value)) return true
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function validateRemoteName(rawRemote, { repoRoot, runGit } = {}) {
  if (typeof rawRemote !== 'string' || rawRemote.length === 0) {
    throw new Error('Invalid --remote: value must be a non-empty remote name.')
  }
  if (rawRemote.trim() !== rawRemote) {
    throw new Error(
      `Invalid --remote "${rawRemote}": leading or trailing whitespace is not allowed.`,
    )
  }
  if (rawRemote.startsWith('-')) {
    throw new Error(
      `Invalid --remote "${rawRemote}": remote name must not start with "-".`,
    )
  }
  if (
    hasControlOrWhitespace(rawRemote) ||
    rawRemote.includes(':') ||
    rawRemote.includes('..') ||
    rawRemote.includes('@{') ||
    rawRemote.startsWith('/') ||
    rawRemote.endsWith('/') ||
    rawRemote.includes('\\')
  ) {
    throw new Error(
      `Invalid --remote "${rawRemote}": contains disallowed characters.`,
    )
  }
  if (repoRoot && runGit) {
    const check = runGit(
      ['check-ref-format', `refs/remotes/${rawRemote}/HEAD`],
      { cwd: repoRoot, allowFailure: true },
    )
    if (!check.ok) {
      throw new Error(
        `Invalid --remote "${rawRemote}": not a valid Git remote name.`,
      )
    }
  }
  return rawRemote
}

function validateBranchName(rawBranch, { repoRoot, runGit } = {}) {
  if (typeof rawBranch !== 'string' || rawBranch.length === 0) {
    throw new Error('Invalid --branch: value must be a non-empty branch name.')
  }
  if (rawBranch.trim() !== rawBranch) {
    throw new Error(
      `Invalid --branch "${rawBranch}": leading or trailing whitespace is not allowed.`,
    )
  }
  if (rawBranch.startsWith('-')) {
    throw new Error(
      `Invalid --branch "${rawBranch}": branch name must not start with "-".`,
    )
  }
  if (
    hasControlOrWhitespace(rawBranch) ||
    rawBranch.includes(':') ||
    rawBranch.includes('..') ||
    rawBranch.includes('@{') ||
    rawBranch.includes('\\')
  ) {
    throw new Error(
      `Invalid --branch "${rawBranch}": contains disallowed characters.`,
    )
  }
  if (repoRoot && runGit) {
    const check = runGit(['check-ref-format', '--branch', rawBranch], {
      cwd: repoRoot,
      allowFailure: true,
    })
    if (!check.ok) {
      throw new Error(
        `Invalid --branch "${rawBranch}": not a valid Git branch name.`,
      )
    }
  }
  return rawBranch
}

export function normalizePrefix(rawPrefix) {
  if (typeof rawPrefix !== 'string') {
    throw new Error('Invalid --prefix: value must be a non-empty string.')
  }

  const trimmed = rawPrefix.trim()
  if (!trimmed) {
    throw new Error(
      'Invalid --prefix: value must be a non-empty relative directory.',
    )
  }

  const posix = trimmed.replace(/\\/g, '/')
  if (
    isAbsolute(trimmed) ||
    posix.startsWith('/') ||
    /^[a-zA-Z]:\//.test(posix)
  ) {
    throw new Error(
      `Invalid --prefix "${rawPrefix}": absolute paths are not allowed.`,
    )
  }

  const rawSegments = posix.split('/')
  const segments = []
  for (const segment of rawSegments) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      throw new Error(
        `Invalid --prefix "${rawPrefix}": path traversal ("..") is not allowed.`,
      )
    }
    segments.push(segment)
  }

  if (segments.length === 0) {
    throw new Error(
      `Invalid --prefix "${rawPrefix}": path must point to a subdirectory inside the repository.`,
    )
  }

  return segments.join('/')
}

function readOptionValue(argv, index, flag) {
  const value = argv[index]
  if (value === undefined || value === '--') {
    throw new Error(`Missing value for ${flag}.`)
  }
  return value
}

export function parseSyncArgs(argv) {
  const options = {
    remote: 'template',
    branch: 'main',
    dryRun: false,
    root: process.cwd(),
    prefix: undefined,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') {
      continue
    }
    if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '--remote') {
      options.remote = readOptionValue(argv, ++index, '--remote')
    } else if (arg === '--branch') {
      options.branch = readOptionValue(argv, ++index, '--branch')
    } else if (arg === '--root') {
      options.root = resolve(readOptionValue(argv, ++index, '--root'))
    } else if (arg === '--prefix') {
      const value = argv[++index]
      if (value === undefined || value.startsWith('--')) {
        throw new Error('Missing value for --prefix.')
      }
      options.prefix = normalizePrefix(value)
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

function defaultRunGit(args, { cwd, allowFailure = false, env } = {}) {
  try {
    return {
      ok: true,
      stdout: execFileSync('git', args, {
        cwd,
        encoding: 'utf8',
        env: env ? { ...process.env, ...env } : process.env,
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

function safeRealpath(targetPath) {
  try {
    return realpathSync(targetPath)
  } catch {
    return resolve(targetPath)
  }
}

function isStrictSubpath(parentDir, childDir) {
  const rel = relative(parentDir, childDir).replace(/\\/g, '/')
  return Boolean(
    rel &&
      rel !== '.' &&
      rel !== '..' &&
      !rel.startsWith('../') &&
      !isAbsolute(rel),
  )
}

function resolvePrefixAndRoots({ rawRoot, rawPrefix, runGit }) {
  const root = resolve(rawRoot ?? process.cwd())
  const realRoot = safeRealpath(root)
  const topLevel = runGit(['rev-parse', '--show-toplevel'], { cwd: realRoot })
  const repoRoot = safeRealpath(topLevel.stdout)

  let prefix = ''
  let prefixSource = 'none'
  if (rawPrefix !== undefined && rawPrefix !== '') {
    prefix = normalizePrefix(rawPrefix)
    prefixSource = 'explicit'
  } else {
    const rootMetaPath = resolve(realRoot, '.template-meta.json')
    let metaPrefix = ''
    if (existsSync(rootMetaPath)) {
      const rootMeta = JSON.parse(readFileSync(rootMetaPath, 'utf8'))
      if (
        typeof rootMeta.templatePrefix === 'string' &&
        rootMeta.templatePrefix.trim().length > 0
      ) {
        metaPrefix = normalizePrefix(rootMeta.templatePrefix)
      }
    }

    if (metaPrefix) {
      prefix = metaPrefix
      prefixSource = 'meta'
    } else if (isStrictSubpath(repoRoot, realRoot)) {
      prefix = normalizePrefix(relative(repoRoot, realRoot))
      prefixSource = 'cwd'
    }
  }

  if (!prefix) {
    return { repoRoot, appRoot: realRoot, prefix: '' }
  }

  const candidateAppRoot = resolve(repoRoot, prefix)
  if (!isStrictSubpath(repoRoot, candidateAppRoot)) {
    throw new Error(
      `Invalid --prefix "${prefix}": path escapes repository root.`,
    )
  }

  if (
    !existsSync(candidateAppRoot) ||
    !statSync(candidateAppRoot).isDirectory()
  ) {
    throw new Error(
      `Invalid --prefix "${prefix}": directory does not exist inside repository root (${repoRoot}).`,
    )
  }

  const realAppRoot = safeRealpath(candidateAppRoot)
  if (!isStrictSubpath(repoRoot, realAppRoot)) {
    throw new Error(
      `Invalid --prefix "${prefix}": resolved directory escapes repository root.`,
    )
  }

  if (prefixSource === 'meta' && realAppRoot !== realRoot) {
    const invokedRel = isStrictSubpath(repoRoot, realRoot)
      ? normalizePrefix(relative(repoRoot, realRoot))
      : '.'
    throw new Error(
      `Mismatched templatePrefix "${prefix}" in ${resolve(realRoot, '.template-meta.json')}: expected "${invokedRel}" to match invoked directory. Update templatePrefix or pass --prefix explicitly.`,
    )
  }

  return { repoRoot, appRoot: realAppRoot, prefix }
}

function resolveValidUpstreamBase(repoRoot, candidateSha, upstreamRef, runGit) {
  if (!candidateSha || !SUBTREE_COMMIT_PATTERN.test(candidateSha)) {
    return null
  }
  const exists = runGit(['cat-file', '-e', `${candidateSha}^{commit}`], {
    cwd: repoRoot,
    allowFailure: true,
  })
  if (!exists.ok) return null

  const mergeBase = runGit(['merge-base', candidateSha, upstreamRef], {
    cwd: repoRoot,
    allowFailure: true,
  })
  return mergeBase.ok && mergeBase.stdout ? mergeBase.stdout : null
}

function findSubtreeSplitCommit(repoRoot, prefix, runGit) {
  const log = runGit(
    [
      'log',
      '-F',
      `--grep=git-subtree-dir: ${prefix}`,
      '--format=%B%x00',
      '-n',
      '20',
    ],
    { cwd: repoRoot, allowFailure: true },
  )
  if (!log.ok || !log.stdout) return null

  const normalizedTarget = prefix.replace(/\/+$/, '')
  for (const rawMessage of log.stdout.split('\0')) {
    const lines = rawMessage.split(/\r?\n/).map((line) => line.trim())
    let matchesDir = false
    let splitSha = null
    for (const line of lines) {
      if (line.startsWith('git-subtree-dir:')) {
        const dirValue = line
          .slice('git-subtree-dir:'.length)
          .trim()
          .replace(/\/+$/, '')
        if (dirValue === normalizedTarget) {
          matchesDir = true
        }
      } else if (line.startsWith('git-subtree-split:')) {
        splitSha = line.slice('git-subtree-split:'.length).trim()
      }
    }
    if (matchesDir && splitSha && SUBTREE_COMMIT_PATTERN.test(splitSha)) {
      return splitSha
    }
  }

  return null
}

function findBaseUpstreamCommit({
  repoRoot,
  prefix,
  meta,
  upstreamRef,
  runGit,
}) {
  if (typeof meta.templateCommit === 'string' && meta.templateCommit.trim()) {
    const fromMeta = resolveValidUpstreamBase(
      repoRoot,
      meta.templateCommit.trim(),
      upstreamRef,
      runGit,
    )
    if (fromMeta) return fromMeta
  }

  const subtreeSha = findSubtreeSplitCommit(repoRoot, prefix, runGit)
  if (subtreeSha) {
    const fromSubtree = resolveValidUpstreamBase(
      repoRoot,
      subtreeSha,
      upstreamRef,
      runGit,
    )
    if (fromSubtree) return fromSubtree
  }

  const directBase = runGit(['merge-base', 'HEAD', upstreamRef], {
    cwd: repoRoot,
    allowFailure: true,
  })
  return directBase.ok && directBase.stdout ? directBase.stdout : null
}

function buildTreeWithSubtree({ repoRoot, prefix, innerTree, runGit }) {
  const tempDir = mkdtempSync(join(tmpdir(), 'template-sync-idx-'))
  const indexFile = join(tempDir, 'index')
  const indexEnv = { GIT_INDEX_FILE: indexFile }

  try {
    runGit(['read-tree', 'HEAD'], { cwd: repoRoot, env: indexEnv })
    runGit(['rm', '-rf', '--cached', '--ignore-unmatch', '--', prefix], {
      cwd: repoRoot,
      env: indexEnv,
    })
    if (innerTree) {
      runGit(['read-tree', `--prefix=${prefix}/`, innerTree], {
        cwd: repoRoot,
        env: indexEnv,
      })
    }
    return runGit(['write-tree'], { cwd: repoRoot, env: indexEnv }).stdout
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

function applyPrefixedSync({
  repoRoot,
  prefix,
  meta,
  upstreamRef,
  upstreamCommit,
  runGit,
}) {
  const baseUpstreamCommit = findBaseUpstreamCommit({
    repoRoot,
    prefix,
    meta,
    upstreamRef,
    runGit,
  })
  const baseTree = buildTreeWithSubtree({
    repoRoot,
    prefix,
    innerTree: baseUpstreamCommit ? `${baseUpstreamCommit}^{tree}` : null,
    runGit,
  })
  const theirsTree = buildTreeWithSubtree({
    repoRoot,
    prefix,
    innerTree: `${upstreamRef}^{tree}`,
    runGit,
  })

  if (baseTree === theirsTree) {
    return { hadConflict: false }
  }

  const commitEnv = {
    GIT_AUTHOR_NAME: 'template-sync',
    GIT_AUTHOR_EMAIL: 'template-sync@local',
    GIT_COMMITTER_NAME: 'template-sync',
    GIT_COMMITTER_EMAIL: 'template-sync@local',
  }
  const baseCommit = runGit(
    ['commit-tree', baseTree, '-m', `template-sync base (${prefix})`],
    { cwd: repoRoot, env: commitEnv },
  ).stdout
  const theirsCommit = runGit(
    [
      'commit-tree',
      theirsTree,
      '-p',
      baseCommit,
      '-m',
      `chore: sync upstream template into ${prefix} (${upstreamCommit.slice(0, 7)})`,
    ],
    { cwd: repoRoot, env: commitEnv },
  ).stdout

  const cherryPickResult = runGit(
    ['cherry-pick', '--no-commit', '-X', 'theirs', theirsCommit],
    { cwd: repoRoot, allowFailure: true },
  )
  if (!cherryPickResult.ok) {
    const unmerged = runGit(['diff', '--name-only', '--diff-filter=U'], {
      cwd: repoRoot,
      allowFailure: true,
    })
    if (!unmerged.stdout) {
      throw new Error(
        `git cherry-pick failed without leaving merge conflicts: ${cherryPickResult.stderr || cherryPickResult.stdout || 'unknown error'}`,
      )
    }
    return { hadConflict: true }
  }

  return { hadConflict: false }
}

export function syncTemplate(
  rawOptions = {},
  { runGit = defaultRunGit, write = console.log } = {},
) {
  const remote = validateRemoteName(rawOptions.remote ?? 'template')
  const branch = validateBranchName(rawOptions.branch ?? 'main')
  const dryRun = Boolean(rawOptions.dryRun)

  const { repoRoot, appRoot, prefix } = resolvePrefixAndRoots({
    rawRoot: rawOptions.root,
    rawPrefix: rawOptions.prefix,
    runGit,
  })
  const gitCwd = repoRoot
  validateRemoteName(remote, { repoRoot: gitCwd, runGit })
  validateBranchName(branch, { repoRoot: gitCwd, runGit })

  const ignoredPaths = readSyncIgnorePaths(appRoot)
  const metaPath = resolve(appRoot, '.template-meta.json')
  const meta = existsSync(metaPath)
    ? JSON.parse(readFileSync(metaPath, 'utf8'))
    : {
        templateRepo: 'glebovsky/desktop-app-template',
        templateVersion: '1.0.0',
        templateCommit: '',
      }

  const upstreamRef = `${remote}/${branch}`
  const upstreamFullRef = `refs/remotes/${remote}/${branch}`
  const status = runGit(['status', '--porcelain'], { cwd: gitCwd })
  if (status.stdout.length > 0) {
    throw new Error(
      'Working tree has uncommitted changes. Commit or stash them before running template:sync.',
    )
  }

  const remoteCheck = runGit(['remote', 'get-url', '--', remote], {
    cwd: gitCwd,
    allowFailure: true,
  })
  if (!remoteCheck.ok) {
    const repoUrl = `https://github.com/${meta.templateRepo}.git`
    if (dryRun) {
      write(`[dry-run] Would add remote "${remote}" -> ${repoUrl}`)
    } else {
      runGit(['remote', 'add', '--', remote, repoUrl], { cwd: gitCwd })
      write(`[remote] Added "${remote}" -> ${repoUrl}`)
    }
  }

  if (dryRun) {
    write(`[dry-run] Would fetch ${remote} ${branch}`)
    write(
      prefix
        ? `[dry-run] Would create sync branch and sync ${upstreamRef} into ${prefix}/`
        : `[dry-run] Would create sync branch and merge ${upstreamRef}`,
    )
    write(
      `[dry-run] Protected paths (${ignoredPaths.length}): ${ignoredPaths.join(', ')}`,
    )
    return {
      dryRun: true,
      upstreamRef,
      prefix,
      ignoredPaths,
      syncBranch: null,
      upstreamCommit: null,
    }
  }

  runGit(
    [
      'fetch',
      '--end-of-options',
      remote,
      `refs/heads/${branch}:${upstreamFullRef}`,
    ],
    { cwd: gitCwd },
  )
  const upstreamCommit = runGit(
    [
      'rev-parse',
      '--verify',
      '--end-of-options',
      `${upstreamFullRef}^{commit}`,
    ],
    {
      cwd: gitCwd,
    },
  ).stdout
  const shortSha = upstreamCommit.slice(0, 7)
  const syncBranch = `chore/template-sync-${shortSha}`

  const existingBranch = runGit(
    ['show-ref', '--verify', `refs/heads/${syncBranch}`],
    { cwd: gitCwd, allowFailure: true },
  )
  if (existingBranch.ok) {
    runGit(['checkout', syncBranch], { cwd: gitCwd })
  } else {
    runGit(['checkout', '-b', syncBranch], { cwd: gitCwd })
  }

  let prefixedConflict = false
  if (prefix) {
    const prefixedResult = applyPrefixedSync({
      repoRoot,
      prefix,
      meta,
      upstreamRef: upstreamFullRef,
      upstreamCommit,
      runGit,
    })
    prefixedConflict = prefixedResult.hadConflict
  } else {
    const baseCheck = runGit(['merge-base', 'HEAD', upstreamFullRef], {
      cwd: gitCwd,
      allowFailure: true,
    })
    const mergeArgs = ['merge', '--no-commit', '--no-ff', '-X', 'theirs']
    if (!baseCheck.ok) {
      mergeArgs.push('--allow-unrelated-histories')
    }
    mergeArgs.push(upstreamFullRef)

    const mergeResult = runGit(mergeArgs, { cwd: gitCwd, allowFailure: true })

    // A genuine merge conflict still sets MERGE_HEAD; any other failure (e.g. missing git user
    // identity or invalid ref) aborts before touching the working tree and must not be swallowed.
    if (!mergeResult.ok) {
      const mergeHead = runGit(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], {
        cwd: gitCwd,
        allowFailure: true,
      })
      if (!mergeHead.ok) {
        throw new Error(
          `git merge failed without starting a merge: ${mergeResult.stderr || mergeResult.stdout || 'unknown error'}`,
        )
      }
    }
  }

  // Restore all app-owned paths declared in .templatesyncignore from HEAD.
  const restoredPaths = []
  for (const ignorePath of ignoredPaths) {
    const normalizedPath = ignorePath.replace(/\/+$/, '')
    if (!normalizedPath || normalizedPath === '.') continue
    const repoRelativePath = prefix
      ? `${prefix}/${normalizedPath}`
      : normalizedPath
    const existsInHead = runGit(
      ['cat-file', '-e', `HEAD:${repoRelativePath}`],
      {
        cwd: gitCwd,
        allowFailure: true,
      },
    )
    // Remove merged index + worktree entries first so upstream-added files inside
    // ignored directories cannot leak into the downstream repository.
    runGit(['rm', '-rf', '--ignore-unmatch', '--', repoRelativePath], {
      cwd: gitCwd,
      allowFailure: true,
    })
    // Working tree was verified clean before sync, so any untracked files under
    // this ignored path were introduced by the merge and must be cleaned up.
    runGit(['clean', '-fd', '--', repoRelativePath], {
      cwd: gitCwd,
      allowFailure: true,
    })
    if (existsInHead.ok) {
      runGit(['checkout', 'HEAD', '--', repoRelativePath], {
        cwd: gitCwd,
      })
      restoredPaths.push(ignorePath)
    }
  }

  // Update .template-meta.json with the synced upstream commit & version.
  const upstreamMetaRaw = runGit(
    ['show', `${upstreamFullRef}:.template-meta.json`],
    { cwd: gitCwd, allowFailure: true },
  )
  const nextMeta = { ...meta, templateCommit: upstreamCommit }
  if (prefix) {
    nextMeta.templatePrefix = prefix
  }
  if (upstreamMetaRaw.ok && upstreamMetaRaw.stdout) {
    try {
      const upstreamMeta = JSON.parse(upstreamMetaRaw.stdout)
      if (upstreamMeta.templateVersion) {
        nextMeta.templateVersion = upstreamMeta.templateVersion
      }
    } catch {}
  }
  writeFileSync(metaPath, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8')
  const repoMetaPath = prefix
    ? `${prefix}/.template-meta.json`
    : '.template-meta.json'
  runGit(['add', repoMetaPath], { cwd: gitCwd })

  const unmerged = runGit(['diff', '--name-only', '--diff-filter=U'], {
    cwd: gitCwd,
    allowFailure: true,
  })
  const remainingConflicts = unmerged.stdout
    ? unmerged.stdout.split(/\r?\n/).filter(Boolean)
    : []

  if (prefix && prefixedConflict && remainingConflicts.length === 0) {
    const mergeMsgPath = runGit(['rev-parse', '--git-path', 'MERGE_MSG'], {
      cwd: gitCwd,
      allowFailure: true,
    })
    if (mergeMsgPath.ok && mergeMsgPath.stdout) {
      rmSync(resolve(gitCwd, mergeMsgPath.stdout), { force: true })
    }
  }

  write(
    prefix
      ? `[sync] Prepared branch ${syncBranch} from ${upstreamRef} (${shortSha}) into ${prefix}/`
      : `[sync] Prepared branch ${syncBranch} from ${upstreamRef} (${shortSha})`,
  )
  write(`[sync] Preserved ${restoredPaths.length} app-owned path(s)`)
  if (remainingConflicts.length > 0) {
    write(
      `[sync] Unresolved conflicts remain in: ${remainingConflicts.join(', ')}`,
    )
  }

  const templateDefaultsPath = resolve(
    appRoot,
    'src/app/config/template-defaults.ts',
  )
  const appConfigPath = resolve(appRoot, 'src/app.config.ts')
  if (existsSync(templateDefaultsPath) && existsSync(appConfigPath)) {
    const appConfigSource = readFileSync(appConfigPath, 'utf8')
    if (!/\bdefineAppConfig\s*\(/.test(appConfigSource)) {
      const displayAppConfigPath = prefix
        ? `${prefix}/src/app.config.ts`
        : 'src/app.config.ts'
      write(
        `[hint] ${displayAppConfigPath} does not use defineAppConfig(); wrap it in defineAppConfig() (see docs/template-guide.md) so future upstream themes and shell defaults flow in automatically.`,
      )
    }
  }

  write('[next] Review changes, then run: pnpm install && pnpm run check')

  return {
    dryRun: false,
    upstreamRef,
    upstreamCommit,
    syncBranch,
    prefix,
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
        'Usage: pnpm run template:sync -- [--remote template] [--branch main] [--prefix <dir>] [--root <dir>] [--dry-run]',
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
