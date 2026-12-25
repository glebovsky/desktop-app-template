import {
  formatDate as formatCalendarDate,
  parseIsoDateLocal,
  toIsoDateString,
} from '@ui/lib/date'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import { Calendar } from '@ui/primitives/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@ui/primitives/popover'
import { CalendarIcon } from 'lucide-react'
import * as React from 'react'
import { dateMatchModifiers, type Matcher } from 'react-day-picker'

const DEFAULT_START_MONTH = new Date(1900, 0, 1)

function getDefaultEndMonth() {
  return new Date(new Date().getFullYear() + 10, 11, 1)
}

function getLocalToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function isOutsideMonthRange(date: Date, startMonth: Date, endMonth: Date) {
  const monthIndex = date.getFullYear() * 12 + date.getMonth()
  const startIndex = startMonth.getFullYear() * 12 + startMonth.getMonth()
  const endIndex = endMonth.getFullYear() * 12 + endMonth.getMonth()
  return monthIndex < startIndex || monthIndex > endIndex
}

export interface DatePickerProps {
  id?: string
  name?: string
  value?: string | null
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  showToday?: boolean
  align?: React.ComponentProps<typeof PopoverContent>['align']
  startMonth?: Date
  endMonth?: Date
  disabledDates?: Matcher | Matcher[]
  formatDate?: (date: Date) => string
  locale?: string
  className?: string
  'aria-invalid'?: React.AriaAttributes['aria-invalid']
  'aria-describedby'?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'data-testid'?: string
}

function DatePicker({
  id,
  name,
  value,
  onChange,
  onBlur,
  placeholder = 'Pick a date',
  disabled = false,
  clearable = true,
  showToday = true,
  align = 'start',
  startMonth = DEFAULT_START_MONTH,
  endMonth,
  disabledDates,
  formatDate,
  locale,
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'data-testid': dataTestId,
}: DatePickerProps) {
  const selectedDate = React.useMemo(() => parseIsoDateLocal(value), [value])
  const defaultEndMonth = React.useMemo(() => getDefaultEndMonth(), [])
  const resolvedEndMonth = endMonth ?? defaultEndMonth

  const [open, setOpen] = React.useState(false)
  const openRef = React.useRef(false)
  const suppressTriggerBlurRef = React.useRef(false)
  const suppressTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  )
  const [visibleMonth, setVisibleMonth] = React.useState<Date>(
    () => selectedDate ?? getLocalToday(),
  )

  const clearSuppressTimer = React.useCallback(() => {
    if (suppressTimerRef.current !== null) {
      clearTimeout(suppressTimerRef.current)
      suppressTimerRef.current = null
    }
  }, [])

  React.useEffect(() => {
    return () => {
      clearSuppressTimer()
    }
  }, [clearSuppressTimer])

  React.useEffect(() => {
    if (disabled && openRef.current) {
      openRef.current = false
      setOpen(false)
    }
  }, [disabled])

  const closeWithBlur = React.useCallback(() => {
    if (!openRef.current) return
    openRef.current = false
    suppressTriggerBlurRef.current = true
    clearSuppressTimer()
    suppressTimerRef.current = setTimeout(() => {
      suppressTriggerBlurRef.current = false
      suppressTimerRef.current = null
    }, 0)
    setOpen(false)
    onBlur?.()
  }, [clearSuppressTimer, onBlur])

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        if (disabled) return
        clearSuppressTimer()
        suppressTriggerBlurRef.current = false
        openRef.current = true
        setVisibleMonth(selectedDate ?? getLocalToday())
        setOpen(true)
        return
      }
      closeWithBlur()
    },
    [clearSuppressTimer, closeWithBlur, disabled, selectedDate],
  )

  const handleTriggerFocus = React.useCallback(() => {
    clearSuppressTimer()
    suppressTriggerBlurRef.current = false
  }, [clearSuppressTimer])

  const handleTriggerBlur = React.useCallback(() => {
    if (openRef.current || suppressTriggerBlurRef.current) return
    onBlur?.()
  }, [onBlur])

  const handleSelect = React.useCallback(
    (day: Date | undefined) => {
      if (!day) {
        if (clearable) {
          onChange('')
        }
        closeWithBlur()
        return
      }
      onChange(toIsoDateString(day))
      closeWithBlur()
    },
    [clearable, closeWithBlur, onChange],
  )

  const today = getLocalToday()
  const isTodayDisabled =
    isOutsideMonthRange(today, startMonth, resolvedEndMonth) ||
    (disabledDates !== undefined && dateMatchModifiers(today, disabledDates))

  const handleToday = React.useCallback(() => {
    const currentToday = getLocalToday()
    if (
      isOutsideMonthRange(currentToday, startMonth, resolvedEndMonth) ||
      (disabledDates !== undefined &&
        dateMatchModifiers(currentToday, disabledDates))
    ) {
      return
    }
    setVisibleMonth(currentToday)
    onChange(toIsoDateString(currentToday))
    closeWithBlur()
  }, [closeWithBlur, disabledDates, onChange, resolvedEndMonth, startMonth])

  const handleClear = React.useCallback(() => {
    onChange('')
    closeWithBlur()
  }, [closeWithBlur, onChange])

  const displayValue = selectedDate
    ? formatDate
      ? formatDate(selectedDate)
      : formatCalendarDate(selectedDate, undefined, locale)
    : null
  const showFooter = showToday || clearable

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={id}
        type="button"
        disabled={disabled}
        data-slot="date-picker-trigger"
        data-placeholder={displayValue ? undefined : ''}
        data-testid={dataTestId}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onFocus={handleTriggerFocus}
        onBlur={handleTriggerBlur}
        className={cn(
          'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1 text-left text-sm font-normal whitespace-nowrap transition-colors outline-none select-none hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0',
          className,
        )}
      >
        <span className="truncate">{displayValue ?? placeholder}</span>
        <CalendarIcon
          className="size-4 text-muted-foreground"
          aria-hidden="true"
        />
      </PopoverTrigger>
      {name ? (
        <input
          type="hidden"
          name={name}
          value={selectedDate ? toIsoDateString(selectedDate) : ''}
          disabled={disabled}
        />
      ) : null}
      <PopoverContent align={align} className="w-auto gap-0 p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          selected={selectedDate}
          onSelect={handleSelect}
          month={visibleMonth}
          onMonthChange={setVisibleMonth}
          startMonth={startMonth}
          endMonth={resolvedEndMonth}
          disabled={disabledDates}
        />
        {showFooter ? (
          <div
            data-slot="date-picker-footer"
            className="flex items-center justify-between gap-2 border-t border-border px-2 py-1.5"
          >
            {showToday ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={isTodayDisabled}
                onClick={handleToday}
              >
                Today
              </Button>
            ) : null}
            {clearable ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="ml-auto"
                disabled={!selectedDate}
                onClick={handleClear}
              >
                Clear
              </Button>
            ) : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker }
