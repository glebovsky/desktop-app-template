import { useCallback, useSyncExternalStore } from 'react'

import { useAppServices } from '../providers'
import type { CheckForUpdatesOptions } from '../services/update-service'

export function useUpdates() {
  const updates = useAppServices().updates
  const subscribe = useCallback(
    (listener: () => void) => updates.subscribe(listener),
    [updates],
  )
  const getSnapshot = useCallback(() => updates.getState(), [updates])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const checkForUpdates = useCallback(
    (options?: CheckForUpdatesOptions) => updates.checkForUpdates(options),
    [updates],
  )
  const applyUpdate = useCallback(() => updates.applyUpdate(), [updates])
  const dismiss = useCallback(() => updates.dismiss(), [updates])

  return {
    state,
    capabilities: updates.capabilities,
    checkForUpdates,
    applyUpdate,
    dismiss,
  }
}
