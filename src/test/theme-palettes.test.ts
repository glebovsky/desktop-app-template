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

    const rawHeader = withoutComments.slice(index, openBrace).trim()
    const header = rawHeader.replace(/^(@[^;{]+;\s*)+/, '').trim()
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
      ['--color-success-hover-foreground', 'var(--success-hover-fg)'],
      ['--color-warning', 'var(--warning)'],
      ['--color-warning-foreground', 'var(--warning-fg)'],
      ['--color-warning-hover-foreground', 'var(--warning-hover-fg)'],
      ['--color-warning-badge', 'var(--warning-badge)'],
      ['--color-info', 'var(--info)'],
      ['--color-info-foreground', 'var(--info-fg)'],
      ['--color-info-hover-foreground', 'var(--info-hover-fg)'],
      ['--color-danger', 'var(--danger)'],
      ['--color-danger-foreground', 'var(--danger-fg)'],
      ['--color-danger-hover-foreground', 'var(--danger-hover-fg)'],
      ['--color-destructive', 'var(--destructive)'],
      ['--color-destructive-foreground', 'var(--destructive-foreground)'],
      ['--color-primary-badge', 'var(--primary-badge)'],
      ['--color-primary-badge-foreground', 'var(--primary-badge-foreground)'],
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

  test('default, secondary, and outline pill badges meet WCAG AA (>= 4.5:1) with visible borders across built-in and custom palettes', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const adapterRules = parseTopLevelCssRules(shadcnAdapterCss)

    const lightPrimaryBadgeRule = adapterRules.find((entry) =>
      entry.selectors.includes('[data-palette]'),
    )
    const darkPrimaryBadgeRule = adapterRules.find(
      (entry) =>
        entry.selectors.includes('.dark') &&
        entry.selectors.includes('.dark[data-palette]') &&
        entry.selectors.includes('.dark [data-palette]'),
    )
    expect(
      readTokenValue(lightPrimaryBadgeRule?.body ?? '', '--primary-badge'),
    ).toBe('oklch(from var(--accent) min(l, 0.55) c h)')
    expect(
      readTokenValue(
        lightPrimaryBadgeRule?.body ?? '',
        '--primary-badge-foreground',
      )?.replace(/\s+/g, ' '),
    ).toBe('oklch( from var(--accent) min(l, 0.42) min(c, 0.14) h )')
    expect(
      readTokenValue(darkPrimaryBadgeRule?.body ?? '', '--primary-badge'),
    ).toBe('oklch(from var(--accent) max(l, 0.65) c h)')
    expect(
      readTokenValue(
        darkPrimaryBadgeRule?.body ?? '',
        '--primary-badge-foreground',
      )?.replace(/\s+/g, ' '),
    ).toBe('oklch( from var(--accent) max(l, 0.84) min(c, 0.12) h )')
    expect(
      readTokenValue(lightPrimaryBadgeRule?.body ?? '', '--warning-badge'),
    ).toBe('oklch(from var(--warning) 0.78 0.155 h)')
    expect(
      readTokenValue(darkPrimaryBadgeRule?.body ?? '', '--warning-badge'),
    ).toBe('var(--warning)')

    const deriveDefaultBadgeColors = (
      mode: 'light' | 'dark',
      accentOklch: [number, number, number],
    ) => {
      const [accL, accC, accH] = accentOklch
      const tint =
        mode === 'light'
          ? oklchToSrgb(`oklch(${Math.min(accL, 0.55)} ${accC} ${accH})`)
          : oklchToSrgb(`oklch(${Math.max(accL, 0.65)} ${accC} ${accH})`)
      const text =
        mode === 'light'
          ? oklchToSrgb(
              `oklch(${Math.min(accL, 0.42)} ${Math.min(accC, 0.14)} ${accH})`,
            )
          : oklchToSrgb(
              `oklch(${Math.max(accL, 0.84)} ${Math.min(accC, 0.12)} ${accH})`,
            )
      return { tint, text, bgAlpha: mode === 'light' ? 0.1 : 0.2 }
    }

    for (const palette of builtInPalettes) {
      const modeConfigs = [
        {
          mode: 'light',
          rule: rules.find((entry) =>
            entry.selectors.includes(`[data-palette="${palette.id}"]`),
          ),
        },
        {
          mode: 'dark',
          rule: rules.find((entry) =>
            entry.selectors.includes(`.dark[data-palette="${palette.id}"]`),
          ),
        },
      ] as const

      for (const { mode, rule } of modeConfigs) {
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
        const accentOklch = parseOklch(
          readTokenValue(rule.body, '--accent') ?? '',
        )
        const { tint, text, bgAlpha } = deriveDefaultBadgeColors(
          mode,
          accentOklch,
        )

        const defaultBgSurface = compositeOver(tint, bgAlpha, surface)
        const defaultBgElevated = compositeOver(tint, bgAlpha, elevated)

        expect(
          contrastRatio(text, defaultBgSurface),
          `${palette.id} ${mode} default badge text on --surface`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(text, defaultBgElevated),
          `${palette.id} ${mode} default badge text on --surface-elevated`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastRatio(
            compositeOver(tint, 0.3, defaultBgElevated),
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

        if (mode === 'light') {
          const warningRaw = readTokenValue(rule.body, '--warning') ?? ''
          const [, , warnH] = parseOklch(warningRaw)
          const warningText = oklchToSrgb(warningRaw)
          const warningTint = oklchToSrgb(`oklch(0.78 0.155 ${warnH})`)
          const warnBgSurface = compositeOver(warningTint, 0.2, surface)
          const warnBgElevated = compositeOver(warningTint, 0.2, elevated)

          expect(
            contrastRatio(warningText, warnBgSurface),
            `${palette.id} light warning badge text on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(warningText, warnBgElevated),
            `${palette.id} light warning badge text on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(
              compositeOver(warningTint, 0.55, warnBgElevated),
              warnBgElevated,
            ),
            `${palette.id} light warning badge border visibility on --surface-elevated`,
          ).toBeGreaterThanOrEqual(1.2)
        }
      }
    }

    // Extreme downstream custom palettes in tokens.css (very light or very dark --accent)
    const customAccentCases = [
      {
        label: 'light pale-yellow accent',
        mode: 'light' as const,
        surface: 'oklch(0.99 0.005 220)',
        accent: 'oklch(0.95 0.05 100)',
      },
      {
        label: 'light pure-white accent on frosted surface',
        mode: 'light' as const,
        surface: 'oklch(0.935 0.011 75)',
        accent: 'oklch(1 0 0)',
      },
      {
        label: 'dark deep-navy accent',
        mode: 'dark' as const,
        surface: 'oklch(0.25 0.03 275)',
        accent: 'oklch(0.15 0.05 260)',
      },
      {
        label: 'dark pure-black accent on elevated dark surface',
        mode: 'dark' as const,
        surface: 'oklch(0.329 0.032 274.758)',
        accent: 'oklch(0 0 0)',
      },
    ]

    for (const custom of customAccentCases) {
      const surface = oklchToSrgb(custom.surface)
      const { tint, text, bgAlpha } = deriveDefaultBadgeColors(
        custom.mode,
        parseOklch(custom.accent),
      )
      const bg = compositeOver(tint, bgAlpha, surface)

      expect(
        contrastRatio(text, bg),
        `custom ${custom.label} default badge text contrast`,
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastRatio(compositeOver(tint, 0.3, bg), bg),
        `custom ${custom.label} default badge border visibility`,
      ).toBeGreaterThanOrEqual(1.2)
    }

    // Badges should style consistently inside cards and outside cards (tables, headers)
    expect(shadcnAdapterCss).not.toContain('[data-slot="badge"]')
  })

  test('semantic tone buttons (success, info, warning, destructive) meet WCAG AA (>= 4.5:1) for rest and hover states across every built-in palette', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const adapterRules = parseTopLevelCssRules(shadcnAdapterCss)
    const buttonTones = [
      { variant: 'success', token: 'success' },
      { variant: 'info', token: 'info' },
      { variant: 'warning', token: 'warning' },
      { variant: 'destructive', token: 'danger' },
    ] as const

    const rootRule = adapterRules.find((entry) =>
      entry.selectors.includes(':root'),
    )
    const lightPaletteRule = adapterRules.find((entry) =>
      entry.selectors.includes('[data-palette]'),
    )
    const darkPaletteRule = adapterRules.find(
      (entry) =>
        entry.selectors.includes('.dark') &&
        entry.selectors.includes('.dark[data-palette]') &&
        entry.selectors.includes('.dark [data-palette]'),
    )

    for (const { token } of buttonTones) {
      const expectedLight = `oklch(from var(--${token}) max(l - 0.08, 0) c h)`
      const expectedDark = `oklch(from var(--${token}) min(l + 0.09, 1) c h)`
      expect(readTokenValue(rootRule?.body ?? '', `--${token}-hover-fg`)).toBe(
        expectedLight,
      )
      expect(
        readTokenValue(lightPaletteRule?.body ?? '', `--${token}-hover-fg`),
      ).toBe(expectedLight)
      expect(
        readTokenValue(darkPaletteRule?.body ?? '', `--${token}-hover-fg`),
      ).toBe(expectedDark)
    }

    for (const palette of builtInPalettes) {
      const modeConfigs = [
        {
          mode: 'light' as const,
          rule: rules.find((entry) =>
            entry.selectors.includes(`[data-palette="${palette.id}"]`),
          ),
        },
        {
          mode: 'dark' as const,
          rule: rules.find((entry) =>
            entry.selectors.includes(`.dark[data-palette="${palette.id}"]`),
          ),
        },
      ]

      for (const { mode, rule } of modeConfigs) {
        expect(rule, `Missing ${mode} rule for ${palette.id}`).toBeDefined()
        if (!rule) continue

        const surface = oklchToSrgb(
          readTokenValue(rule.body, '--surface') ?? '',
        )
        const elevated = oklchToSrgb(
          readTokenValue(rule.body, '--surface-elevated') ?? '',
        )

        for (const { variant, token } of buttonTones) {
          const raw = readTokenValue(rule.body, `--${token}`) ?? ''
          const [L, C, H] = parseOklch(raw)
          const restText = oklchToSrgb(raw)
          const hoverText = oklchToSrgb(
            `oklch(${mode === 'light' ? Math.max(L - 0.08, 0) : Math.min(L + 0.09, 1)} ${C} ${H})`,
          )

          const isLightWarning = mode === 'light' && variant === 'warning'
          const tint = isLightWarning
            ? oklchToSrgb(`oklch(0.78 0.155 ${H})`)
            : restText
          const restAlpha = isLightWarning ? 0.2 : mode === 'light' ? 0.1 : 0.2
          const hoverAlpha = isLightWarning ? 0.3 : mode === 'light' ? 0.2 : 0.3

          const restBgSurface = compositeOver(tint, restAlpha, surface)
          const restBgElevated = compositeOver(tint, restAlpha, elevated)
          const hoverBgSurface = compositeOver(tint, hoverAlpha, surface)
          const hoverBgElevated = compositeOver(tint, hoverAlpha, elevated)

          expect(
            contrastRatio(restText, restBgSurface),
            `${palette.id} ${mode} ${variant} button rest text on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(restText, restBgElevated),
            `${palette.id} ${mode} ${variant} button rest text on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(hoverText, hoverBgSurface),
            `${palette.id} ${mode} ${variant} button hover text on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(hoverText, hoverBgElevated),
            `${palette.id} ${mode} ${variant} button hover text on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  test('semantic tone alerts meet WCAG AA (>= 4.5:1) for title, description, and links with visible borders across every built-in palette', () => {
    const rules = parseTopLevelCssRules(baseTokensCss)
    const statusTokens = ['success', 'info', 'warning', 'danger'] as const

    for (const palette of builtInPalettes) {
      const modeConfigs = [
        {
          mode: 'light' as const,
          rule: rules.find((entry) =>
            entry.selectors.includes(`[data-palette="${palette.id}"]`),
          ),
        },
        {
          mode: 'dark' as const,
          rule: rules.find((entry) =>
            entry.selectors.includes(`.dark[data-palette="${palette.id}"]`),
          ),
        },
      ]

      for (const { mode, rule } of modeConfigs) {
        expect(rule, `Missing ${mode} rule for ${palette.id}`).toBeDefined()
        if (!rule) continue

        const surface = oklchToSrgb(
          readTokenValue(rule.body, '--surface') ?? '',
        )
        const elevated = oklchToSrgb(
          readTokenValue(rule.body, '--surface-elevated') ?? '',
        )
        const fg = oklchToSrgb(readTokenValue(rule.body, '--fg') ?? '')

        for (const status of statusTokens) {
          const raw = readTokenValue(rule.body, `--${status}`) ?? ''
          const [, , H] = parseOklch(raw)
          const text = oklchToSrgb(raw)

          const isLightWarning = mode === 'light' && status === 'warning'
          const tint = isLightWarning
            ? oklchToSrgb(`oklch(0.78 0.155 ${H})`)
            : text
          const bgAlpha = isLightWarning ? 0.2 : mode === 'light' ? 0.1 : 0.2
          const borderAlpha = isLightWarning ? 0.55 : 0.3

          const bgSurface = compositeOver(tint, bgAlpha, surface)
          const bgElevated = compositeOver(tint, bgAlpha, elevated)

          // AlertTitle, AlertDescription, leading icon, and rest-state links
          expect(
            contrastRatio(text, bgSurface),
            `${palette.id} ${mode} ${status} alert text on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(text, bgElevated),
            `${palette.id} ${mode} ${status} alert text on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)

          // Hovered links ([&_a]:hover:text-foreground)
          expect(
            contrastRatio(fg, bgSurface),
            `${palette.id} ${mode} ${status} alert link hover on --surface`,
          ).toBeGreaterThanOrEqual(4.5)
          expect(
            contrastRatio(fg, bgElevated),
            `${palette.id} ${mode} ${status} alert link hover on --surface-elevated`,
          ).toBeGreaterThanOrEqual(4.5)

          // Subtle tinted border visibility
          expect(
            contrastRatio(
              compositeOver(tint, borderAlpha, bgSurface),
              bgSurface,
            ),
            `${palette.id} ${mode} ${status} alert border visibility on --surface`,
          ).toBeGreaterThanOrEqual(1.2)
          expect(
            contrastRatio(
              compositeOver(tint, borderAlpha, bgElevated),
              bgElevated,
            ),
            `${palette.id} ${mode} ${status} alert border visibility on --surface-elevated`,
          ).toBeGreaterThanOrEqual(1.2)
        }
      }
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
