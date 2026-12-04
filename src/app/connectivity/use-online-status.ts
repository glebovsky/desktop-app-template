import { useCallback, useSyncExternalStore } from 'react'

import { useAppServices } from '../providers'

export function useOnlineStatus(): boolean {
  const { connectivity } = useAppServices()
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      connectivity.subscribe(() => {
        onStoreChange()
      }),
    [connectivity],
  )
  const getSnapshot = useCallback(() => connectivity.isOnline(), [connectivity])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
