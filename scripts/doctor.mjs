import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageJsonPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../package.json',
)
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
const requiredPnpmVersion = packageJson.packageManager.replace(/^pnpm@/, '')

function runCommand(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10_000,
    killSignal: 'SIGKILL',
  }).trim()
}

function createChecks(platform) {
  const checks = [
    {
      label: `pnpm ${requiredPnpmVersion}`,
      command: 'pnpm',
      args: ['--version'],
      validate: (version) => version === requiredPnpmVersion,
      fix: `Use pnpm ${requiredPnpmVersion}, the version pinned in package.json.`,
    },
    {
      label: 'Local web tooling',
      command: 'pnpm',
      args: ['exec', 'vite', '--version'],
      fix: 'Run pnpm install from the repository root.',
    },
    {
      label: 'TypeScript compiler',
      command: 'pnpm',
      args: ['exec', 'tsc', '--version'],
      fix: 'Run pnpm install from the repository root.',
    },
    {
      label: 'Local Tauri CLI',
      command: 'pnpm',
      args: ['exec', 'tauri', '--version'],
      fix: 'Run pnpm install from the repository root.',
    },
    {
      label: 'Tauri platform prerequisites',
      command: 'pnpm',
      args: ['exec', 'tauri', 'info'],
      validate: (output) => !output.includes('[✘]'),
      display: () => 'Tauri reported no missing platform prerequisites.',
      fix: 'Run pnpm exec tauri info for details, then install the missing prerequisites.',
    },
    {
      label: 'Rust compiler',
      command: 'rustc',
      args: ['--version'],
      fix: 'Install Rust with rustup: https://rust-lang.org/tools/install/',
    },
    {
      label: 'Cargo',
      command: 'cargo',
      args: ['--version'],
      fix: 'Install Rust with rustup: https://rust-lang.org/tools/install/',
    },
  ]

  if (platform === 'darwin') {
    checks.push({
      label: 'Xcode',
      command: 'xcodebuild',
      args: ['-version'],
      fix: 'Install Xcode and select it with xcode-select.',
    })
  }

  return checks
}

export function runDoctor({
  platform = process.platform,
  execute = runCommand,
  write = console.log,
} = {}) {
  let hasFailures = false

  write(`Checking the ${packageJson.name} development environment...`)

  for (const check of createChecks(platform)) {
    try {
      const output = execute(check.command, check.args)

      if (check.validate && !check.validate(output)) {
        throw new Error(`Found version ${output}.`)
      }

      write(`[ok] ${check.label}: ${check.display?.(output) ?? output}`)
    } catch {
      hasFailures = true
      write(`[missing] ${check.label}. ${check.fix}`)
    }
  }

  if (hasFailures) {
    write(
      'Environment checks failed. Fix the items above, then run pnpm run doctor again.',
    )
    return false
  }

  write(
    'Environment checks passed. The web and desktop apps are ready to run or build.',
  )
  return true
}

if (
  import.meta.url.startsWith('file:') &&
  process.argv[1] === fileURLToPath(import.meta.url)
) {
  process.exitCode = runDoctor() ? 0 : 1
}
