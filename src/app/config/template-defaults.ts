import type {
  AppConfig,
  AppIconVariant,
  AppModuleDefinition,
  GlassBackdropDefinition,
  PaletteDefinition,
  ResolvedHeaderConfig,
  ShellHeaderConfig,
  ShellIcon,
  SidebarConfig,
  UserProfileConfig,
} from '@app/modules/define-module'

import {
  defaultShellLabels,
  formatLabel,
  resolveShellLabels,
  type ShellLabels,
  type ShellLabelsOverride,
} from './shell-labels'

export {
  defaultShellLabels,
  formatLabel,
  resolveShellLabels,
  type ShellLabels,
  type ShellLabelsOverride,
}

/**
 * Upstream-synced built-in palettes whose CSS tokens live in
 * `src/theme/base-tokens.css`.
 */
export const builtInPalettes: readonly PaletteDefinition[] = Object.freeze([
  Object.freeze({ id: 'default', label: 'Default' }),
  Object.freeze({ id: 'forest', label: 'Forest' }),
  Object.freeze({ id: 'dusk', label: 'Dusk' }),
  Object.freeze({ id: 'glass', label: 'Glass' }),
  Object.freeze({ id: 'catppuccin-mocha', label: 'Catppuccin Mocha' }),
  Object.freeze({ id: 'catppuccin-macchiato', label: 'Catppuccin Macchiato' }),
  Object.freeze({ id: 'catppuccin-frappe', label: 'Catppuccin Frappé' }),
])

/**
 * Upstream-synced built-in Glass ambient gradient presets whose CSS tokens live
 * in `src/theme/base-tokens.css` under `[data-glass-backdrop="<id>"]`.
 */
export const builtInGlassBackdrops: readonly GlassBackdropDefinition[] =
  Object.freeze([
    Object.freeze({ id: 'sand', label: 'Sand' }),
    Object.freeze({ id: 'sea-glass', label: 'Sea Glass' }),
    Object.freeze({ id: 'sunrise', label: 'Sunrise' }),
    Object.freeze({ id: 'mint', label: 'Mint' }),
    Object.freeze({ id: 'cobalt', label: 'Cobalt' }),
  ])

/**
 * Upstream-synced default sidebar configuration inherited by `defineAppConfig()`.
 */
export const defaultSidebarConfig: SidebarConfig = Object.freeze({
  variant: 'inset',
  collapsible: 'icon',
})

/**
 * Upstream-synced default header chrome configuration inherited by
 * `defineAppConfig()`.
 */
export const defaultHeaderConfig: ResolvedHeaderConfig = Object.freeze({
  showBreadcrumbs: false,
  commandPalettePlacement: 'sidebar',
})

export interface AppConfigInput {
  readonly name: string
  readonly tagline: string
  readonly storagePrefix: string
  readonly icon?: ShellIcon
  readonly iconVariant?: AppIconVariant
  readonly defaultPalette?: string
  readonly extraPalettes?: readonly PaletteDefinition[]
  readonly palettes?: readonly PaletteDefinition[]
  readonly defaultGlassBackdrop?: string
  readonly extraGlassBackdrops?: readonly GlassBackdropDefinition[]
  readonly glassBackdrops?: readonly GlassBackdropDefinition[]
  readonly sidebar?: SidebarConfig
  readonly header?: ShellHeaderConfig
  readonly labels?: ShellLabelsOverride
  readonly modules: readonly AppModuleDefinition[]
  readonly user?: UserProfileConfig
}

export interface ResolvedAppConfig extends AppConfig {
  readonly defaultGlassBackdrop: string
  readonly glassBackdrops: readonly GlassBackdropDefinition[]
  readonly sidebar: SidebarConfig
  readonly header: ResolvedHeaderConfig
  readonly labels: ShellLabels
}

function omitUndefined<T extends object>(value: T): Partial<T> {
  const result: Partial<T> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) {
      ;(result as Record<string, unknown>)[key] = entry
    }
  }
  return result
}

function mergeById<T extends { readonly id: string }>(
  base: readonly T[],
  extras?: readonly T[],
): readonly T[] {
  const result: T[] = []
  const indexById = new Map<string, number>()

  const upsert = (item: T) => {
    const existingIndex = indexById.get(item.id)
    if (existingIndex === undefined) {
      indexById.set(item.id, result.length)
      result.push(item)
    } else {
      result[existingIndex] = item
    }
  }

  for (const item of base) {
    upsert(item)
  }
  if (extras) {
    for (const item of extras) {
      upsert(item)
    }
  }

  return Object.freeze(result)
}

function mergeSidebarConfig(
  base: SidebarConfig,
  override?: SidebarConfig,
): SidebarConfig {
  if (!override) {
    return Object.freeze({ ...base })
  }

  const mergedHeaderSwitcher =
    base.headerSwitcher && override.headerSwitcher
      ? {
          ...base.headerSwitcher,
          ...omitUndefined(override.headerSwitcher),
        }
      : (override.headerSwitcher ?? base.headerSwitcher)

  const mergedQuickAction =
    base.quickAction && override.quickAction
      ? {
          ...base.quickAction,
          ...omitUndefined(override.quickAction),
        }
      : (override.quickAction ?? base.quickAction)

  const mergedFooter =
    base.footer || override.footer
      ? {
          ...base.footer,
          ...(override.footer ? omitUndefined(override.footer) : undefined),
        }
      : undefined

  return Object.freeze({
    ...base,
    ...omitUndefined(override),
    ...(mergedHeaderSwitcher
      ? { headerSwitcher: mergedHeaderSwitcher }
      : undefined),
    ...(mergedQuickAction ? { quickAction: mergedQuickAction } : undefined),
    ...(mergedFooter ? { footer: mergedFooter } : undefined),
  })
}

function mergeHeaderConfig(
  base: ResolvedHeaderConfig,
  override?: ShellHeaderConfig,
): ResolvedHeaderConfig {
  if (!override) {
    return Object.freeze({ ...base })
  }

  return Object.freeze({
    showBreadcrumbs: override.showBreadcrumbs ?? base.showBreadcrumbs,
    commandPalettePlacement:
      override.commandPalettePlacement ??
      (override.showCommandPaletteButton === false
        ? 'hidden'
        : base.commandPalettePlacement),
  })
}

/**
 * Layers app-owned overrides from `src/app.config.ts` on top of upstream
 * template defaults (`builtInPalettes`, `defaultSidebarConfig`,
 * `defaultHeaderConfig`, `defaultShellLabels`, and `defaultPalette`) so
 * downstream apps receive new upstream themes and shell defaults automatically
 * on `pnpm run template:sync`.
 */
export function defineAppConfig(input: AppConfigInput): ResolvedAppConfig {
  const basePalettes =
    input.palettes && input.palettes.length > 0
      ? input.palettes
      : builtInPalettes
  const palettes = mergeById(basePalettes, input.extraPalettes)
  const paletteIds = new Set(palettes.map((palette) => palette.id))

  const defaultPalette =
    input.defaultPalette && paletteIds.has(input.defaultPalette)
      ? input.defaultPalette
      : paletteIds.has('default')
        ? 'default'
        : (palettes[0]?.id ?? 'default')

  const baseGlassBackdrops =
    input.glassBackdrops && input.glassBackdrops.length > 0
      ? input.glassBackdrops
      : builtInGlassBackdrops
  const glassBackdrops = mergeById(
    baseGlassBackdrops,
    input.extraGlassBackdrops,
  )
  const glassBackdropIds = new Set(glassBackdrops.map((item) => item.id))

  const defaultGlassBackdrop =
    input.defaultGlassBackdrop &&
    glassBackdropIds.has(input.defaultGlassBackdrop)
      ? input.defaultGlassBackdrop
      : glassBackdropIds.has('sand')
        ? 'sand'
        : (glassBackdrops[0]?.id ?? 'sand')

  return Object.freeze({
    name: input.name,
    tagline: input.tagline,
    storagePrefix: input.storagePrefix,
    ...(input.icon !== undefined ? { icon: input.icon } : undefined),
    ...(input.iconVariant !== undefined
      ? { iconVariant: input.iconVariant }
      : undefined),
    defaultPalette,
    palettes,
    defaultGlassBackdrop,
    glassBackdrops,
    sidebar: mergeSidebarConfig(defaultSidebarConfig, input.sidebar),
    header: mergeHeaderConfig(defaultHeaderConfig, input.header),
    labels: resolveShellLabels(input.labels),
    modules: input.modules,
    ...(input.user ? { user: input.user } : undefined),
  })
}
