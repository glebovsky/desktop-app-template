import { defineModule } from '@app/modules/define-module'
import { describe, expect, test } from 'vitest'

import {
  builtInPalettes,
  defaultSidebarConfig,
  defineAppConfig,
} from './template-defaults'

const sampleModule = defineModule({
  id: 'home',
  label: 'Home',
  path: '/',
  icon: 'home',
  navGroup: 'primary',
})

describe('template-defaults defineAppConfig()', () => {
  test('inherits builtInPalettes, defaultPalette, and defaultSidebarConfig when omitted', () => {
    const config = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      modules: [sampleModule],
    })

    expect(config.defaultPalette).toBe('default')
    expect(config.palettes).toEqual(builtInPalettes)
    expect(config.palettes.map((palette) => palette.id)).toEqual([
      'default',
      'forest',
      'dusk',
    ])
    expect(config.sidebar).toEqual(defaultSidebarConfig)
    expect(config.user).toBeUndefined()
  })

  test('appends custom palettes and overrides built-in palette labels in place via extraPalettes', () => {
    const config = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      defaultPalette: 'ocean',
      extraPalettes: [
        { id: 'forest', label: 'Pine' },
        { id: 'ocean', label: 'Ocean' },
      ],
      modules: [sampleModule],
    })

    expect(config.defaultPalette).toBe('ocean')
    expect(config.palettes).toEqual([
      { id: 'default', label: 'Default' },
      { id: 'forest', label: 'Pine' },
      { id: 'dusk', label: 'Dusk' },
      { id: 'ocean', label: 'Ocean' },
    ])
  })

  test('replaces built-in palettes cleanly when explicit palettes is provided and dedupes by id', () => {
    const config = defineAppConfig({
      name: 'Brand App',
      tagline: 'Workspace',
      storagePrefix: 'brand-app',
      palettes: [
        { id: 'brand', label: 'Brand' },
        { id: 'slate', label: 'Slate' },
        { id: 'brand', label: 'Brand v2' },
      ],
      modules: [sampleModule],
    })

    expect(config.palettes).toEqual([
      { id: 'brand', label: 'Brand v2' },
      { id: 'slate', label: 'Slate' },
    ])
    // When defaultPalette is omitted and 'default' is absent, fall back to the first palette
    expect(config.defaultPalette).toBe('brand')
  })

  test('falls back cleanly when explicit palettes is empty or defaultPalette is unknown', () => {
    const emptyPalettesConfig = defineAppConfig({
      name: 'Fallback App',
      tagline: 'Workspace',
      storagePrefix: 'fallback-app',
      palettes: [],
      defaultPalette: 'nonexistent',
      modules: [sampleModule],
    })

    expect(emptyPalettesConfig.palettes).toEqual(builtInPalettes)
    expect(emptyPalettesConfig.defaultPalette).toBe('default')

    const customDefaultFallback = defineAppConfig({
      name: 'Custom App',
      tagline: 'Workspace',
      storagePrefix: 'custom-app',
      palettes: [
        { id: 'sunrise', label: 'Sunrise' },
        { id: 'midnight', label: 'Midnight' },
      ],
      defaultPalette: 'missing',
      modules: [sampleModule],
    })

    expect(customDefaultFallback.defaultPalette).toBe('sunrise')
  })

  test('deep-merges partial sidebar overrides onto defaultSidebarConfig', () => {
    const withFloating = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      sidebar: {
        variant: 'floating',
        collapsible: undefined,
        footer: {
          showUser: false,
          actions: [
            {
              id: 'shortcuts',
              label: 'Shortcuts',
              icon: 'command',
              commandId: 'shell.show-shortcuts',
            },
          ],
        },
        headerSwitcher: {
          label: 'Workspaces',
          items: [{ id: 'personal', name: 'Personal', path: '/' }],
        },
      },
      modules: [sampleModule],
      user: {
        name: 'Alex Morgan',
        email: 'alex@example.com',
        initials: 'AM',
      },
    })

    expect(withFloating.sidebar).toEqual({
      variant: 'floating',
      collapsible: 'icon',
      footer: {
        showUser: false,
        actions: [
          {
            id: 'shortcuts',
            label: 'Shortcuts',
            icon: 'command',
            commandId: 'shell.show-shortcuts',
          },
        ],
      },
      headerSwitcher: {
        label: 'Workspaces',
        items: [{ id: 'personal', name: 'Personal', path: '/' }],
      },
    })
    expect(withFloating.user).toEqual({
      name: 'Alex Morgan',
      email: 'alex@example.com',
      initials: 'AM',
    })
  })
})
