import type {
  CommandPalettePlacement,
  ResolvedHeaderConfig,
  ResolvedSidebarStyle,
  SidebarCollapsible,
  SidebarVariant,
} from '@app/modules/define-module'
import { definePreference } from '@app/services/preferences-service'
import { z } from 'zod'

export const sidebarPreference = definePreference({
  namespace: 'shell.sidebar',
  version: 1,
  schema: z.object({
    open: z.boolean(),
  }),
  defaultValue: { open: true },
})

const sidebarVariantSchema = z.enum(['sidebar', 'inset', 'floating'])
const sidebarCollapsibleSchema = z.enum(['icon', 'offcanvas'])

export interface SidebarStyleOverride {
  readonly variant?: SidebarVariant
  readonly collapsible?: SidebarCollapsible
  readonly baseVariant?: SidebarVariant
  readonly baseCollapsible?: SidebarCollapsible
}

export const sidebarStylePreference = definePreference<SidebarStyleOverride>({
  namespace: 'shell.sidebar.style',
  version: 1,
  schema: z.object({
    variant: sidebarVariantSchema.optional(),
    collapsible: sidebarCollapsibleSchema.optional(),
    baseVariant: sidebarVariantSchema.optional(),
    baseCollapsible: sidebarCollapsibleSchema.optional(),
  }),
  defaultValue: {},
})

export function resolveEffectiveSidebarStyle(
  override: SidebarStyleOverride,
  defaults: ResolvedSidebarStyle,
): ResolvedSidebarStyle & { readonly isOverridden: boolean } {
  const validVariant =
    override.variant !== undefined &&
    (override.baseVariant === undefined ||
      override.baseVariant === defaults.variant)
      ? override.variant
      : undefined

  const validCollapsible =
    override.collapsible !== undefined &&
    (override.baseCollapsible === undefined ||
      override.baseCollapsible === defaults.collapsible)
      ? override.collapsible
      : undefined

  const variant = validVariant ?? defaults.variant
  const collapsible = validCollapsible ?? defaults.collapsible
  const isOverridden =
    variant !== defaults.variant || collapsible !== defaults.collapsible

  return { variant, collapsible, isOverridden }
}

const commandPalettePlacementSchema = z.enum(['sidebar', 'header', 'hidden'])

export interface HeaderChromeOverride {
  readonly commandPalettePlacement?: CommandPalettePlacement
  readonly baseCommandPalettePlacement?: CommandPalettePlacement
}

export const headerChromePreference = definePreference<HeaderChromeOverride>({
  namespace: 'shell.header',
  version: 2,
  schema: z.object({
    commandPalettePlacement: commandPalettePlacementSchema.optional(),
    baseCommandPalettePlacement: commandPalettePlacementSchema.optional(),
  }),
  defaultValue: {},
  migrate: (oldVersion, oldValue) => {
    if (oldVersion === 1 && typeof oldValue === 'object' && oldValue !== null) {
      const legacy = oldValue as {
        showCommandPaletteButton?: unknown
        baseShowCommandPaletteButton?: unknown
      }
      if (typeof legacy.showCommandPaletteButton === 'boolean') {
        const commandPalettePlacement: CommandPalettePlacement =
          legacy.showCommandPaletteButton ? 'sidebar' : 'hidden'
        const baseCommandPalettePlacement: CommandPalettePlacement | undefined =
          typeof legacy.baseShowCommandPaletteButton === 'boolean'
            ? legacy.baseShowCommandPaletteButton
              ? 'sidebar'
              : 'hidden'
            : undefined
        return {
          commandPalettePlacement,
          ...(baseCommandPalettePlacement !== undefined
            ? { baseCommandPalettePlacement }
            : undefined),
        }
      }
    }
    return {}
  },
})

export function resolveEffectiveHeaderChrome(
  override: HeaderChromeOverride,
  defaults: ResolvedHeaderConfig,
): ResolvedHeaderConfig & {
  readonly isCommandPalettePlacementOverridden: boolean
} {
  const validCommandPalettePlacement =
    override.commandPalettePlacement !== undefined &&
    (override.baseCommandPalettePlacement === undefined ||
      override.baseCommandPalettePlacement === defaults.commandPalettePlacement)
      ? override.commandPalettePlacement
      : undefined

  const commandPalettePlacement =
    validCommandPalettePlacement ?? defaults.commandPalettePlacement
  const isCommandPalettePlacementOverridden =
    commandPalettePlacement !== defaults.commandPalettePlacement

  return {
    showBreadcrumbs: defaults.showBreadcrumbs,
    commandPalettePlacement,
    isCommandPalettePlacementOverridden,
  }
}

export const sidebarSwitcherPreference = definePreference({
  namespace: 'shell.sidebar.switcher',
  version: 1,
  schema: z.object({
    activeId: z.string().optional(),
  }),
  defaultValue: {},
})

export interface GlassBackdropOverride {
  readonly backdrop?: string
  readonly baseBackdrop?: string
}

export const glassBackdropPreference = definePreference<GlassBackdropOverride>({
  namespace: 'shell.glass.backdrop',
  version: 1,
  schema: z.object({
    backdrop: z.string().optional(),
    baseBackdrop: z.string().optional(),
  }),
  defaultValue: {},
})

export function resolveEffectiveGlassBackdrop(
  override: GlassBackdropOverride,
  defaultBackdrop: string,
  validIds: readonly string[],
): { readonly backdrop: string; readonly isOverridden: boolean } {
  const validSet = new Set(validIds)
  const validOverride =
    override.backdrop !== undefined &&
    validSet.has(override.backdrop) &&
    (override.baseBackdrop === undefined ||
      override.baseBackdrop === defaultBackdrop)
      ? override.backdrop
      : undefined

  const backdrop = validOverride ?? defaultBackdrop
  return {
    backdrop,
    isOverridden: backdrop !== defaultBackdrop,
  }
}
