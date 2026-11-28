import { useSyncExternalStore } from 'react'

import { useAppServices } from '../providers'

export function useTheme() {
  const theme = useAppServices().theme
  const snapshot = useSyncExternalStore(
    theme.subscribe.bind(theme),
    theme.getSnapshot.bind(theme),
    theme.getSnapshot.bind(theme),
  )

  return {
    ...snapshot,
    setPalette: theme.setPalette.bind(theme),
    setPreference: theme.setPreference.bind(theme),
  }
}
