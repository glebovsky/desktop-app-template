import { z } from 'zod'

export interface PreferencesStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface PreferenceDefinition<T> {
  readonly namespace: string
  readonly version: number
  readonly schema: z.ZodType<T>
  readonly defaultValue: T
  readonly migrate?: (oldVersion: number, oldValue: unknown) => T
}

export interface PreferencesService {
  get<T>(definition: PreferenceDefinition<T>): T
  set<T>(definition: PreferenceDefinition<T>, value: T): boolean
  update<T>(
    definition: PreferenceDefinition<T>,
    updater: (current: T) => T,
  ): boolean
  reset<T>(definition: PreferenceDefinition<T>): void
  subscribe<T>(
    definition: PreferenceDefinition<T>,
    listener: () => void,
  ): () => void
}

const envelopeSchema = z.object({
  version: z.number().int().nonnegative(),
  data: z.unknown(),
})

export function definePreference<T>(
  definition: PreferenceDefinition<T>,
): PreferenceDefinition<T> {
  return Object.freeze(definition)
}

export function createMemoryPreferencesStorage(): PreferencesStorage {
  const store = new Map<string, string>()
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }
}

export function createPreferencesService(
  storage: PreferencesStorage,
  prefix = 'app.pref',
): PreferencesService {
  const cache = new Map<string, unknown>()
  const subscribers = new Map<string, Set<() => void>>()

  const storageKey = (namespace: string) => `${prefix}.${namespace}`

  const notify = (namespace: string) => {
    const listeners = subscribers.get(namespace)
    if (!listeners) return
    for (const listener of listeners) listener()
  }

  const readFromStorage = <T>(definition: PreferenceDefinition<T>): T => {
    const key = storageKey(definition.namespace)
    let raw: string | null
    try {
      raw = storage.getItem(key)
    } catch {
      return definition.defaultValue
    }
    if (raw === null) return definition.defaultValue

    try {
      const parsed: unknown = JSON.parse(raw)
      const envelopeResult = envelopeSchema.safeParse(parsed)
      if (!envelopeResult.success) return definition.defaultValue

      const { version, data } = envelopeResult.data
      if (version === definition.version) {
        const validated = definition.schema.safeParse(data)
        return validated.success ? validated.data : definition.defaultValue
      }

      if (definition.migrate) {
        const migrated = definition.migrate(version, data)
        const validated = definition.schema.safeParse(migrated)
        if (validated.success) {
          try {
            storage.setItem(
              key,
              JSON.stringify({
                version: definition.version,
                data: validated.data,
              }),
            )
          } catch {}
          return validated.data
        }
      }

      return definition.defaultValue
    } catch {
      return definition.defaultValue
    }
  }

  const get = <T>(definition: PreferenceDefinition<T>): T => {
    if (cache.has(definition.namespace)) {
      return cache.get(definition.namespace) as T
    }
    const value = readFromStorage(definition)
    cache.set(definition.namespace, value)
    return value
  }

  const set = <T>(definition: PreferenceDefinition<T>, value: T): boolean => {
    const validated = definition.schema.safeParse(value)
    if (!validated.success) return false

    cache.set(definition.namespace, validated.data)
    let persisted = false
    try {
      storage.setItem(
        storageKey(definition.namespace),
        JSON.stringify({
          version: definition.version,
          data: validated.data,
        }),
      )
      persisted = true
    } catch {
      persisted = false
    }

    notify(definition.namespace)
    return persisted
  }

  return {
    get,
    set,
    update(definition, updater) {
      const next = updater(get(definition))
      return set(definition, next)
    },
    reset(definition) {
      cache.set(definition.namespace, definition.defaultValue)
      try {
        storage.removeItem(storageKey(definition.namespace))
      } catch {}
      notify(definition.namespace)
    },
    subscribe(definition, listener) {
      let listeners = subscribers.get(definition.namespace)
      if (!listeners) {
        listeners = new Set()
        subscribers.set(definition.namespace, listeners)
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          subscribers.delete(definition.namespace)
        }
      }
    },
  }
}
