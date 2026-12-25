import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

const stylesCss = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
const proseCss = readFileSync(
  resolve(process.cwd(), 'src/theme/prose.css'),
  'utf8',
)
const templateSyncIgnore = readFileSync(
  resolve(process.cwd(), '.templatesyncignore'),
  'utf8',
)

const proseCssWithoutComments = proseCss.replace(/\/\*[\s\S]*?\*\//g, '')

describe('global .prose typography stylesheet', () => {
  test('is imported in src/styles.css after adapters/shadcn.css and before custom.css, and stays upstream-synced', () => {
    const adapterImport = stylesCss.indexOf(
      '@import "./theme/adapters/shadcn.css";',
    )
    const proseImport = stylesCss.indexOf('@import "./theme/prose.css";')
    const customImport = stylesCss.indexOf('@import "./theme/custom.css";')

    expect(adapterImport).toBeGreaterThan(-1)
    expect(proseImport).toBeGreaterThan(adapterImport)
    expect(customImport).toBeGreaterThan(proseImport)

    const ignoredPaths = templateSyncIgnore
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'))
    expect(ignoredPaths).not.toContain('src/theme/prose.css')
  })

  test('places all rules inside @layer components and defines comfortable measure and full-width opt-out', () => {
    expect(proseCssWithoutComments).toMatch(/^\s*@layer components\s*\{/)
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s*\{[\s\S]*?max-width:\s*65ch;/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s*\{[\s\S]*?line-height:\s*1\.\d+;/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose-full\s*\{[\s\S]*?max-width:\s*none;/,
    )
  })

  test('covers all core semantic HTML elements, nested list markers, and distinguishes inline code from pre code', () => {
    const requiredElementPatterns = [
      /\bh1\b/,
      /\bh2\b/,
      /\bh3\b/,
      /\bh4\b/,
      /\bh5\b/,
      /\bh6\b/,
      /:where\(p\)/,
      /:where\(a\)/,
      /\bstrong\b/,
      /\bem\b/,
      /\bdel\b/,
      /\bmark\b/,
      /\babbr\[title\]/,
      /\bsmall\b/,
      /:where\(code\):not\(:where\(pre code,/,
      /:where\(pre\)/,
      /:where\(pre code\)/,
      /:where\(kbd\)/,
      /:where\(ul\)/,
      /:where\(ol\)/,
      /:where\(li\)/,
      /:where\(dl\)/,
      /:where\(dt\)/,
      /:where\(dd\)/,
      /:where\(blockquote\)/,
      /:where\(figure\)/,
      /:where\(figcaption\)/,
      /:where\(hr\)/,
      /:where\(table\)/,
      /:where\(caption\)/,
      /:where\(thead\)/,
      /:where\(tbody tr\)/,
      /:where\(th\)/,
      /:where\(td\)/,
      /:where\(img\)/,
    ]

    for (const pattern of requiredElementPatterns) {
      expect(proseCssWithoutComments).toMatch(pattern)
    }

    expect(proseCssWithoutComments).toContain('list-style-type: disc;')
    expect(proseCssWithoutComments).toContain('list-style-type: circle;')
    expect(proseCssWithoutComments).toContain('list-style-type: square;')
  })

  test('uses semantic tokens exclusively with zero hardcoded color literals', () => {
    expect(proseCssWithoutComments).toContain('var(--fg)')
    expect(proseCssWithoutComments).toContain('var(--muted-fg)')
    expect(proseCssWithoutComments).toContain('var(--muted)')
    expect(proseCssWithoutComments).toContain('var(--border)')
    expect(proseCssWithoutComments).toContain('var(--accent)')
    expect(proseCssWithoutComments).toContain('var(--ring)')
    expect(proseCssWithoutComments).toContain('var(--font-sans)')
    expect(proseCssWithoutComments).toContain('var(--font-heading)')
    expect(proseCssWithoutComments).toContain('var(--font-mono)')

    // Reject hardcoded hex, rgb/rgba, hsl/hsla, and oklch() color literals
    expect(proseCssWithoutComments).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(proseCssWithoutComments).not.toMatch(/\brgba?\s*\(/i)
    expect(proseCssWithoutComments).not.toMatch(/\bhsla?\s*\(/i)
    expect(proseCssWithoutComments).not.toMatch(/\boklch\s*\(/i)
  })

  test('provides .not-prose isolation and accessible link, heading, table, motion, and forced-colors styles', () => {
    expect(proseCssWithoutComments).toContain(
      ':not(:where(.not-prose, .not-prose *))',
    )
    expect(proseCssWithoutComments).toContain(
      'text-decoration-line: underline;',
    )
    expect(proseCssWithoutComments).toContain('text-underline-offset:')
    expect(proseCssWithoutComments).toMatch(
      /:where\(a\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\):focus-visible\s*\{[\s\S]*?outline:\s*2px solid var\(--ring\);/,
    )
    expect(proseCssWithoutComments).toContain('text-wrap: balance;')
    expect(proseCssWithoutComments).toContain('scroll-margin-top:')
    expect(proseCssWithoutComments).toContain(
      'font-variant-numeric: tabular-nums;',
    )
    expect(proseCssWithoutComments).toContain(
      '@media (prefers-reduced-motion: reduce)',
    )
    expect(proseCssWithoutComments).toContain('@media (forced-colors: active)')
  })
})
