import { useEffect } from 'react'

import { useAppServices } from '../providers'
import type { Hotkey, HotkeyHandler } from '../services/hotkey-service'

export function useHotkey(hotkey: Hotkey, handler: HotkeyHandler): void {
  const { hotkeys } = useAppServices()

  useEffect(() => hotkeys.bind(hotkey, handler), [handler, hotkey, hotkeys])
}
