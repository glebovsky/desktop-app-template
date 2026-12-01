import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

const tokensCss = readFileSync(
  resolve(process.cwd(), 'src/theme/tokens.css'),
  'utf8',
)
const stylesCss = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
const shadcnAdapterCss = readFileSync(
  resolve(process.cwd(), 'src/theme/adapters/shadcn.css'),
  'utf8',
)

describe('global scrollbar styles and tokens', () => {
  test('defines semantic scrollbar tokens in src/theme/tokens.css for light, dark, and high contrast', () => {
    expect(tokensCss).toContain('--scrollbar-size:')
    expect(tokensCss).toContain('--scrollbar-track: transparent;')
    expect(tokensCss).toContain('--scrollbar-thumb:')
    expect(tokensCss).toContain('--scrollbar-thumb-hover:')
    expect(tokensCss).toContain('--scrollbar-thumb-active:')

    // Default thumb tokens derive from global --fg in OKLCH
    expect(tokensCss).toMatch(
      /--scrollbar-thumb:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(tokensCss).toMatch(
      /--scrollbar-thumb-hover:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )
    expect(tokensCss).toMatch(
      /--scrollbar-thumb-active:\s*color-mix\(in oklch,\s*var\(--fg\)/,
    )

    // Dark theme tunes scrollbar thumb contrast separately
    const darkBlockMatch = tokensCss.match(
      /\.dark,\s*\.dark\[data-palette="default"\],\s*\.dark \[data-palette="default"\]\s*\{([\s\S]*?)\}/,
    )
    expect(darkBlockMatch).not.toBeNull()
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb:')
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb-hover:')
    expect(darkBlockMatch?.[1]).toContain('--scrollbar-thumb-active:')

    // High-contrast media query raises thumb contrast for both light and dark modes
    const highContrastMatch = tokensCss.match(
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
