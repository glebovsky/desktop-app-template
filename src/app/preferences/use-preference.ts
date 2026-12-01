import { useCallback, useSyncExternalStore } from 'react'

import { useAppServices } from '../providers'
import type { PreferenceDefinition } from '../services/preferences-service'

export function usePreference<T>(definition: PreferenceDefinition<T>) {
  const { preferences } = useAppServices()

  const value = useSyncExternalStore(
    useCallback(
      (listener: () => void) => preferences.subscribe(definition, listener),
      [definition, preferences],
    ),
    useCallback(
      () => preferences.get(definition),
      [definition, preferences],
    ),
    useCallback(
      () => preferences.get(definition),
      [definition, preferences],
    ),
  )

  const setValue = useCallback(
    (next: T | ((current: T) => T)) => {
      if (typeof next === 'function') {
        preferences.update(definition, next as (current: T) => T)
      } else {
        preferences.set(definition, next)
      }
    },
    [definition, preferences],
  )

  const resetValue = useCallback(() => {
    preferences.reset(definition)
  }, [definition, preferences])

  return [value, setValue, resetValue] as const
}
