import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  builtInGlassBackdrops,
  builtInPalettes,
} from '@app/config/template-defaults'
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

function parseOklch(value: string): [number, number, number] {
  const match = value.match(
    /^oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*\)$/,
  )
  if (!match) {
    throw new Error(`Expected opaque oklch() token, got: ${value}`)
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function oklchToSrgb(value: string): [number, number, number] {
  const [L, C, H] = parseOklch(value)
  const rad = (H * Math.PI) / 180
  const a = C * Math.cos(rad)
  const b = C * Math.sin(rad)

  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3

  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]

  return lin.map((channel) => {
    const clamped = Math.max(0, Math.min(1, channel))
    return clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * clamped ** (1 / 2.4) - 0.055
  }) as [number, number, number]
}

function compositeOver(
  fg: [number, number, number],
  alpha: number,
  bg: [number, number, number],
): [number, number, number] {
  return [
    fg[0] * alpha + bg[0] * (1 - alpha),
    fg[1] * alpha + bg[1] * (1 - alpha),
    fg[2] * alpha + bg[2] * (1 - alpha),
  ]
}

function contrastRatio(
  first: [number, number, number],
  second: [number, number, number],
): number {
  const toLin = (c: number) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  const lum = (rgb: [number, number, number]) =>
    0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2])
  const l1 = lum(first)
  const l2 = lum(second)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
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

  test('glass built-in palette defines light and dark glass surface tokens and adapter fallbacks', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const lightRule = rules.find((entry) =>
      entry.selectors.includes('[data-palette="glass"]'),
    )
    const darkRule = rules.find(
      (entry) =>
        entry.selectors.includes('.dark[data-palette="glass"]') &&
        entry.selectors.includes('.dark [data-palette="glass"]'),
    )

    expect(lightRule).toBeDefined()
    expect(darkRule).toBeDefined()

    const requiredGlassTokens = [
      '--glass-bg',
      '--glass-bg-strong',
      '--glass-bg-sidebar',
      '--glass-inset-bg',
      '--glass-inner-bg',
      '--glass-footer-bg',
      '--glass-track-bg',
      '--glass-sheen',
      '--glass-border',
      '--glass-border-subtle',
      '--glass-highlight',
      '--glass-shadow',
      '--glass-shadow-popover',
      '--glass-ambient-bg',
    ] as const

    for (const token of requiredGlassTokens) {
      expect(lightRule?.body, `Missing ${token} in light glass block`).toMatch(
        new RegExp(`${token}\\s*:`),
      )
      expect(darkRule?.body, `Missing ${token} in dark glass block`).toMatch(
        new RegExp(`${token}\\s*:`),
      )
    }

    expect(shadcnAdapterCss).toContain('html[data-palette="glass"]')
    expect(shadcnAdapterCss).toContain('prefers-reduced-transparency: reduce')
    expect(shadcnAdapterCss).toContain('forced-colors: active')

    // Fallback media queries match base specificity for sidebars and macOS titlebar
    const reducedTransparencyBlock = shadcnAdapterCss.slice(
      shadcnAdapterCss.indexOf(
        '@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)',
      ),
      shadcnAdapterCss.indexOf('@media (forced-colors: active)'),
    )
    expect(reducedTransparencyBlock).toContain(
      '[data-slot="sidebar"][data-variant]',
    )
    expect(reducedTransparencyBlock).toContain('[data-slot="sidebar-inner"]')
    expect(reducedTransparencyBlock).toContain(
      '[data-slot="sidebar-wrapper"]:has([data-variant="sidebar"])',
    )
    expect(reducedTransparencyBlock).toContain('[data-macos-titlebar]')
    expect(reducedTransparencyBlock).toContain(
      '--glass-bg: var(--surface-elevated)',
    )

    const forcedColorsBlock = shadcnAdapterCss.slice(
      shadcnAdapterCss.indexOf('@media (forced-colors: active)'),
    )
    expect(forcedColorsBlock).toContain(
      '[data-slot="sidebar"][data-variant="floating"]',
    )
    expect(forcedColorsBlock).toContain(
      'header[data-testid="app-shell-header"]',
    )
    expect(forcedColorsBlock).toContain('[data-slot="inner-sidebar-aside"]')
    expect(forcedColorsBlock).toContain('[data-sonner-toast]')
    expect(forcedColorsBlock).toContain('html[data-palette="glass"] body::before')
    expect(reducedTransparencyBlock).toContain(
      'html[data-palette="glass"] body::before',
    )
  })

  test('glass theme isolates ambient backdrop layer, avoids filter keyframes, and prevents stacked overlay blurs', () => {
    const adapterRules = parseTopLevelCssRules(shadcnAdapterCss)

    const bodyBeforeRule = adapterRules.find((rule) =>
      rule.selectors.includes('html[data-palette="glass"] body::before'),
    )
    expect(bodyBeforeRule).toBeDefined()
    expect(bodyBeforeRule?.body).toContain('position: fixed')
    expect(bodyBeforeRule?.body).toContain(
      'background-image: var(--glass-ambient-bg)',
    )
    expect(bodyBeforeRule?.body).toContain('contain: strict')

    const sidebarWrapperRule = adapterRules.find((rule) =>
      rule.selectors.includes(
        'html[data-palette="glass"] [data-slot="sidebar-wrapper"]',
      ),
    )
    expect(sidebarWrapperRule).toBeDefined()
    expect(sidebarWrapperRule?.body).toContain('background-image: none')
    expect(sidebarWrapperRule?.body).not.toContain('var(--glass-ambient-bg)')

    const overlayResetRule = adapterRules.find(
      (rule) =>
        rule.selectors.includes(
          'html[data-palette="glass"] [data-slot="dialog-overlay"]',
        ) &&
        rule.selectors.includes(
          'html[data-palette="glass"] [data-slot="alert-dialog-overlay"]',
        ) &&
        rule.selectors.includes(
          'html[data-palette="glass"] [data-slot="sheet-overlay"]',
        ),
    )
    expect(overlayResetRule).toBeDefined()
    expect(overlayResetRule?.body).toContain('backdrop-filter: none')
    expect(overlayResetRule?.body).not.toContain('-webkit-backdrop-filter')

    const enterKeyframeMatch = shadcnAdapterCss.match(
      /@keyframes\s+glass-overlay-enter\s*\{[\s\S]*?\n\}/,
    )
    const exitKeyframeMatch = shadcnAdapterCss.match(
      /@keyframes\s+glass-overlay-exit\s*\{[\s\S]*?\n\}/,
    )
    expect(enterKeyframeMatch).not.toBeNull()
    expect(exitKeyframeMatch).not.toBeNull()
    expect(enterKeyframeMatch?.[0]).not.toMatch(/\bfilter\s*:/)
    expect(exitKeyframeMatch?.[0]).not.toMatch(/\bfilter\s*:/)

    // Neutral white alpha sheen avoids per-pixel OKLCH gradient interpolation
    const tokenRules = parseTopLevelCssRules(baseTokensCss)
    const lightGlass = tokenRules.find((entry) =>
      entry.selectors.includes('[data-palette="glass"]'),
    )
    const darkGlass = tokenRules.find((entry) =>
      entry.selectors.includes('.dark[data-palette="glass"]'),
    )
    expect(readTokenValue(lightGlass?.body ?? '', '--glass-sheen')).not.toMatch(
      /oklch\(/,
    )
    expect(readTokenValue(darkGlass?.body ?? '', '--glass-sheen')).not.toMatch(
      /oklch\(/,
    )
  })

  test('every builtInGlassBackdrops entry has light and dark gradient and swatch tokens in base-tokens.css', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)

    for (const preset of builtInGlassBackdrops) {
      const lightRule = rules.find((entry) =>
        entry.selectors.includes(`[data-glass-backdrop="${preset.id}"]`),
      )
      const darkRule = rules.find(
        (entry) =>
          entry.selectors.includes(
            `.dark[data-glass-backdrop="${preset.id}"]`,
          ) &&
          entry.selectors.includes(
            `.dark [data-glass-backdrop="${preset.id}"]`,
          ),
      )

      expect(
        lightRule,
        `Missing light backdrop rule for ${preset.id}`,
      ).toBeDefined()
      expect(
        darkRule,
        `Missing dark backdrop rule for ${preset.id}`,
      ).toBeDefined()

      for (const token of ['--glass-swatch', '--glass-ambient-bg'] as const) {
        expect(
          lightRule?.body,
          `Missing ${token} in light backdrop ${preset.id}`,
        ).toMatch(new RegExp(`${token}\\s*:`))
        expect(
          darkRule?.body,
          `Missing ${token} in dark backdrop ${preset.id}`,
        ).toMatch(new RegExp(`${token}\\s*:`))
      }
    }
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

  test('all semantic status tokens meet WCAG AA (>= 4.5:1) for tinted badges and solid fills across every built-in palette', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const statusTokens = ['danger', 'success', 'warning', 'info'] as const

    for (const palette of builtInPalettes) {
      const modeConfigs = [
        {
          mode: 'light',
          alpha: 0.1,
          rule: rules.find((entry) =>
            entry.selectors.includes(`[data-palette="${palette.id}"]`),
          ),
        },
        {
          mode: 'dark',
          alpha: 0.2,
          rule: rules.find((entry) =>
            entry.selectors.includes(`.dark[data-palette="${palette.id}"]`),
          ),
        },
      ] as const

      for (const { mode, alpha, rule } of modeConfigs) {
        expect(rule, `Missing ${mode} rule for ${palette.id}`).toBeDefined()
        if (!rule) continue

        const surface = oklchToSrgb(
          readTokenValue(rule.body, '--surface') ?? '',
        )
        const elevated = oklchToSrgb(
          readTokenValue(rule.body, '--surface-elevated') ?? '',
        )

        for (const status of statusTokens) {
          const base = oklchToSrgb(
            readTokenValue(rule.body, `--${status}`) ?? '',
          )
          const fg = oklchToSrgb(
            readTokenValue(rule.body, `--${status}-fg`) ?? '',
          )

          const onSurface = contrastRatio(
            base,
            compositeOver(base, alpha, surface),
          )
          const onElevated = contrastRatio(
            base,
            compositeOver(base, alpha, elevated),
          )
          const solid = contrastRatio(fg, base)

          expect(
            onSurface,
            `${palette.id} ${mode} --${status} over ${alpha * 100}% tint on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            onElevated,
            `${palette.id} ${mode} --${status} over ${alpha * 100}% tint on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            solid,
            `${palette.id} ${mode} --${status}-fg on solid --${status}`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  test('default, secondary, and outline pill badges meet WCAG AA (>= 4.5:1) with visible borders across every built-in palette', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)

    for (const palette of builtInPalettes) {
      const modeConfigs = [
        {
          mode: 'light',
          bgAlpha: 0.1,
          textMix: 0.72,
          textTargetL: 0,
          rule: rules.find((entry) =>
            entry.selectors.includes(`[data-palette="${palette.id}"]`),
          ),
        },
        {
          mode: 'dark',
          bgAlpha: 0.2,
          textMix: 0.55,
          textTargetL: 1,
          rule: rules.find((entry) =>
            entry.selectors.includes(`.dark[data-palette="${palette.id}"]`),
          ),
        },
      ] as const

      for (const { mode, bgAlpha, textMix, textTargetL, rule } of modeConfigs) {
        expect(rule, `Missing ${mode} rule for ${palette.id}`).toBeDefined()
        if (!rule) continue

        const surface = oklchToSrgb(
          readTokenValue(rule.body, '--surface') ?? '',
        )
        const elevated = oklchToSrgb(
          readTokenValue(rule.body, '--surface-elevated') ?? '',
        )
        const fg = oklchToSrgb(readTokenValue(rule.body, '--fg') ?? '')
        const muted = oklchToSrgb(readTokenValue(rule.body, '--muted') ?? '')
        const secondary = oklchToSrgb(
          readTokenValue(rule.body, '--secondary') ?? '',
        )
        const secondaryFg = oklchToSrgb(
          readTokenValue(rule.body, '--secondary-fg') ?? '',
        )
        const accentRaw = readTokenValue(rule.body, '--accent') ?? ''
        const [accL, accC, accH] = parseOklch(accentRaw)
        const accent = oklchToSrgb(accentRaw)

        // Mirrors `color-mix(in oklch, var(--primary) <pct>%, black|white)`
        const defaultText = oklchToSrgb(
          `oklch(${accL * textMix + textTargetL * (1 - textMix)} ${accC * textMix} ${accH})`,
        )

        const defaultBgSurface = compositeOver(accent, bgAlpha, surface)
        const defaultBgElevated = compositeOver(accent, bgAlpha, elevated)
        const defaultBorderBase =
          mode === 'light'
            ? accent
            : oklchToSrgb(`oklch(${accL * 0.7 + 0.3} ${accC * 0.7} ${accH})`)

        expect(
          contrastRatio(defaultText, defaultBgSurface),
          `${palette.id} ${mode} default badge text on --surface`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(defaultText, defaultBgElevated),
          `${palette.id} ${mode} default badge text on --surface-elevated`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(
            compositeOver(defaultBorderBase, 0.3, defaultBgElevated),
            defaultBgElevated,
          ),
          `${palette.id} ${mode} default badge border visibility on --surface-elevated`,
        ).toBeGreaterThanOrEqual(1.2)

        expect(
          contrastRatio(secondaryFg, secondary),
          `${palette.id} ${mode} secondary badge text`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(compositeOver(fg, 0.15, secondary), secondary),
          `${palette.id} ${mode} secondary badge border visibility`,
        ).toBeGreaterThanOrEqual(1.2)

        expect(
          contrastRatio(fg, compositeOver(muted, 0.5, surface)),
          `${palette.id} ${mode} outline badge text on --surface`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(fg, compositeOver(muted, 0.5, elevated)),
          `${palette.id} ${mode} outline badge text on --surface-elevated`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }

    // Badges should style consistently inside cards and outside cards (tables, headers)
    expect(shadcnAdapterCss).not.toContain('[data-slot="badge"]')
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
