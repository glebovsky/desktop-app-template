import { useShellLabels } from '@app/config/shell-labels-context'
import type { ModuleShortcutDefinition } from '@app/modules/define-module'
import { formatHotkey } from '@app/services/hotkey-service'
import { Button } from '@ui/primitives/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui/primitives/dialog'
import { XIcon } from 'lucide-react'
import { useMemo, useRef } from 'react'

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
  const labels = useShellLabels()
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  const grouped = useMemo(() => {
    const groups = new Map<string, ModuleShortcutDefinition[]>()
    for (const shortcut of shortcuts) {
      const groupName = shortcut.group ?? labels.shortcutSheet.defaultGroup
      const existing = groups.get(groupName)
      if (existing) {
        existing.push(shortcut)
      } else {
        groups.set(groupName, [shortcut])
      }
    }
    return Array.from(groups.entries())
  }, [labels.shortcutSheet.defaultGroup, shortcuts])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        initialFocus={closeButtonRef}
        className="max-w-md"
        data-testid="shortcut-sheet"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <DialogTitle className="text-sm font-semibold">
            {labels.shortcutSheet.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {labels.shortcutSheet.description}
          </DialogDescription>
          <DialogClose
            render={
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="icon-sm"
                aria-label={labels.shortcutSheet.closeAriaLabel}
              />
            }
          >
            <XIcon className="size-4" aria-hidden="true" />
          </DialogClose>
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
      </DialogContent>
    </Dialog>
  )
}
