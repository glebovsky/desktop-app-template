import { useSyncExternalStore } from 'react'

import { useAppServices } from '../providers'

export function useCommands() {
  const { commands } = useAppServices()

  const items = useSyncExternalStore(
    commands.subscribe.bind(commands),
    commands.getAll.bind(commands),
    commands.getAll.bind(commands),
  )

  return {
    commands: items,
    search: commands.search.bind(commands),
    execute: commands.execute.bind(commands),
    register: commands.register.bind(commands),
    registerMany: commands.registerMany.bind(commands),
  }
}
