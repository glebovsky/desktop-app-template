import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

const baseTokensCss = readFileSync(
  resolve(process.cwd(), 'src/theme/base-tokens.css'),
  'utf8',
)
const stylesCss = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
const shadcnAdapterCss = readFileSync(
  resolve(process.cwd(), 'src/theme/adapters/shadcn.css'),
  'utf8',
)

describe('global scrollbar styles and tokens', () => {
  test('imports theme layers in strict cascade order in src/styles.css', () => {
    const baseTokensImport = stylesCss.indexOf(
      '@import "./theme/base-tokens.css";',
    )
    const tokensImport = stylesCss.indexOf('@import "./theme/tokens.css";')
    const adapterImport = stylesCss.indexOf(
      '@import "./theme/adapters/shadcn.css";',
    )
    const customImport = stylesCss.indexOf('@import "./theme/custom.css";')

    expect(baseTokensImport).toBeGreaterThan(-1)
    expect(tokensImport).toBeGreaterThan(baseTokensImport)
    expect(adapterImport).toBeGreaterThan(tokensImport)
    expect(customImport).toBeGreaterThan(adapterImport)
  })

  test('defines semantic scrollbar tokens in src/theme/base-tokens.css for light, dark, and high contrast', () => {
    expect(baseTokensCss).toContain('--scrollbar-size:')
    expect(baseTokensCss).toContain('--scrollbar-track: transparent;')
    expect(baseTokensCss).toContain('--scrollbar-thumb:')
    expect(baseTokensCss).toContain('--scrollbar-thumb-hover:')
    expect(baseTokensCss).toContain('--scrollbar-thumb-active:')

    // Default thumb tokens derive from global --fg in OKLCH
    expect(baseTokensCss).toMatch(
      /--scrollbar-thumb:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(baseTokensCss).toMatch(
      /--scrollbar-thumb-hover:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(baseTokensCss).toMatch(
      /--scrollbar-thumb-active:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )

    // Dark theme tunes scrollbar thumb contrast separately
    const darkBlockMatch = baseTokensCss.match(
      /\.dark,\s*\.dark\[data-palette="default"\],\s*\.dark \[data-palette="default"\]\s*\{([\s\S]*?)\}/,
    )
    expect(darkBlockMatch).not.toBeNull()
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb:')
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb-hover:')
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb-active:')

    // High-contrast media query raises thumb contrast for both light and dark modes
    const highContrastMatch = baseTokensCss.match(
      /@media \(prefers-contrast: more\)\s*\{([\s\S]*?)\n\}/,
    )
    expect(highContrastMatch).not.toBeNull()
    expect(highContrastMatch?.[1]).toContain(':root')
    expect(highContrastMatch?.[1]).toContain('.dark')
    expect(highContrastMatch?.[1]).toContain('--scrollbar-thumb:')
  })

  test('places UI-kit-agnostic scrollbar rules in @layer base of src/styles.css with downstream fallbacks', () => {
    const baseLayerMatch = stylesCss.match(/@layer base\s*\{([\s\S]*)\}\s*$/)
    expect(baseLayerMatch).not.toBeNull()
    const baseLayer = baseLayerMatch?.[1] ?? ''

    // WebKit / Blink scrollbar styling with transparent borderless track and token fallbacks
    expect(baseLayer).toContain('*::-webkit-scrollbar {')
    expect(baseLayer).toContain('width: var(--scrollbar-size,')
    expect(baseLayer).toContain('height: var(--scrollbar-size,')

    expect(baseLayer).toContain('*::-webkit-scrollbar-track {')
    expect(baseLayer).toContain(
      'background: var(--scrollbar-track, transparent);',
    )
    expect(baseLayer).toContain('border: none;')

    expect(baseLayer).toContain('*::-webkit-scrollbar-thumb {')
    expect(baseLayer).toContain('background-clip: content-box;')
    expect(baseLayer).toMatch(
      /var\(\s*--scrollbar-thumb,\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(baseLayer).toMatch(
      /var\(\s*--scrollbar-thumb-hover,\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(baseLayer).toMatch(
      /var\(\s*--scrollbar-thumb-active,\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )

    expect(baseLayer).toContain('*::-webkit-scrollbar-corner {')
    expect(baseLayer).toContain('*::-webkit-scrollbar-button {')

    // Standard scrollbar-width / scrollbar-color must be gated behind
    // `@supports not selector(::-webkit-scrollbar)` so Chromium 121+ and WebKit
    // keep applying `::-webkit-scrollbar*` rules.
    const supportsMatch = baseLayer.match(
      /@supports not selector\(::-webkit-scrollbar\)\s*\{([\s\S]*?)\n {2}\}/,
    )
    expect(supportsMatch).not.toBeNull()
    expect(supportsMatch?.[1]).toContain('scrollbar-width: thin;')
    expect(supportsMatch?.[1]).toContain('scrollbar-color:')

    const baseWithoutSupports = baseLayer.replace(
      /@supports not selector\(::-webkit-scrollbar\)\s*\{[\s\S]*?\n {2}\}/,
      '',
    )
    expect(baseWithoutSupports).not.toMatch(/\bscrollbar-width\s*:/)
    expect(baseWithoutSupports).not.toMatch(/\bscrollbar-color\s*:/)
  })

  test('keeps scrollbar styling out of the shadcn UI-kit adapter', () => {
    expect(shadcnAdapterCss).not.toContain('::-webkit-scrollbar')
    expect(shadcnAdapterCss).not.toMatch(/\bscrollbar-width\s*:/)
    expect(shadcnAdapterCss).not.toMatch(/\bscrollbar-color\s*:/)
  })
})
