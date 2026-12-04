import {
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
  const defaultShowCommandPaletteButton = defaults.showCommandPaletteButton
  const [stored, setStored, reset] = usePreference(headerChromePreference)
  const effective = resolveEffectiveHeaderChrome(stored, defaults)

  const setShowCommandPaletteButton = useCallback(
    (show: boolean) => {
      setStored(() => ({
        showCommandPaletteButton:
          show === defaultShowCommandPaletteButton ? undefined : show,
        baseShowCommandPaletteButton: defaultShowCommandPaletteButton,
      }))
    },
    [defaultShowCommandPaletteButton, setStored],
  )

  return {
    showBreadcrumbs: effective.showBreadcrumbs,
    showCommandPaletteButton: effective.showCommandPaletteButton,
    isCommandPaletteButtonOverridden:
      effective.isCommandPaletteButtonOverridden,
    setShowCommandPaletteButton,
    reset,
  } as const
}
