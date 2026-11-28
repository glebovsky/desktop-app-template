import { useCommands } from '@app/commands/use-commands'
import type { CommandItem } from '@app/services/command-service'
import { formatHotkey } from '@app/services/hotkey-service'
import { cn } from '@ui/lib/utils'
import { SearchIcon } from 'lucide-react'
import {
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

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
  const { commands, search, execute } = useCommands()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const titleId = useId()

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
      return
    }
    inputRef.current?.focus()
  }, [open])

  if (!open) return null

  const clampedIndex =
    flatCommands.length === 0
      ? -1
      : Math.min(activeIndex, flatCommands.length - 1)

  const runCommand = (command: CommandItem) => {
    onOpenChange(false)
    void execute(command.id)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onOpenChange(false)
      return
    }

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
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[15vh]"
      data-testid="command-palette-backdrop"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close command palette"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
        data-testid="command-palette"
      >
        <h2 id={titleId} className="sr-only">
          Command palette
        </h2>
        <div className="flex items-center gap-2 border-b px-3 py-2.5">
          <SearchIcon
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            placeholder="Type a command or search..."
            aria-label="Search commands"
            aria-controls={listId}
            aria-autocomplete="list"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label="Available commands"
          className="max-h-80 overflow-y-auto p-1.5"
        >
          {grouped.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No matching commands.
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

                  return (
                    <button
                      key={command.id}
                      type="button"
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
                        <kbd className="shrink-0 rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {formatHotkey(command.shortcut, isMacOS)}
                        </kbd>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
