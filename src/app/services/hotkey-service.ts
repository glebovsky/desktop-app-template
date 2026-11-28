export type HotkeyModifier = 'primary' | 'alt' | 'shift'

export interface Hotkey {
  readonly key: string
  readonly modifiers?: readonly HotkeyModifier[]
}

export interface HotkeyPress {
  readonly key: string
  readonly modifiers: ReadonlySet<HotkeyModifier>
  preventDefault(): void
}

export type HotkeyHandler = () => void

export interface HotkeySource {
  subscribe(listener: (press: HotkeyPress) => void): () => void
}

export interface HotkeyService {
  bind(hotkey: Hotkey, handler: HotkeyHandler): () => void
}

function signature(hotkey: {
  readonly key: string
  readonly modifiers?: Iterable<HotkeyModifier>
}): string {
  return `${hotkey.key.toLowerCase()}|${[...(hotkey.modifiers ?? [])].sort().join('+')}`
}

export function formatHotkey(hotkey: Hotkey, isMacOS: boolean): string {
  const modifiers = new Set(hotkey.modifiers ?? [])
  const parts: string[] = []

  if (modifiers.has('primary')) parts.push(isMacOS ? '⌘' : 'Ctrl')
  if (modifiers.has('alt')) parts.push(isMacOS ? '⌥' : 'Alt')
  if (modifiers.has('shift')) parts.push(isMacOS ? '⇧' : 'Shift')

  const keyLabel =
    hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key
  parts.push(keyLabel)

  return isMacOS ? parts.join('') : parts.join('+')
}

export function createHotkeyService(source: HotkeySource): HotkeyService {
  const handlersByHotkey = new Map<string, Set<HotkeyHandler>>()
  let unsubscribeSource: (() => void) | undefined

  const dispatch = (press: HotkeyPress) => {
    const handlers = handlersByHotkey.get(signature(press))
    if (!handlers || handlers.size === 0) return

    press.preventDefault()
    for (const handler of handlers) handler()
  }

  return {
    bind(hotkey, handler) {
      const hotkeySignature = signature({
        ...hotkey,
        modifiers: new Set(hotkey.modifiers ?? []),
      })
      const handlers = handlersByHotkey.get(hotkeySignature) ?? new Set()
      handlers.add(handler)
      handlersByHotkey.set(hotkeySignature, handlers)

      if (unsubscribeSource === undefined) {
        unsubscribeSource = source.subscribe(dispatch)
      }

      let bound = true
      return () => {
        if (!bound) return
        bound = false

        handlers.delete(handler)
        if (handlers.size === 0) handlersByHotkey.delete(hotkeySignature)
        if (handlersByHotkey.size !== 0 || unsubscribeSource === undefined) {
          return
        }

        unsubscribeSource()
        unsubscribeSource = undefined
      }
    },
  }
}
