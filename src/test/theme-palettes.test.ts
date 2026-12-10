import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { builtInPalettes } from '@app/config/template-defaults'
import { afterEach, describe, expect, test } from 'vitest'

import { createNativeBrowserThemeEnvironment } from '@/platform/browser/native-browser-theme-api'

const baseTokensCss = readFileSync(
  resolve(process.cwd(), 'src/theme/base-tokens.css'),
  'utf8',
)
const shadcnAdapterCss = readFileSync(
  resolve(process.cwd(), 'src/theme/adapters/shadcn.css'),
  'utf8',
)

const requiredPaletteTokens = [
  '--surface',
  '--surface-elevated',
  '--surface-popover',
  '--fg',
  '--fg-muted',
  '--accent',
  '--accent-fg',
  '--secondary',
  '--secondary-fg',
  '--muted',
  '--muted-fg',
  '--hover',
  '--hover-fg',
  '--danger',
  '--danger-fg',
  '--success',
  '--success-fg',
  '--warning',
  '--warning-fg',
  '--info',
  '--info-fg',
  '--border',
  '--input',
  '--ring',
  '--sidebar-bg',
  '--sidebar-fg',
  '--sidebar-accent',
  '--sidebar-accent-fg',
  '--sidebar-hover',
  '--sidebar-hover-fg',
  '--sidebar-border',
  '--sidebar-ring',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
] as const

interface CssRuleBlock {
  readonly selectors: readonly string[]
  readonly body: string
}

function parseTopLevelCssRules(css: string): CssRuleBlock[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: CssRuleBlock[] = []
  let index = 0

  while (index < withoutComments.length) {
    const openBrace = withoutComments.indexOf('{', index)
    if (openBrace === -1) break

    const header = withoutComments.slice(index, openBrace).trim()
    let depth = 1
    let cursor = openBrace + 1
    while (cursor < withoutComments.length && depth > 0) {
      if (withoutComments[cursor] === '{') depth += 1
      else if (withoutComments[cursor] === '}') depth -= 1
      cursor += 1
    }

    const body = withoutComments.slice(openBrace + 1, cursor - 1)
    if (header && !header.startsWith('@')) {
      rules.push({
        selectors: header.split(',').map((selector) => selector.trim()),
        body,
      })
    }

    index = cursor
  }

  return rules
}

function readTokenValue(body: string, token: string): string | null {
  const match = body.match(new RegExp(`${token}\\s*:\\s*([^;]+);`))
  return match ? match[1].trim() : null
}

describe('built-in theme palettes coverage', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  test('every builtInPalettes entry has complete light and dark OKLCH token blocks in base-tokens.css', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)

    for (const palette of builtInPalettes) {
      const lightSelector = `[data-palette="${palette.id}"]`
      const darkRootSelector = `.dark[data-palette="${palette.id}"]`
      const darkDescendantSelector = `.dark [data-palette="${palette.id}"]`

      const lightRule = rules.find((rule) =>
        rule.selectors.includes(lightSelector),
      )
      const darkRule = rules.find(
        (rule) =>
          rule.selectors.includes(darkRootSelector) &&
          rule.selectors.includes(darkDescendantSelector),
      )

      expect(
        lightRule,
        `Missing light selector ${lightSelector} in base-tokens.css`,
      ).toBeDefined()
      expect(
        darkRule,
        `Missing dark selectors ${darkRootSelector}, ${darkDescendantSelector} in base-tokens.css`,
      ).toBeDefined()

      for (const token of requiredPaletteTokens) {
        expect(
          lightRule?.body,
          `Missing ${token} in light block for ${palette.id}`,
        ).toMatch(new RegExp(`${token}\\s*:`))
        expect(
          darkRule?.body,
          `Missing ${token} in dark block for ${palette.id}`,
        ).toMatch(new RegExp(`${token}\\s*:`))
      }
    }
  })

  test('Catppuccin built-in palettes define distinct --accent values in both light and dark modes', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const catppuccinIds = [
      'catppuccin-mocha',
      'catppuccin-macchiato',
      'catppuccin-frappe',
    ] as const

    const lightAccents = catppuccinIds.map((id) => {
      const rule = rules.find((entry) =>
        entry.selectors.includes(`[data-palette="${id}"]`),
      )
      return rule ? readTokenValue(rule.body, '--accent') : null
    })

    const darkAccents = catppuccinIds.map((id) => {
      const rule = rules.find((entry) =>
        entry.selectors.includes(`.dark[data-palette="${id}"]`),
      )
      return rule ? readTokenValue(rule.body, '--accent') : null
    })

    for (const accent of [...lightAccents, ...darkAccents]) {
      expect(accent).toMatch(/^oklch\(/)
    }

    expect(new Set(lightAccents).size).toBe(catppuccinIds.length)
    expect(new Set(darkAccents).size).toBe(catppuccinIds.length)
  })

  test('shadcn adapter exposes semantic status color tokens in @theme inline', () => {
    const themeBlockMatch = shadcnAdapterCss.match(
      /@theme\s+inline\s*\{([\s\S]*?)\}/,
    )
    expect(themeBlockMatch).not.toBeNull()
    const themeBody = themeBlockMatch?.[1] ?? ''

    const expectedMappings = [
      ['--color-success', 'var(--success)'],
      ['--color-success-foreground', 'var(--success-fg)'],
      ['--color-warning', 'var(--warning)'],
      ['--color-warning-foreground', 'var(--warning-fg)'],
      ['--color-info', 'var(--info)'],
      ['--color-info-foreground', 'var(--info-fg)'],
      ['--color-danger', 'var(--danger)'],
      ['--color-danger-foreground', 'var(--danger-fg)'],
      ['--color-destructive', 'var(--destructive)'],
      ['--color-destructive-foreground', 'var(--destructive-foreground)'],
    ] as const

    for (const [cssVar, expectedValue] of expectedMappings) {
      expect(
        readTokenValue(themeBody, cssVar),
        `Expected ${cssVar} in @theme inline to map to ${expectedValue}`,
      ).toBe(expectedValue)
    }
  })

  test('createNativeBrowserThemeEnvironment defaults validPalettes from builtInPalettes', () => {
    const env = createNativeBrowserThemeEnvironment({
      storagePrefix: 'palette-test',
    })

    for (const palette of builtInPalettes) {
      expect(
        env.writePreferences({ palette: palette.id, preference: 'dark' }),
      ).toBe(true)
      expect(env.readPreferences()).toEqual({
        palette: palette.id,
        preference: 'dark',
      })
    }

    // Unknown stored palettes still fall back to defaultPalette
    window.localStorage.setItem(
      'palette-test.theme.v1',
      JSON.stringify({
        version: 1,
        appearance: { palette: 'not-a-palette', mode: 'light' },
      }),
    )
    expect(env.readPreferences()).toEqual({
      palette: 'default',
      preference: 'light',
    })
  })
})
