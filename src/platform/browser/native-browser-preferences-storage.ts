import {
  createMemoryPreferencesStorage,
  type PreferencesStorage,
} from '@app/services/preferences-service'

export function createNativeBrowserPreferencesStorage(): PreferencesStorage {
  try {
    const storage = window.localStorage
    return {
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => storage.setItem(key, value),
      removeItem: (key) => storage.removeItem(key),
    }
  } catch {
    return createMemoryPreferencesStorage()
  }
}
