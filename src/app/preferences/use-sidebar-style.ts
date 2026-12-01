import {
  resolveSidebarStyle,
  type SidebarCollapsible,
  type SidebarConfig,
  type SidebarVariant,
} from '@app/modules/define-module'
import { useCallback } from 'react'

import {
  resolveEffectiveSidebarStyle,
  sidebarStylePreference,
} from './shell-preferences'
import { usePreference } from './use-preference'

export function useSidebarStyle(sidebarConfig?: SidebarConfig) {
  const defaults = resolveSidebarStyle(sidebarConfig)
  const defaultVariant = defaults.variant
  const defaultCollapsible = defaults.collapsible
  const [stored, setStored, reset] = usePreference(sidebarStylePreference)
  const effective = resolveEffectiveSidebarStyle(stored, defaults)

  const setVariant = useCallback(
    (variant: SidebarVariant) => {
      const baseline = {
        variant: defaultVariant,
        collapsible: defaultCollapsible,
      }
      setStored((current) => {
        const currentEffective = resolveEffectiveSidebarStyle(current, baseline)
        return {
          variant: variant === defaultVariant ? undefined : variant,
          collapsible:
            currentEffective.collapsible === defaultCollapsible
              ? undefined
              : currentEffective.collapsible,
          baseVariant: defaultVariant,
          baseCollapsible: defaultCollapsible,
        }
      })
    },
    [defaultCollapsible, defaultVariant, setStored],
  )

  const setCollapsible = useCallback(
    (collapsible: SidebarCollapsible) => {
      const baseline = {
        variant: defaultVariant,
        collapsible: defaultCollapsible,
      }
      setStored((current) => {
        const currentEffective = resolveEffectiveSidebarStyle(current, baseline)
        return {
          variant:
            currentEffective.variant === defaultVariant
              ? undefined
              : currentEffective.variant,
          collapsible:
            collapsible === defaultCollapsible ? undefined : collapsible,
          baseVariant: defaultVariant,
          baseCollapsible: defaultCollapsible,
        }
      })
    },
    [defaultCollapsible, defaultVariant, setStored],
  )

  return {
    variant: effective.variant,
    collapsible: effective.collapsible,
    isOverridden: effective.isOverridden,
    setVariant,
    setCollapsible,
    reset,
  } as const
}
