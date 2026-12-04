import { execFileSync } from 'node:child_process'
import {
  existsSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizePrefix } from './sync-template.mjs'

const SLUG_PATTERN = /^[a-z][a-z0-9-]*$/
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/
const SUBTREE_COMMIT_PATTERN = /^[0-9a-f]{7,40}$/i

function readOptionValue(argv, index, flag) {
  const value = argv[index]
  if (value === undefined || value === '--') {
    throw new Error(`Missing value for ${flag}.`)
  }
  return value
}

export function parseInitArgs(argv) {
  const options = {
    name: undefined,
    slug: undefined,
    identifier: undefined,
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
    } else if (arg === '--name') {
      options.name = readOptionValue(argv, ++index, '--name')
    } else if (arg === '--slug') {
      options.slug = readOptionValue(argv, ++index, '--slug')
    } else if (arg === '--identifier') {
      options.identifier = readOptionValue(argv, ++index, '--identifier')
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

export function slugifyName(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function toRustLibName(slug) {
  return `${slug.replace(/-/g, '_')}_lib`
}

export function validateInitOptions(options) {
  const name = options.name?.trim()
  if (!name) {
    throw new Error('Missing required --name "<App Name>" argument.')
  }

  const slug = (options.slug?.trim() || slugifyName(name)).toLowerCase()
  if (!SLUG_PATTERN.test(slug)) {
    throw new Error(
      `Invalid --slug "${slug}". Use lowercase letters, numbers, and hyphens starting with a letter.`,
    )
  }

  const identifier =
    options.identifier?.trim() || `com.example.${slug.replace(/-/g, '')}`
  if (!IDENTIFIER_PATTERN.test(identifier) || identifier.endsWith('.app')) {
    throw new Error(
      `Invalid --identifier "${identifier}". Use reverse-DNS format (e.g. com.acme.myapp) and do not end with ".app".`,
    )
  }

  const prefix =
    options.prefix !== undefined && options.prefix !== ''
      ? normalizePrefix(options.prefix)
      : undefined

  return {
    name,
    slug,
    identifier,
    rustLibName: toRustLibName(slug),
    dryRun: Boolean(options.dryRun),
    root: resolve(options.root ?? process.cwd()),
    prefix,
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

function resolveGitCommit(root) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

function resolveGitRepoContext(root) {
  try {
    const topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (!topLevel) return { repoRoot: '', detectedPrefix: '' }

    const repoRoot = safeRealpath(topLevel)
    const realRoot = safeRealpath(root)
    const rel = relative(repoRoot, realRoot).replace(/\\/g, '/')
    if (
      rel &&
      rel !== '.' &&
      rel !== '..' &&
      !rel.startsWith('../') &&
      !isAbsolute(rel)
    ) {
      return { repoRoot, detectedPrefix: normalizePrefix(rel) }
    }
    return { repoRoot, detectedPrefix: '' }
  } catch {
    return { repoRoot: '', detectedPrefix: '' }
  }
}

function resolveSubtreeSplitCommit(repoRoot, prefix) {
  if (!repoRoot || !prefix) return ''
  try {
    const log = execFileSync(
      'git',
      [
        'log',
        '-F',
        `--grep=git-subtree-dir: ${prefix}`,
        '--format=%B%x00',
        '-n',
        '20',
      ],
      {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    )
    const normalizedTarget = prefix.replace(/\/+$/, '')
    for (const rawMessage of log.split('\0')) {
      const lines = rawMessage.split(/\r?\n/).map((line) => line.trim())
      let matchesDir = false
      let splitSha = ''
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
      if (matchesDir && SUBTREE_COMMIT_PATTERN.test(splitSha)) {
        return splitSha
      }
    }
  } catch {
    return ''
  }
  return ''
}

export function initApp(rawOptions, { write = console.log } = {}) {
  const options = validateInitOptions(rawOptions)
  const initialGitContext = resolveGitRepoContext(options.root)
  const realInputRoot = safeRealpath(options.root)
  let targetRoot = options.root

  if (options.prefix) {
    if (!initialGitContext.repoRoot) {
      throw new Error(
        `Invalid --prefix "${options.prefix}": must be run inside a git repository.`,
      )
    }

    const prefixSegments = options.prefix.split('/')
    const lexicalNormalizedRoot = options.root.replace(/\\/g, '/')
    if (lexicalNormalizedRoot.endsWith(`/${options.prefix}`)) {
      const lexicalRepoCandidate = resolve(
        options.root,
        ...prefixSegments.map(() => '..'),
      )
      const lexicalGitContext = resolveGitRepoContext(lexicalRepoCandidate)
      if (
        lexicalGitContext.repoRoot &&
        lexicalGitContext.repoRoot !== initialGitContext.repoRoot
      ) {
        throw new Error(
          `Invalid --prefix "${options.prefix}": resolved directory escapes repository root.`,
        )
      }
    }

    const candidateTarget = resolve(initialGitContext.repoRoot, options.prefix)
    if (!isStrictSubpath(initialGitContext.repoRoot, candidateTarget)) {
      throw new Error(
        `Invalid --prefix "${options.prefix}": path escapes repository root.`,
      )
    }
    if (
      !existsSync(candidateTarget) ||
      !statSync(candidateTarget).isDirectory()
    ) {
      throw new Error(
        `Invalid --prefix "${options.prefix}": directory does not exist inside repository root (${initialGitContext.repoRoot}).`,
      )
    }
    const realCandidateTarget = realpathSync(candidateTarget)
    if (!isStrictSubpath(initialGitContext.repoRoot, realCandidateTarget)) {
      throw new Error(
        `Invalid --prefix "${options.prefix}": resolved directory escapes repository root.`,
      )
    }
    if (realInputRoot === initialGitContext.repoRoot) {
      targetRoot = realCandidateTarget
    } else if (realInputRoot !== realCandidateTarget) {
      throw new Error(
        `Mismatched --root "${options.root}" and --prefix "${options.prefix}": resolved directories do not match.`,
      )
    } else {
      targetRoot = realCandidateTarget
    }
  }

  const gitContext =
    targetRoot === options.root
      ? initialGitContext
      : resolveGitRepoContext(targetRoot)
  const effectivePrefix = options.prefix || gitContext.detectedPrefix || ''
  const resolvedOptions = {
    ...options,
    root: targetRoot,
    ...(effectivePrefix ? { prefix: effectivePrefix } : {}),
  }
  const plannedWrites = []

  const planFile = (relativePath, transform) => {
    const absolutePath = resolve(resolvedOptions.root, relativePath)
    if (!existsSync(absolutePath)) return
    const previous = readFileSync(absolutePath, 'utf8')
    const next = transform(previous)
    if (next !== previous) {
      plannedWrites.push({ relativePath, absolutePath, content: next })
    }
  }

  planFile('package.json', (raw) => {
    const manifest = JSON.parse(raw)
    manifest.name = options.slug
    return `${JSON.stringify(manifest, null, 2)}\n`
  })

  planFile('index.html', (raw) =>
    raw.replace(/<title>[^<]*<\/title>/, `<title>${options.name}</title>`),
  )

  planFile('public/site.webmanifest', (raw) => {
    const manifest = JSON.parse(raw)
    manifest.name = options.name
    manifest.short_name = options.name
    return `${JSON.stringify(manifest, null, 2)}\n`
  })

  planFile('src/app.config.ts', (raw) => {
    let next = raw.replace(
      /name:\s*['"][^'"]*['"]/,
      `name: '${options.name.replace(/'/g, "\\'")}'`,
    )
    next = next.replace(
      /storagePrefix:\s*['"][^'"]*['"]/,
      `storagePrefix: '${options.slug}'`,
    )
    return next
  })

  planFile('src-tauri/tauri.conf.json', (raw) => {
    const config = JSON.parse(raw)
    config.productName = options.name
    config.identifier = options.identifier
    if (Array.isArray(config.app?.windows) && config.app.windows[0]) {
      config.app.windows[0].title = options.name
    }
    return `${JSON.stringify(config, null, 2)}\n`
  })

  planFile('src-tauri/Cargo.toml', (raw) => {
    const libMatch = raw.match(/\[lib\]\s*\nname\s*=\s*"([^"]+)"/)
    const previousLibName = libMatch?.[1]
    let next = raw.replace(
      /(\[package\]\s*\nname\s*=\s*)"[^"]+"/,
      `$1"${options.slug}"`,
    )
    next = next.replace(
      /(\[lib\]\s*\nname\s*=\s*)"[^"]+"/,
      `$1"${options.rustLibName}"`,
    )
    next = next.replace(
      /(description\s*=\s*)"[^"]+"/,
      `$1"${options.name} desktop application"`,
    )
    if (previousLibName) {
      // Handled below in main.rs as well.
    }
    return next
  })

  planFile('src-tauri/src/main.rs', (raw) =>
    raw.replace(
      /[a-zA-Z0-9_]+_lib::run\(\);/,
      `${options.rustLibName}::run();`,
    ),
  )

  planFile('.template-meta.json', (raw) => {
    const meta = JSON.parse(raw)
    meta.templateCommit =
      resolveSubtreeSplitCommit(gitContext.repoRoot, effectivePrefix) ||
      resolveGitCommit(resolvedOptions.root) ||
      meta.templateCommit ||
      ''
    if (effectivePrefix) {
      meta.templatePrefix = effectivePrefix
    }
    return `${JSON.stringify(meta, null, 2)}\n`
  })

  for (const entry of plannedWrites) {
    if (resolvedOptions.dryRun) {
      write(`[dry-run] Would update ${entry.relativePath}`)
    } else {
      writeFileSync(entry.absolutePath, entry.content, 'utf8')
      write(`[updated] ${entry.relativePath}`)
    }
  }

  return {
    options: resolvedOptions,
    updatedFiles: plannedWrites.map((entry) => entry.relativePath),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const parsed = parseInitArgs(process.argv.slice(2))
    if (parsed.help) {
      console.log(
        'Usage: pnpm run template:init -- --name "My App" [--slug my-app] [--identifier com.acme.myapp] [--root <dir>] [--prefix <dir>] [--dry-run]',
      )
    } else {
      initApp(parsed)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
