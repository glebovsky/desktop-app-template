import type { Hotkey } from './hotkey-service'

export interface CommandItem {
  readonly id: string
  readonly label: string
  readonly group: string
  readonly shortcut?: Hotkey
  readonly keywords?: readonly string[]
  readonly perform: () => void | Promise<void>
}

export interface CommandService {
  register(command: CommandItem): () => void
  registerMany(commands: readonly CommandItem[]): () => void
  getAll(): readonly CommandItem[]
  search(query: string): readonly CommandItem[]
  execute(id: string): Promise<boolean>
  subscribe(listener: () => void): () => void
}

function matchesQuery(command: CommandItem, normalizedQuery: string): boolean {
  if (normalizedQuery.length === 0) return true
  if (command.label.toLowerCase().includes(normalizedQuery)) return true
  if (command.group.toLowerCase().includes(normalizedQuery)) return true
  if (command.id.toLowerCase().includes(normalizedQuery)) return true
  return (
    command.keywords?.some((keyword) =>
      keyword.toLowerCase().includes(normalizedQuery),
    ) ?? false
  )
}

export function createCommandService(): CommandService {
  const registry = new Map<string, CommandItem>()
  const subscribers = new Set<() => void>()
  let snapshot: readonly CommandItem[] = []

  const refreshSnapshot = () => {
    snapshot = Array.from(registry.values())
    for (const listener of subscribers) listener()
  }

  return {
    register(command) {
      registry.set(command.id, command)
      refreshSnapshot()
      let registered = true
      return () => {
        if (!registered) return
        registered = false
        if (registry.get(command.id) === command) {
          registry.delete(command.id)
          refreshSnapshot()
        }
      }
    },
    registerMany(commands) {
      for (const command of commands) {
        registry.set(command.id, command)
      }
      refreshSnapshot()
      let registered = true
      return () => {
        if (!registered) return
        registered = false
        let changed = false
        for (const command of commands) {
          if (registry.get(command.id) === command) {
            registry.delete(command.id)
            changed = true
          }
        }
        if (changed) refreshSnapshot()
      }
    },
    getAll() {
      return snapshot
    },
    search(query) {
      const normalized = query.trim().toLowerCase()
      if (normalized.length === 0) return snapshot
      return snapshot.filter((command) => matchesQuery(command, normalized))
    },
    async execute(id) {
      const command = registry.get(id)
      if (!command) return false
      await command.perform()
      return true
    },
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
}
