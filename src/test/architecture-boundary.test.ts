import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, normalize, relative, sep } from 'node:path'
import { createScanner, SyntaxKind } from 'typescript/unstable/ast'
import { describe, expect, test } from 'vitest'

interface SourceFile {
  readonly relativePath: string
  readonly source: string
}

interface SourceToken {
  readonly kind: number
  readonly text: string
  readonly value: string | undefined
}

const srcRoot = join(process.cwd(), 'src')
const browserGlobals = new Set(['window', 'document', 'navigator'])
const forbiddenUiLibraries = [
  '@base-ui/',
  'shadcn',
  'lucide-react',
  'sonner',
  'cmdk',
] as const

const nodeBuiltinModules = new Set([
  'assert',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'domain',
  'events',
  'fs',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'stream',
  'string_decoder',
  'sys',
  'timers',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib',
])

describe('architecture boundary enforcement', () => {
  test('enforces all boundaries across the real src/ tree', async () => {
    const files = await collectSourceFiles(srcRoot)
    expect(findBoundaryViolations(files)).toEqual([])
  })

  test('rejects UI library and src/ui imports inside src/app and src/platform', () => {
    const violations = findBoundaryViolations([
      {
        relativePath: 'app/services/bad-service.ts',
        source: `
          import { Button } from '@ui/primitives/button'
          import { HomeIcon } from 'lucide-react'
          import { toast } from 'sonner'
          import '@base-ui/react/dialog'
          import 'shadcn/tailwind.css'
          import 'cmdk'
          import '../../ui/shell/app-shell'
        `,
      },
      {
        relativePath: 'platform/browser/bad-adapter.ts',
        source: `
          import { AppShell } from 'src/ui/shell/app-shell'
          import { XIcon } from 'lucide-react'
        `,
      },
    ])

    expect(violations).toEqual([
      'app/services/bad-service.ts: forbidden UI import @ui/primitives/button',
      'app/services/bad-service.ts: forbidden UI import lucide-react',
      'app/services/bad-service.ts: forbidden UI import sonner',
      'app/services/bad-service.ts: forbidden UI import @base-ui/react/dialog',
      'app/services/bad-service.ts: forbidden UI import shadcn/tailwind.css',
      'app/services/bad-service.ts: forbidden UI import cmdk',
      'app/services/bad-service.ts: forbidden UI import ../../ui/shell/app-shell',
      'platform/browser/bad-adapter.ts: forbidden UI import src/ui/shell/app-shell',
      'platform/browser/bad-adapter.ts: forbidden UI import lucide-react',
    ])
  })

  test('allows UI library icons in src/app.config.ts, which sits outside src/app', () => {
    const violations = findBoundaryViolations([
      {
        relativePath: 'app.config.ts',
        source: `
          import { UsersIcon } from 'lucide-react'
          import { LogoIcon } from '@/features/brand/logo-icon'
        `,
      },
    ])

    expect(violations).toEqual([])
  })

  test('rejects Tauri, Node builtins, and raw browser globals in src/features and src/routes', () => {
    const violations = findBoundaryViolations([
      {
        relativePath: 'features/demo/pages/unsafe-page.tsx',
        source: `
          import { invoke } from '@tauri-apps/api/core'
          import { readFile } from 'node:fs/promises'
          import path from 'path'
          const host = window.location.href
          const title = document.title
          const ua = navigator.userAgent
          const sneaky = globalThis?.window.location
          const bracket = globalThis?.['document']
          // window.location inside a comment is ignored
          const literal = "navigator.userAgent inside a string is ignored"
        `,
      },
      {
        relativePath: 'routes/unsafe.tsx',
        source: `
          import { createDesktopFileService } from '../platform/desktop/desktop-file-service'
          import { isDesktopRuntime } from '@/platform/desktop/runtime'
          import { invoke } from '@tauri-apps/api/core'
          const x = window.innerWidth
        `,
      },
    ])

    expect(violations).toEqual([
      'features/demo/pages/unsafe-page.tsx: forbidden Tauri import @tauri-apps/api/core',
      'features/demo/pages/unsafe-page.tsx: forbidden Node builtin import node:fs/promises',
      'features/demo/pages/unsafe-page.tsx: forbidden Node builtin import path',
      'features/demo/pages/unsafe-page.tsx: direct window',
      'features/demo/pages/unsafe-page.tsx: direct document',
      'features/demo/pages/unsafe-page.tsx: direct navigator',
      'features/demo/pages/unsafe-page.tsx: direct globalThis.window',
      'features/demo/pages/unsafe-page.tsx: direct globalThis.document',
      'routes/unsafe.tsx: forbidden platform import ../platform/desktop/desktop-file-service',
      'routes/unsafe.tsx: forbidden platform import @/platform/desktop/runtime',
      'routes/unsafe.tsx: forbidden Tauri import @tauri-apps/api/core',
      'routes/unsafe.tsx: direct window',
    ])
  })
})

async function collectSourceFiles(directory: string): Promise<SourceFile[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const sourceFiles: SourceFile[] = []

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      sourceFiles.push(...(await collectSourceFiles(fullPath)))
    } else if (isNonTestTypeScriptFile(entry.name)) {
      const relativePath = relative(srcRoot, fullPath).split(sep).join('/')
      if (relativePath === 'routeTree.gen.ts') continue
      sourceFiles.push({
        relativePath,
        source: await readFile(fullPath, 'utf8'),
      })
    }
  }

  return sourceFiles
}

function isNonTestTypeScriptFile(name: string): boolean {
  return (
    /\.(?:ts|tsx)$/.test(name) && !/\.(?:test|spec)\.(?:ts|tsx)$/.test(name)
  )
}

function findBoundaryViolations(files: readonly SourceFile[]): string[] {
  const violations: string[] = []
  for (const file of files) {
    inspectFile(file, violations)
  }
  return violations
}

function inspectFile(file: SourceFile, violations: string[]): void {
  const isUiAgnosticLayer =
    file.relativePath.startsWith('app/') ||
    file.relativePath.startsWith('platform/')
  const isPlatformAgnosticLayer =
    file.relativePath.startsWith('features/') ||
    file.relativePath.startsWith('routes/')
  const isRouteLayer = file.relativePath.startsWith('routes/')

  if (!isUiAgnosticLayer && !isPlatformAgnosticLayer) return

  const tokens = tokenize(file.source)
  const checkSpecifier = (specifier: string) => {
    if (isUiAgnosticLayer && isForbiddenUiSpecifier(specifier, file.relativePath)) {
      violations.push(
        `${file.relativePath}: forbidden UI import ${specifier}`,
      )
    }
    if (isPlatformAgnosticLayer) {
      if (specifier.startsWith('@tauri-apps/')) {
        violations.push(
          `${file.relativePath}: forbidden Tauri import ${specifier}`,
        )
      }
      if (isNodeBuiltinModule(specifier)) {
        violations.push(
          `${file.relativePath}: forbidden Node builtin import ${specifier}`,
        )
      }
    }
    if (isRouteLayer && isPlatformSpecifier(specifier, file.relativePath)) {
      violations.push(
        `${file.relativePath}: forbidden platform import ${specifier}`,
      )
    }
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.kind === SyntaxKind.ImportKeyword) {
      if (tokens[index + 1]?.kind === SyntaxKind.OpenParenToken) {
        const arg = tokens[index + 2]
        const close = tokens[index + 3]
        if (
          arg?.kind === SyntaxKind.StringLiteral &&
          close?.kind === SyntaxKind.CloseParenToken
        ) {
          checkSpecifier(arg.value ?? '')
        }
      } else {
        const specifier = readStaticImportSpecifier(tokens, index)
        if (specifier !== undefined) checkSpecifier(specifier)
      }
    } else if (token.kind === SyntaxKind.ExportKeyword) {
      const specifier = readStaticImportSpecifier(tokens, index)
      if (specifier !== undefined) checkSpecifier(specifier)
    } else if (token.kind === SyntaxKind.RequireKeyword) {
      const optional = tokens[index + 1]?.kind === SyntaxKind.QuestionDotToken
      const openParen = tokens[index + (optional ? 2 : 1)]
      const arg = tokens[index + (optional ? 3 : 2)]
      const closeParen = tokens[index + (optional ? 4 : 3)]
      if (
        openParen?.kind === SyntaxKind.OpenParenToken &&
        arg?.kind === SyntaxKind.StringLiteral &&
        closeParen?.kind === SyntaxKind.CloseParenToken
      ) {
        checkSpecifier(arg.value ?? '')
      }
    } else if (isPlatformAgnosticLayer) {
      if (
        token.kind === SyntaxKind.Identifier &&
        token.text === 'globalThis'
      ) {
        const property = globalThisProperty(tokens, index)
        if (property) {
          violations.push(
            `${file.relativePath}: direct globalThis.${property}`,
          )
        }
      } else if (
        token.kind === SyntaxKind.Identifier &&
        browserGlobals.has(token.text) &&
        tokens[index - 1]?.kind !== SyntaxKind.DotToken &&
        tokens[index - 1]?.kind !== SyntaxKind.QuestionDotToken
      ) {
        violations.push(`${file.relativePath}: direct ${token.text}`)
      }
    }
  }
}

function readStaticImportSpecifier(
  tokens: readonly SourceToken[],
  index: number,
): string | undefined {
  const first = tokens[index + 1]
  if (first?.kind === SyntaxKind.StringLiteral) {
    return first.value ?? ''
  }
  for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
    if (tokens[cursor].kind === SyntaxKind.SemicolonToken) return undefined
    if (
      tokens[cursor].kind === SyntaxKind.FromKeyword &&
      tokens[cursor + 1]?.kind === SyntaxKind.StringLiteral
    ) {
      return tokens[cursor + 1].value ?? ''
    }
  }
  return undefined
}

function isForbiddenUiSpecifier(
  specifier: string,
  relativePath: string,
): boolean {
  for (const forbidden of forbiddenUiLibraries) {
    if (
      specifier === forbidden ||
      specifier.startsWith(forbidden) ||
      specifier.startsWith(`${forbidden}/`)
    ) {
      return true
    }
  }
  if (
    specifier === '@ui' ||
    specifier.startsWith('@ui/') ||
    specifier.startsWith('@/ui/') ||
    specifier.startsWith('src/ui/')
  ) {
    return true
  }
  if (specifier.startsWith('.')) {
    const resolved = normalize(join(dirname(relativePath), specifier))
      .split(sep)
      .join('/')
    if (resolved === 'ui' || resolved.startsWith('ui/')) {
      return true
    }
  }
  return false
}

function isPlatformSpecifier(
  specifier: string,
  relativePath: string,
): boolean {
  if (
    specifier === '@/platform' ||
    specifier.startsWith('@/platform/') ||
    specifier === 'src/platform' ||
    specifier.startsWith('src/platform/')
  ) {
    return true
  }
  if (specifier.startsWith('.')) {
    const resolved = normalize(join(dirname(relativePath), specifier))
      .split(sep)
      .join('/')
    if (resolved === 'platform' || resolved.startsWith('platform/')) {
      return true
    }
  }
  return false
}

function isNodeBuiltinModule(moduleName: string): boolean {
  if (moduleName.startsWith('node:')) return true
  return nodeBuiltinModules.has(moduleName.split('/')[0])
}

function globalThisProperty(
  tokens: readonly SourceToken[],
  index: number,
): string | undefined {
  const accessToken = tokens[index + 1]
  if (
    (accessToken?.kind === SyntaxKind.DotToken ||
      accessToken?.kind === SyntaxKind.QuestionDotToken) &&
    tokens[index + 2]?.kind === SyntaxKind.Identifier &&
    browserGlobals.has(tokens[index + 2].text)
  ) {
    return tokens[index + 2].text
  }
  const bracketIndex =
    accessToken?.kind === SyntaxKind.QuestionDotToken ? index + 2 : index + 1
  if (
    tokens[bracketIndex]?.kind === SyntaxKind.OpenBracketToken &&
    tokens[bracketIndex + 1]?.kind === SyntaxKind.StringLiteral &&
    tokens[bracketIndex + 2]?.kind === SyntaxKind.CloseBracketToken
  ) {
    const property = tokens[bracketIndex + 1].value
    return property && browserGlobals.has(property) ? property : undefined
  }
  return undefined
}

function tokenize(source: string): SourceToken[] {
  const scanner = createScanner(true, undefined, source)
  const tokens: SourceToken[] = []
  const templateBraceDepths: number[] = []
  let previousKind: number | undefined

  for (;;) {
    let kind = scanner.scan()
    if (kind === SyntaxKind.EndOfFile) return tokens
    // Guard against zero-width tokens (e.g. bare `#` in JSX text).
    if (scanner.getTokenEnd() <= scanner.getTokenStart()) {
      const nextPos = scanner.getTokenStart() + 1
      if (nextPos >= source.length) return tokens
      scanner.resetTokenState(nextPos)
      continue
    }
    if (
      kind === SyntaxKind.SlashToken &&
      canStartRegularExpression(previousKind)
    ) {
      kind = scanner.reScanSlashToken()
    }
    tokens.push({
      kind,
      text: scanner.getTokenText(),
      value:
        kind === SyntaxKind.StringLiteral ? scanner.getTokenValue() : undefined,
    })
    previousKind = kind
    if (kind === SyntaxKind.TemplateHead) {
      templateBraceDepths.push(0)
    } else if (
      kind === SyntaxKind.OpenBraceToken &&
      templateBraceDepths.length
    ) {
      templateBraceDepths[templateBraceDepths.length - 1] += 1
    } else if (
      kind === SyntaxKind.CloseBraceToken &&
      templateBraceDepths.length
    ) {
      const topIndex = templateBraceDepths.length - 1
      if (templateBraceDepths[topIndex] > 0) {
        templateBraceDepths[topIndex] -= 1
      } else {
        templateBraceDepths.pop()
        const templateKind = scanner.reScanTemplateToken(false)
        previousKind = templateKind
        if (templateKind === SyntaxKind.TemplateMiddle) {
          templateBraceDepths.push(0)
        }
      }
    }
  }
}

function canStartRegularExpression(previousKind: number | undefined): boolean {
  return (
    previousKind === undefined ||
    previousKind === SyntaxKind.OpenParenToken ||
    previousKind === SyntaxKind.OpenBracketToken ||
    previousKind === SyntaxKind.OpenBraceToken ||
    previousKind === SyntaxKind.EqualsToken ||
    previousKind === SyntaxKind.CommaToken ||
    previousKind === SyntaxKind.ColonToken ||
    previousKind === SyntaxKind.SemicolonToken ||
    previousKind === SyntaxKind.QuestionToken ||
    previousKind === SyntaxKind.EqualsGreaterThanToken ||
    previousKind === SyntaxKind.ReturnKeyword ||
    previousKind === SyntaxKind.ThrowKeyword ||
    previousKind === SyntaxKind.CaseKeyword
  )
}
