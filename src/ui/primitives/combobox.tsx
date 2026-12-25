import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@ui/primitives/input-group'
import { CheckIcon, ChevronDownIcon, XIcon } from 'lucide-react'
import * as React from 'react'

interface ComboboxBehaviorContextValue {
  readonly disabled: boolean
  readonly readOnly: boolean
}

const ComboboxBehaviorContext =
  React.createContext<ComboboxBehaviorContextValue>({
    disabled: false,
    readOnly: false,
  })

function Combobox<
  Value,
  Multiple extends boolean | undefined = false,
  Item = Value,
>({
  disabled = false,
  readOnly = false,
  ...props
}: ComboboxPrimitive.Root.Props<Value, Multiple, Item>) {
  const behavior = React.useMemo(
    () => ({ disabled, readOnly }),
    [disabled, readOnly],
  )

  return (
    <ComboboxBehaviorContext.Provider value={behavior}>
      <ComboboxPrimitive.Root
        disabled={disabled}
        readOnly={readOnly}
        {...props}
      />
    </ComboboxBehaviorContext.Provider>
  )
}

function ComboboxValue({ ...props }: ComboboxPrimitive.Value.Props) {
  return <ComboboxPrimitive.Value data-slot="combobox-value" {...props} />
}

function ComboboxTrigger({
  className,
  children,
  ...props
}: ComboboxPrimitive.Trigger.Props) {
  return (
    <ComboboxPrimitive.Trigger
      data-slot="combobox-trigger"
      className={cn("[&_svg:not([class*='size-'])]:size-4", className)}
      {...props}
    >
      {children}
      <ChevronDownIcon
        className="pointer-events-none size-4 text-muted-foreground"
        aria-hidden="true"
      />
    </ComboboxPrimitive.Trigger>
  )
}

function ComboboxClear({
  className,
  disabled,
  tabIndex,
  'aria-label': ariaLabel,
  'aria-disabled': ariaDisabled,
  ...props
}: ComboboxPrimitive.Clear.Props) {
  const { disabled: rootDisabled, readOnly: rootReadOnly } = React.useContext(
    ComboboxBehaviorContext,
  )
  const resolvedAriaLabel =
    ariaLabel ?? (props['aria-labelledby'] ? undefined : 'Clear selection')
  const isDisabled = Boolean(disabled || rootDisabled)

  return (
    <ComboboxPrimitive.Clear
      data-slot="combobox-clear"
      aria-label={resolvedAriaLabel}
      aria-disabled={
        ariaDisabled ?? (!isDisabled && rootReadOnly ? true : undefined)
      }
      disabled={disabled}
      tabIndex={tabIndex ?? (isDisabled || rootReadOnly ? -1 : 0)}
      render={(renderProps, state) => (
        <InputGroupButton
          variant="ghost"
          size="icon-xs"
          {...renderProps}
          aria-disabled={
            ariaDisabled ??
            (!state.disabled && rootReadOnly
              ? true
              : renderProps['aria-disabled'])
          }
          tabIndex={tabIndex ?? (state.disabled || rootReadOnly ? -1 : 0)}
        />
      )}
      className={cn(
        'aria-disabled:pointer-events-none aria-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <XIcon className="pointer-events-none" aria-hidden="true" />
    </ComboboxPrimitive.Clear>
  )
}

function ComboboxInput({
  className,
  children,
  disabled = false,
  showTrigger = true,
  showClear = false,
  triggerLabel = 'Toggle options',
  clearLabel = 'Clear selection',
  ...props
}: ComboboxPrimitive.Input.Props & {
  showTrigger?: boolean
  showClear?: boolean
  triggerLabel?: string
  clearLabel?: string
}) {
  const { disabled: rootDisabled, readOnly: rootReadOnly } = React.useContext(
    ComboboxBehaviorContext,
  )
  const isDisabled = disabled || rootDisabled

  return (
    <InputGroup className={cn('w-auto', className)}>
      <ComboboxPrimitive.Input
        render={<InputGroupInput disabled={isDisabled} />}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        {showTrigger ? (
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            aria-label={triggerLabel}
            render={<ComboboxTrigger />}
            data-slot="input-group-button"
            className="group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent"
            disabled={isDisabled}
          />
        ) : null}
        {showClear && !rootReadOnly ? (
          <ComboboxClear disabled={isDisabled} aria-label={clearLabel} />
        ) : null}
      </InputGroupAddon>
      {children}
    </InputGroup>
  )
}

function ComboboxContent({
  className,
  side = 'bottom',
  sideOffset = 6,
  align = 'start',
  alignOffset = 0,
  anchor,
  ...props
}: ComboboxPrimitive.Popup.Props &
  Pick<
    ComboboxPrimitive.Positioner.Props,
    'side' | 'align' | 'sideOffset' | 'alignOffset' | 'anchor'
  >) {
  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50"
      >
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          data-chips={Boolean(anchor)}
          className={cn(
            'group/combobox-content relative max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-[calc(var(--anchor-width)+--spacing(7))] origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-[chips=true]:min-w-(--anchor-width) data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:border-input/30 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:shadow-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            className,
          )}
          {...props}
        />
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  )
}

function ComboboxList({ className, ...props }: ComboboxPrimitive.List.Props) {
  return (
    <ComboboxPrimitive.List
      data-slot="combobox-list"
      className={cn(
        'no-scrollbar max-h-[min(calc(--spacing(72)---spacing(9)),calc(var(--available-height)---spacing(9)))] scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:p-0',
        className,
      )}
      {...props}
    />
  )
}

function ComboboxItem({
  className,
  children,
  ...props
}: ComboboxPrimitive.Item.Props) {
  return (
    <ComboboxPrimitive.Item
      data-slot="combobox-item"
      className={cn(
        "relative flex w-full cursor-default items-center gap-2 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {children}
      <ComboboxPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center" />
        }
      >
        <CheckIcon className="pointer-events-none" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  )
}

function ComboboxGroup({ className, ...props }: ComboboxPrimitive.Group.Props) {
  return (
    <ComboboxPrimitive.Group
      data-slot="combobox-group"
      className={cn(className)}
      {...props}
    />
  )
}

function ComboboxLabel({
  className,
  ...props
}: ComboboxPrimitive.GroupLabel.Props) {
  return (
    <ComboboxPrimitive.GroupLabel
      data-slot="combobox-label"
      className={cn('px-2 py-1.5 text-xs text-muted-foreground', className)}
      {...props}
    />
  )
}

function ComboboxCollection({ ...props }: ComboboxPrimitive.Collection.Props) {
  return (
    <ComboboxPrimitive.Collection data-slot="combobox-collection" {...props} />
  )
}

function ComboboxEmpty({ className, ...props }: ComboboxPrimitive.Empty.Props) {
  return (
    <ComboboxPrimitive.Empty
      data-slot="combobox-empty"
      className={cn(
        'hidden w-full justify-center py-2 text-center text-sm text-muted-foreground group-data-empty/combobox-content:flex',
        className,
      )}
      {...props}
    />
  )
}

function ComboboxSeparator({
  className,
  ...props
}: ComboboxPrimitive.Separator.Props) {
  return (
    <ComboboxPrimitive.Separator
      data-slot="combobox-separator"
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  )
}

function ComboboxChips({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof ComboboxPrimitive.Chips> &
  ComboboxPrimitive.Chips.Props) {
  return (
    <ComboboxPrimitive.Chips
      data-slot="combobox-chips"
      className={cn(
        'flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input bg-transparent bg-clip-padding px-2.5 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 has-data-[slot=combobox-chip]:px-1 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40',
        className,
      )}
      {...props}
    />
  )
}

function ComboboxChip({
  className,
  children,
  showRemove = true,
  ...props
}: ComboboxPrimitive.Chip.Props & {
  showRemove?: boolean
}) {
  return (
    <ComboboxPrimitive.Chip
      data-slot="combobox-chip"
      className={cn(
        'flex h-[calc(--spacing(5.25))] w-fit items-center justify-center gap-1 rounded-sm bg-muted px-1.5 text-xs font-medium whitespace-nowrap text-foreground has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50 has-data-[slot=combobox-chip-remove]:pr-0',
        className,
      )}
      {...props}
    >
      {children}
      {showRemove ? (
        <ComboboxPrimitive.ChipRemove
          render={<Button variant="ghost" size="icon-xs" />}
          className="-ml-1 opacity-50 hover:opacity-100"
          data-slot="combobox-chip-remove"
        >
          <XIcon className="pointer-events-none" />
        </ComboboxPrimitive.ChipRemove>
      ) : null}
    </ComboboxPrimitive.Chip>
  )
}

function ComboboxChipsInput({
  className,
  ...props
}: ComboboxPrimitive.Input.Props) {
  return (
    <ComboboxPrimitive.Input
      data-slot="combobox-chip-input"
      className={cn('min-w-16 flex-1 outline-none', className)}
      {...props}
    />
  )
}

function useComboboxAnchor() {
  return React.useRef<HTMLDivElement | null>(null)
}

export interface SearchableSelectOption {
  readonly value: string
  readonly label: string
  readonly description?: string
  readonly keywords?: readonly string[]
  readonly disabled?: boolean
}

export interface SearchableSelectProps {
  readonly options: readonly SearchableSelectOption[]
  readonly value?: string | null
  readonly onValueChange: (value: string) => void
  readonly onBlur?: () => void
  readonly placeholder?: string
  readonly emptyText?: string
  readonly clearable?: boolean
  readonly triggerLabel?: string
  readonly clearLabel?: string
  readonly disabled?: boolean
  readonly id?: string
  readonly name?: string
  readonly className?: string
  readonly contentClassName?: string
  readonly renderOption?: (option: SearchableSelectOption) => React.ReactNode
  readonly 'aria-label'?: string
  readonly 'aria-labelledby'?: string
  readonly 'aria-describedby'?: string
  readonly 'aria-invalid'?: React.AriaAttributes['aria-invalid']
  readonly 'data-testid'?: string
}

/**
 * Searchable single-select dropdown built on `Combobox` for lists that exceed
 * what a plain `Select` handles comfortably (for example > 8 items).
 */
function SearchableSelect({
  options,
  value,
  onValueChange,
  onBlur,
  placeholder = 'Select an option…',
  emptyText = 'No matching options.',
  clearable = false,
  triggerLabel,
  clearLabel,
  disabled = false,
  id,
  name,
  className,
  contentClassName,
  renderOption,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'data-testid': dataTestId,
}: SearchableSelectProps) {
  const selectedOption = React.useMemo(
    () =>
      value !== null && value !== undefined
        ? (options.find((option) => option.value === value) ?? null)
        : null,
    [options, value],
  )

  const filterOption = React.useCallback(
    (item: SearchableSelectOption, query: string): boolean => {
      const normalized = query.trim().toLowerCase()
      if (!normalized) return true
      if (item.label.toLowerCase().includes(normalized)) return true
      if (item.description?.toLowerCase().includes(normalized)) return true
      if (
        item.keywords?.some((keyword) =>
          keyword.toLowerCase().includes(normalized),
        )
      ) {
        return true
      }
      return false
    },
    [],
  )

  return (
    <Combobox
      items={options}
      value={selectedOption}
      disabled={disabled}
      name={name}
      filter={filterOption}
      itemToStringLabel={(option) => option.label}
      itemToStringValue={(option) => option.value}
      isItemEqualToValue={(a, b) => a.value === b.value}
      onValueChange={(next) => {
        onValueChange(next ? next.value : '')
      }}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        disabled={disabled}
        showTrigger
        showClear={clearable && selectedOption !== null}
        triggerLabel={triggerLabel}
        clearLabel={clearLabel}
        className={cn('w-full', className)}
        onBlur={onBlur}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        data-testid={dataTestId}
      />
      <ComboboxContent className={contentClassName}>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(option: SearchableSelectOption) => (
            <ComboboxItem
              key={option.value}
              value={option}
              disabled={option.disabled}
            >
              {renderOption ? (
                renderOption(option)
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="truncate">{option.label}</div>
                  {option.description ? (
                    <div className="truncate text-xs text-muted-foreground">
                      {option.description}
                    </div>
                  ) : null}
                </div>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

export {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxClear,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
  SearchableSelect,
  useComboboxAnchor,
}
