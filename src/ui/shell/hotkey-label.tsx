import type { Hotkey } from '@app/services/hotkey-service'
import { CommandIcon, OptionIcon } from 'lucide-react'

interface HotkeyLabelProps {
  readonly hotkey: Hotkey
  readonly isMacOS: boolean
}

export function HotkeyLabel({ hotkey, isMacOS }: HotkeyLabelProps) {
  const modifiers = new Set(hotkey.modifiers ?? [])
  const keyLabel =
    hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key

  if (isMacOS) {
    return (
      <>
        {modifiers.has('primary') ? (
          <>
            <CommandIcon
              className="size-[1em]! shrink-0 -translate-y-[0.5px]"
              aria-hidden="true"
            />
            <span className="sr-only">⌘</span>
          </>
        ) : null}
        {modifiers.has('alt') ? (
          <>
            <OptionIcon
              className="size-[1em]! shrink-0 -translate-y-[0.5px]"
              aria-hidden="true"
            />
            <span className="sr-only">⌥</span>
          </>
        ) : null}
        {modifiers.has('shift') ? (
          <span className="[text-box:trim-both_cap_alphabetic]">⇧</span>
        ) : null}
        <span className="[text-box:trim-both_cap_alphabetic]">{keyLabel}</span>
      </>
    )
  }

  const parts: string[] = []
  if (modifiers.has('primary')) parts.push('Ctrl')
  if (modifiers.has('alt')) parts.push('Alt')
  if (modifiers.has('shift')) parts.push('Shift')
  parts.push(keyLabel)

  return (
    <span className="[text-box:trim-both_cap_alphabetic]">
      {parts.join(' + ')}
    </span>
  )
}
