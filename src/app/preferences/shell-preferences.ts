import type {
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

export const sidebarSwitcherPreference = definePreference({
  namespace: 'shell.sidebar.switcher',
  version: 1,
  schema: z.object({
    activeId: z.string().optional(),
  }),
  defaultValue: {},
})
