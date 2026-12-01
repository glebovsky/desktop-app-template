import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SLUG_PATTERN = /^[a-z][a-z0-9-]*$/
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/

export function parseInitArgs(argv) {
  const options = {
    name: undefined,
    slug: undefined,
    identifier: undefined,
    dryRun: false,
    root: process.cwd(),
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '--name') {
      options.name = argv[++index]
    } else if (arg === '--slug') {
      options.slug = argv[++index]
    } else if (arg === '--identifier') {
      options.identifier = argv[++index]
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

  return {
    name,
    slug,
    identifier,
    rustLibName: toRustLibName(slug),
    dryRun: Boolean(options.dryRun),
    root: resolve(options.root ?? process.cwd()),
  }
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

export function initApp(rawOptions, { write = console.log } = {}) {
  const options = validateInitOptions(rawOptions)
  const plannedWrites = []

  const planFile = (relativePath, transform) => {
    const absolutePath = resolve(options.root, relativePath)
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
    raw.replace(/[a-zA-Z0-9_]+_lib::run\(\);/, `${options.rustLibName}::run();`),
  )

  planFile('.template-meta.json', (raw) => {
    const meta = JSON.parse(raw)
    meta.templateCommit = resolveGitCommit(options.root) || meta.templateCommit || ''
    return `${JSON.stringify(meta, null, 2)}\n`
  })

  for (const entry of plannedWrites) {
    if (options.dryRun) {
      write(`[dry-run] Would update ${entry.relativePath}`)
    } else {
      writeFileSync(entry.absolutePath, entry.content, 'utf8')
      write(`[updated] ${entry.relativePath}`)
    }
  }

  return {
    options,
    updatedFiles: plannedWrites.map((entry) => entry.relativePath),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const parsed = parseInitArgs(process.argv.slice(2))
    if (parsed.help) {
      console.log(
        'Usage: pnpm run template:init -- --name "My App" [--slug my-app] [--identifier com.acme.myapp] [--dry-run]',
      )
    } else {
      initApp(parsed)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
