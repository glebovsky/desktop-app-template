import { useCommands } from '@app/commands/use-commands'
import { useShellLabels } from '@app/config/shell-labels-context'
import type { CommandItem } from '@app/services/command-service'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui/primitives/dialog'
import { Kbd, kbdVariants } from '@ui/primitives/kbd'
import { SearchIcon } from 'lucide-react'
import {
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

import { HotkeyLabel } from './hotkey-label'

interface CommandPaletteProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly isMacOS: boolean
}

export function CommandPalette({
  open,
  onOpenChange,
  isMacOS,
}: CommandPaletteProps) {
  const labels = useShellLabels()
  const { commands, search, execute } = useCommands()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const filtered = useMemo(() => {
    void commands
    return search(query)
  }, [commands, query, search])

  const grouped = useMemo(() => {
    const groups = new Map<string, CommandItem[]>()
    for (const command of filtered) {
      const existing = groups.get(command.group)
      if (existing) {
        existing.push(command)
      } else {
        groups.set(command.group, [command])
      }
    }
    return Array.from(groups.entries())
  }, [filtered])

  const flatCommands = useMemo(
    () => grouped.flatMap(([, items]) => items),
    [grouped],
  )

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  const clampedIndex =
    flatCommands.length === 0
      ? -1
      : Math.min(activeIndex, flatCommands.length - 1)
  const activeOptionId =
    clampedIndex >= 0 ? `${listId}-option-${clampedIndex}` : undefined

  const runCommand = (command: CommandItem) => {
    onOpenChange(false)
    void execute(command.id)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (flatCommands.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => (current + 1) % flatCommands.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex(
        (current) => (current - 1 + flatCommands.length) % flatCommands.length,
      )
      return
    }

    if (event.key === 'Enter' && clampedIndex >= 0) {
      event.preventDefault()
      const selected = flatCommands[clampedIndex]
      if (selected) runCommand(selected)
    }
  }

  let runningIndex = 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        initialFocus={inputRef}
        className="top-[15vh] max-w-lg translate-y-0"
        data-testid="command-palette"
      >
        <DialogTitle className="sr-only">
          {labels.commandPalette.title}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {labels.commandPalette.description}
        </DialogDescription>

        <div className="flex items-center gap-2 border-b px-3 py-2.5">
          <SearchIcon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            value={query}
            onKeyDown={handleKeyDown}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            placeholder={labels.commandPalette.searchPlaceholder}
            aria-label={labels.commandPalette.searchAriaLabel}
            className="w-full bg-transparent text-base md:text-sm outline-none placeholder:text-muted-foreground"
          />
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={labels.commandPalette.closeAriaLabel}
                className={cn(
                  kbdVariants(),
                  'pointer-events-auto h-auto cursor-pointer hover:text-foreground',
                )}
              />
            }
          >
            <span className="[text-box:trim-both_cap_alphabetic]">
              {labels.commandPalette.closeKeyHint}
            </span>
          </DialogClose>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label={labels.commandPalette.listAriaLabel}
          className="max-h-80 overflow-y-auto p-1.5"
        >
          {grouped.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {labels.commandPalette.empty}
            </p>
          ) : (
            grouped.map(([group, items]) => (
              <div key={group} className="mb-1 last:mb-0">
                <div className="px-2.5 py-1.5 text-xs font-medium text-muted-foreground">
                  {group}
                </div>
                {items.map((command) => {
                  const itemIndex = runningIndex++
                  const isActive = itemIndex === clampedIndex
                  const optionId = `${listId}-option-${itemIndex}`

                  return (
                    <button
                      key={command.id}
                      id={optionId}
                      type="button"
                      tabIndex={-1}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(itemIndex)}
                      onClick={() => runCommand(command)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                        isActive
                          ? 'bg-accent text-accent-foreground'
                          : 'text-popover-foreground hover:bg-accent/60',
                      )}
                    >
                      <span className="truncate">{command.label}</span>
                      {command.shortcut ? (
                        <Kbd>
                          <HotkeyLabel
                            hotkey={command.shortcut}
                            isMacOS={isMacOS}
                          />
                        </Kbd>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
