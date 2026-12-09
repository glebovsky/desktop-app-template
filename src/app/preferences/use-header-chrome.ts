import {
  type CommandPalettePlacement,
  resolveHeaderConfig,
  type ShellHeaderConfig,
} from '@app/modules/define-module'
import { useCallback } from 'react'

import {
  headerChromePreference,
  resolveEffectiveHeaderChrome,
} from './shell-preferences'
import { usePreference } from './use-preference'

export function useHeaderChrome(headerConfig?: ShellHeaderConfig) {
  const defaults = resolveHeaderConfig(headerConfig)
  const defaultCommandPalettePlacement = defaults.commandPalettePlacement
  const [stored, setStored, reset] = usePreference(headerChromePreference)
  const effective = resolveEffectiveHeaderChrome(stored, defaults)

  const setCommandPalettePlacement = useCallback(
    (placement: CommandPalettePlacement) => {
      setStored(() => ({
        commandPalettePlacement:
          placement === defaultCommandPalettePlacement ? undefined : placement,
        baseCommandPalettePlacement: defaultCommandPalettePlacement,
      }))
    },
    [defaultCommandPalettePlacement, setStored],
  )

  return {
    showBreadcrumbs: effective.showBreadcrumbs,
    commandPalettePlacement: effective.commandPalettePlacement,
    isCommandPalettePlacementOverridden:
      effective.isCommandPalettePlacementOverridden,
    setCommandPalettePlacement,
    reset,
  } as const
}
