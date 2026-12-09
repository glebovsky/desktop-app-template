import { defineModule } from '@app/modules/define-module'
import { describe, expect, test } from 'vitest'

import {
  builtInPalettes,
  defaultHeaderConfig,
  defaultShellLabels,
  defaultSidebarConfig,
  defineAppConfig,
  formatLabel,
  resolveShellLabels,
  type ShellLabelsOverride,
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
      'catppuccin-mocha',
      'catppuccin-macchiato',
      'catppuccin-frappe',
    ])
    expect(config.palettes).toEqual([
      { id: 'default', label: 'Default' },
      { id: 'forest', label: 'Forest' },
      { id: 'dusk', label: 'Dusk' },
      { id: 'catppuccin-mocha', label: 'Catppuccin Mocha' },
      { id: 'catppuccin-macchiato', label: 'Catppuccin Macchiato' },
      { id: 'catppuccin-frappe', label: 'Catppuccin Frappé' },
    ])
    expect(config.sidebar).toEqual(defaultSidebarConfig)
    expect(config.header).toEqual(defaultHeaderConfig)
    expect(Object.isFrozen(config.header)).toBe(true)
    expect(config.labels).toEqual(defaultShellLabels)
    expect(Object.isFrozen(config.labels)).toBe(true)
    expect(Object.isFrozen(config.labels.commandPalette)).toBe(true)
    expect(Object.isFrozen(config.labels.commandPalette.commands)).toBe(true)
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
      { id: 'catppuccin-mocha', label: 'Catppuccin Mocha' },
      { id: 'catppuccin-macchiato', label: 'Catppuccin Macchiato' },
      { id: 'catppuccin-frappe', label: 'Catppuccin Frappé' },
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
        groups: [
          { id: 'workspace', label: 'Workspace' },
          { id: 'admin', label: 'Admin' },
        ],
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
      groups: [
        { id: 'workspace', label: 'Workspace' },
        { id: 'admin', label: 'Admin' },
      ],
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

  test('merges partial header overrides onto defaultHeaderConfig, ignores undefined fields, and keeps legacy showCommandPaletteButton: false compatible', () => {
    const hiddenBreadcrumbs = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: undefined,
      },
      modules: [sampleModule],
    })

    expect(hiddenBreadcrumbs.header).toEqual({
      showBreadcrumbs: false,
      commandPalettePlacement: 'sidebar',
    })
    expect(Object.isFrozen(hiddenBreadcrumbs.header)).toBe(true)

    const topBarSearch = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: 'header',
      },
      modules: [sampleModule],
    })

    expect(topBarSearch.header).toEqual({
      showBreadcrumbs: false,
      commandPalettePlacement: 'header',
    })

    const legacyHidden = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      header: {
        showBreadcrumbs: false,
        showCommandPaletteButton: false,
      },
      modules: [sampleModule],
    })

    expect(legacyHidden.header).toEqual({
      showBreadcrumbs: false,
      commandPalettePlacement: 'hidden',
    })

    const explicitOverridesLegacy = defineAppConfig({
      name: 'Acme Studio',
      tagline: 'Workspace',
      storagePrefix: 'acme-studio',
      header: {
        commandPalettePlacement: 'header',
        showCommandPaletteButton: false,
      },
      modules: [sampleModule],
    })

    expect(explicitOverridesLegacy.header).toEqual({
      showBreadcrumbs: true,
      commandPalettePlacement: 'header',
    })
  })

  test('deep-merges partial shell label overrides (including plain JSON objects) and omits undefined entries', () => {
    const jsonOverride = JSON.parse(
      JSON.stringify({
        commandPalette: {
          searchPlaceholder: 'Введите команду или поиск...',
          empty: 'Ничего не найдено.',
          commands: {
            themePalette: 'Палитра: {label}',
          },
        },
        errorBoundary: {
          title: 'Что-то пошло не так',
          retry: 'Повторить',
        },
        unknownSection: {
          ignored: 'should not leak',
        },
      }),
    ) as ShellLabelsOverride

    const config = defineAppConfig({
      name: 'База',
      tagline: 'Рабочая область',
      storagePrefix: 'baza-app',
      labels: {
        ...jsonOverride,
        commandPalette: {
          ...jsonOverride.commandPalette,
          title: undefined,
          groups: {
            shell: 'Оболочка',
            appearance: undefined,
          },
        },
      },
      modules: [sampleModule],
    })

    // Overridden keys use Russian strings
    expect(config.labels.commandPalette.searchPlaceholder).toBe(
      'Введите команду или поиск...',
    )
    expect(config.labels.commandPalette.empty).toBe('Ничего не найдено.')
    expect(config.labels.commandPalette.groups.shell).toBe('Оболочка')
    expect(config.labels.commandPalette.commands.themePalette).toBe(
      'Палитра: {label}',
    )
    expect(config.labels.errorBoundary.title).toBe('Что-то пошло не так')
    expect(config.labels.errorBoundary.retry).toBe('Повторить')

    // Omitted and undefined keys fall back to defaultShellLabels
    expect(config.labels.commandPalette.title).toBe(
      defaultShellLabels.commandPalette.title,
    )
    expect(config.labels.commandPalette.groups.appearance).toBe(
      defaultShellLabels.commandPalette.groups.appearance,
    )
    expect(config.labels.commandPalette.commands.toggleSidebar).toBe(
      defaultShellLabels.commandPalette.commands.toggleSidebar,
    )
    expect(config.labels.errorBoundary.description).toBe(
      defaultShellLabels.errorBoundary.description,
    )
    expect(config.labels.notFound).toEqual(defaultShellLabels.notFound)
    expect(config.labels.navUser).toEqual(defaultShellLabels.navUser)
    expect(config.labels.updates).toEqual(defaultShellLabels.updates)
    expect(config.labels.closeGuard).toEqual(defaultShellLabels.closeGuard)
    expect('unknownSection' in config.labels).toBe(false)

    // Output is deeply frozen and cached by resolveShellLabels()
    expect(Object.isFrozen(config.labels)).toBe(true)
    expect(Object.isFrozen(config.labels.commandPalette)).toBe(true)
    expect(Object.isFrozen(config.labels.commandPalette.commands)).toBe(true)
    expect(Object.isFrozen(config.labels.updates)).toBe(true)
    expect(Object.isFrozen(config.labels.closeGuard)).toBe(true)
    expect(resolveShellLabels(config.labels)).toBe(config.labels)
    expect(resolveShellLabels()).toBe(defaultShellLabels)
  })

  test('deep-merges partial updates label overrides while preserving English defaults for omitted keys', () => {
    const config = defineAppConfig({
      name: 'База',
      tagline: 'Рабочая область',
      storagePrefix: 'baza-app',
      labels: {
        updates: {
          webAvailableTitle: 'Доступна новая версия',
          webAction: 'Обновить',
          downloadingProgress: 'Загрузка обновления ({percent}%)...',
          checkForUpdates: undefined,
        },
      },
      modules: [sampleModule],
    })

    expect(config.labels.updates.webAvailableTitle).toBe(
      'Доступна новая версия',
    )
    expect(config.labels.updates.webAction).toBe('Обновить')
    expect(
      formatLabel(config.labels.updates.downloadingProgress, { percent: 42 }),
    ).toBe('Загрузка обновления (42%)...')
    expect(config.labels.updates.checkForUpdates).toBe(
      defaultShellLabels.updates.checkForUpdates,
    )
    expect(config.labels.updates.dismiss).toBe(
      defaultShellLabels.updates.dismiss,
    )
    expect(config.labels.updates.desktopAction).toBe(
      defaultShellLabels.updates.desktopAction,
    )
    expect(Object.isFrozen(config.labels.updates)).toBe(true)
  })

  test('formatLabel interpolates placeholders safely across scripts and preserves unknown tokens', () => {
    expect(formatLabel('Palette: {label}', { label: 'Forest' })).toBe(
      'Palette: Forest',
    )
    expect(
      formatLabel('Переключить подменю «{label}»', { label: 'Настройки' }),
    ).toBe('Переключить подменю «Настройки»')
    expect(
      formatLabel('{count} of {total} ({count})', { count: 0, total: 5 }),
    ).toBe('0 of 5 (0)')
    expect(formatLabel('Keep {missing} and {toString}', { label: 'x' })).toBe(
      'Keep {missing} and {toString}',
    )
    expect(formatLabel('Price: {value}', { value: '$& $1' })).toBe(
      'Price: $& $1',
    )
    expect(formatLabel('Static label')).toBe('Static label')
  })
})
