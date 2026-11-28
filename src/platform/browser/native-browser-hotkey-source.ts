import type {
  HotkeyModifier,
  HotkeyPress,
  HotkeySource,
} from '@app/services/hotkey-service'

interface NativeBrowserHotkeyDocument {
  addEventListener(
    type: 'keydown',
    listener: (event: KeyboardEvent) => void,
  ): void
  removeEventListener(
    type: 'keydown',
    listener: (event: KeyboardEvent) => void,
  ): void
}

export interface NativeBrowserHotkeyEnvironment {
  readonly document: NativeBrowserHotkeyDocument
}

function defaultNativeBrowserHotkeyEnvironment(): NativeBrowserHotkeyEnvironment {
  return { document: globalThis.document }
}

function modifiersFor(event: KeyboardEvent): ReadonlySet<HotkeyModifier> {
  const modifiers = new Set<HotkeyModifier>()
  if (event.metaKey || event.ctrlKey) modifiers.add('primary')
  if (event.altKey) modifiers.add('alt')
  if (event.shiftKey) modifiers.add('shift')
  return modifiers
}

function toHotkeyPress(event: KeyboardEvent): HotkeyPress {
  return {
    key: event.key,
    modifiers: modifiersFor(event),
    preventDefault: () => event.preventDefault(),
  }
}

export function createNativeBrowserHotkeySource(
  environment: NativeBrowserHotkeyEnvironment = defaultNativeBrowserHotkeyEnvironment(),
): HotkeySource {
  return {
    subscribe(listener) {
      const onKeyDown = (event: KeyboardEvent) => {
        if (!event.repeat) listener(toHotkeyPress(event))
      }

      environment.document.addEventListener('keydown', onKeyDown)
      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        environment.document.removeEventListener('keydown', onKeyDown)
      }
    },
  }
}
