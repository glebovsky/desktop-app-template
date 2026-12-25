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

  test('orders leading/trailing margin trim rules after all block-element rules with uniform (0, 1, 0) specificity', () => {
    const blockElementSelectors = [
      '.prose :where(h2):not(',
      '.prose :where(h3):not(',
      '.prose :where(p):not(',
      '.prose :where(pre):not(',
      '.prose :where(ul, ol):not(',
      '.prose :where(li):not(',
      '.prose :where(dl):not(',
      '.prose :where(blockquote):not(',
      '.prose :where(figure):not(',
      '.prose :where(img):not(',
      '.prose :where(hr):not(',
      '.prose :where(table):not(',
      '.prose :where(tfoot):not(',
    ]

    const lastBlockRuleIndex = Math.max(
      ...blockElementSelectors.map((selector) => {
        const index = proseCssWithoutComments.indexOf(selector)
        expect(index, `Missing selector: ${selector}`).toBeGreaterThan(-1)
        return index
      }),
    )

    const trimStartIndex = proseCssWithoutComments.indexOf(
      '.prose > :where(:first-child):not(',
    )
    const trimEndIndex = proseCssWithoutComments.indexOf(
      '.prose > :where(:last-child):not(',
    )
    const nestedFirstChildIndex = proseCssWithoutComments.indexOf(
      'li > :first-child:not(ul, ol)',
    )
    const nestedLastChildIndex =
      proseCssWithoutComments.indexOf('li > :last-child')
    const blockquoteFirstChildIndex = proseCssWithoutComments.indexOf(
      'blockquote > :first-child',
    )
    const blockquoteLastChildIndex = proseCssWithoutComments.indexOf(
      'blockquote > :last-child',
    )

    expect(trimStartIndex).toBeGreaterThan(lastBlockRuleIndex)
    expect(trimEndIndex).toBeGreaterThan(lastBlockRuleIndex)
    expect(nestedFirstChildIndex).toBeGreaterThan(lastBlockRuleIndex)
    expect(nestedLastChildIndex).toBeGreaterThan(lastBlockRuleIndex)
    expect(blockquoteFirstChildIndex).toBeGreaterThan(lastBlockRuleIndex)
    expect(blockquoteLastChildIndex).toBeGreaterThan(lastBlockRuleIndex)

    // Keep :first-child / :last-child inside :where() on wrapped-child trim selectors so specificity stays (0, 1, 0)
    expect(proseCssWithoutComments).not.toMatch(
      /:where\([^()]*\):(first|last)-child/,
    )
    expect(proseCssWithoutComments).toMatch(
      /:where\(\s*section:first-child,\s*article:first-child,\s*header:first-child,\s*div:first-child\s*\)/,
    )
    expect(proseCssWithoutComments).toMatch(
      /:where\(\s*section:last-child,\s*article:last-child,\s*footer:last-child,\s*div:last-child\s*\)/,
    )
  })

  test('preserves heading/strong link font-weight, aligns tbody th to top, supports direct ul.prose/ol.prose, and defines .eyebrow', () => {
    // Links inside headings or strong/b inherit parent weight after base link rule
    const baseLinkIndex = proseCssWithoutComments.indexOf(
      '.prose :where(a):not(',
    )
    const inheritedLinkMatch = proseCssWithoutComments.match(
      /\.prose\s+:where\(h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6,\s*strong,\s*b\)\s+:where\(a\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\)\s*\{\s*font-weight:\s*inherit;\s*\}/,
    )
    expect(inheritedLinkMatch).not.toBeNull()
    expect(inheritedLinkMatch?.index ?? -1).toBeGreaterThan(baseLinkIndex)

    // Table row headers align top with td while thead th aligns bottom
    expect(proseCssWithoutComments).toMatch(
      /\.prose :where\(th\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\)\s*\{[^}]*vertical-align:\s*top;/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose :where\(thead th\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\)\s*\{\s*vertical-align:\s*bottom;\s*\}/,
    )

    // Direct ul.prose / ol.prose and scoped nested list markers (never match ancestor lists outside .prose)
    expect(proseCssWithoutComments).toMatch(
      /:where\(ul,\s*ol\)\.prose\s*\{[^}]*padding-inline-start:\s*1\.5em;/,
    )
    expect(proseCssWithoutComments).toContain(':where(ul).prose,')
    expect(proseCssWithoutComments).toContain(':where(ol).prose,')
    expect(proseCssWithoutComments).toMatch(
      /:where\(ul\)\.prose\s+:where\(ul\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s+:where\(ul\)\s+:where\(ul\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /:where\(ul\)\.prose\s+:where\(ul\)\s+:where\(ul\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s+:where\(ul\)\s+:where\(ul\)\s+:where\(ul\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /:where\(ol\)\.prose\s+:where\(ol\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s+:where\(ol\)\s+:where\(ol\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /:where\(ol\)\.prose\s+:where\(ol\)\s+:where\(ol\):not\(/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s+:where\(ol\)\s+:where\(ol\)\s+:where\(ol\):not\(/,
    )
    expect(proseCssWithoutComments).not.toMatch(/:where\(ul\s+ul/)
    expect(proseCssWithoutComments).not.toMatch(/:where\(ol\s+ol/)

    // Global .eyebrow label and adjacent prose heading margin trim
    expect(proseCssWithoutComments).toMatch(
      /\.eyebrow\s*\{[^}]*color:\s*var\(--muted-fg\);[^}]*text-transform:\s*uppercase;/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose :where\(\.eyebrow\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\)\s*\{\s*margin-block-end:\s*0\.25rem;\s*\}/,
    )
    expect(proseCssWithoutComments).toMatch(
      /\.prose\s+:where\(\.eyebrow\)\s*\+\s*:where\(h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\):not\(:where\(\.not-prose,\s*\.not-prose \*\)\)\s*\{\s*margin-block-start:\s*0;\s*\}/,
    )
  })
})
