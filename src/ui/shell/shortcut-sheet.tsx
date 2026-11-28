import type { ModuleShortcutDefinition } from '@app/modules/define-module'
import { formatHotkey } from '@app/services/hotkey-service'
import { Button } from '@ui/primitives/button'
import { XIcon } from 'lucide-react'
import { type KeyboardEvent, useEffect, useId, useMemo, useRef } from 'react'

interface ShortcutSheetProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly shortcuts: readonly ModuleShortcutDefinition[]
  readonly isMacOS: boolean
}

export function ShortcutSheet({
  open,
  onOpenChange,
  shortcuts,
  isMacOS,
}: ShortcutSheetProps) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  const grouped = useMemo(() => {
    const groups = new Map<string, ModuleShortcutDefinition[]>()
    for (const shortcut of shortcuts) {
      const groupName = shortcut.group ?? 'General'
      const existing = groups.get(groupName)
      if (existing) {
        existing.push(shortcut)
      } else {
        groups.set(groupName, [shortcut])
      }
    }
    return Array.from(groups.entries())
  }, [shortcuts])

  useEffect(() => {
    if (open) {
      closeButtonRef.current?.focus()
    }
  }, [open])

  if (!open) return null

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onOpenChange(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      data-testid="shortcut-sheet-backdrop"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close keyboard shortcuts"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
        data-testid="shortcut-sheet"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 id={titleId} className="text-sm font-semibold">
            Keyboard shortcuts
          </h2>
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon-sm"
            aria-label="Close keyboard shortcuts"
            onClick={() => onOpenChange(false)}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="grid max-h-[60vh] gap-4 overflow-y-auto p-4">
          {grouped.map(([group, items]) => (
            <div key={group} className="grid gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">
                {group}
              </h3>
              <ul className="grid gap-1.5">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm"
                  >
                    <span>{item.label}</span>
                    <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {formatHotkey(item.hotkey, isMacOS)}
                    </kbd>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
