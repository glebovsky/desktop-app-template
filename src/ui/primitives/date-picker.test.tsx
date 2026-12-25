import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toIsoDateString } from '@ui/lib/date'
import { Label } from '@ui/primitives/label'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'

import { DatePicker, type DatePickerProps } from './date-picker'

function ControlledDatePicker({
  initialValue = '',
  onChange: onChangeSpy,
  ...props
}: Omit<DatePickerProps, 'value' | 'onChange'> & {
  initialValue?: string | null
  onChange?: (value: string) => void
}) {
  const [value, setValue] = useState<string | null>(initialValue)
  return (
    <DatePicker
      {...props}
      value={value}
      onChange={(next) => {
        setValue(next)
        onChangeSpy?.(next)
      }}
    />
  )
}

describe('DatePicker', () => {
  test('associates with a label via id/htmlFor, opens popover, selects a day, and emits YYYY-MM-DD', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onBlur = vi.fn()

    render(
      <div>
        <Label htmlFor="birth-date">Birth date</Label>
        <ControlledDatePicker
          id="birth-date"
          initialValue="2026-04-10"
          locale="en-US"
          onChange={onChange}
          onBlur={onBlur}
        />
      </div>,
    )

    const trigger = screen.getByLabelText('Birth date')
    expect(trigger).toHaveAttribute('data-slot', 'date-picker-trigger')
    expect(trigger).not.toHaveAttribute('data-placeholder')
    expect(trigger).toHaveTextContent('Apr 10, 2026')

    await user.click(screen.getByText('Birth date'))
    expect(await screen.findByRole('grid')).toBeVisible()

    const day15 = screen.getByRole('button', { name: /April 15/i })
    await user.click(day15)

    expect(onChange).toHaveBeenCalledWith('2026-04-15')
    expect(trigger).toHaveTextContent('Apr 15, 2026')
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  test('renders placeholder when empty, supports Today and Clear actions, and avoids duplicate onBlur calls', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onBlur = vi.fn()
    const expectedTodayIso = toIsoDateString(new Date())

    render(
      <ControlledDatePicker
        aria-label="Appointment date"
        placeholder="Choose a date"
        onChange={onChange}
        onBlur={onBlur}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Appointment date' })
    expect(trigger).toHaveTextContent('Choose a date')
    expect(trigger).toHaveAttribute('data-placeholder', '')

    // Open and verify Clear is disabled when no value is selected
    await user.click(trigger)
    const clearButton = await screen.findByRole('button', { name: 'Clear' })
    const todayButton = screen.getByRole('button', { name: 'Today' })
    expect(clearButton).toBeDisabled()
    expect(todayButton).toBeEnabled()

    // Click Today -> emits today's ISO date, closes popover, fires onBlur once
    await user.click(todayButton)
    expect(onChange).toHaveBeenLastCalledWith(expectedTodayIso)
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })
    expect(onBlur).toHaveBeenCalledTimes(1)
    expect(trigger).not.toHaveAttribute('data-placeholder')

    // Reopen and click Clear -> emits "", closes popover, fires onBlur once more
    await user.click(trigger)
    const enabledClearButton = await screen.findByRole('button', {
      name: 'Clear',
    })
    expect(enabledClearButton).toBeEnabled()
    await user.click(enabledClearButton)

    expect(onChange).toHaveBeenLastCalledWith('')
    expect(trigger).toHaveTextContent('Choose a date')
    expect(trigger).toHaveAttribute('data-placeholder', '')
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })
    expect(onBlur).toHaveBeenCalledTimes(2)
  })

  test('fires onBlur once when dismissed with Escape or clicking outside', async () => {
    const user = userEvent.setup()
    const onBlur = vi.fn()

    render(
      <div>
        <ControlledDatePicker
          aria-label="Event date"
          initialValue="2026-06-15"
          onBlur={onBlur}
        />
        <button type="button">Outside target</button>
      </div>,
    )

    const trigger = screen.getByRole('button', { name: 'Event date' })

    // Escape dismissal
    await user.click(trigger)
    expect(await screen.findByRole('grid')).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })
    expect(onBlur).toHaveBeenCalledTimes(1)

    // Outside click dismissal
    await user.click(trigger)
    expect(await screen.findByRole('grid')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Outside target' }))
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })
    expect(onBlur).toHaveBeenCalledTimes(2)
  })

  test('fires onBlur when keyboard user tabs across trigger without opening the calendar', async () => {
    const user = userEvent.setup()
    const onBlur = vi.fn()

    render(
      <div>
        <ControlledDatePicker aria-label="Skipped date" onBlur={onBlur} />
        <button type="button">Next control</button>
      </div>,
    )

    const trigger = screen.getByRole('button', { name: 'Skipped date' })
    const nextControl = screen.getByRole('button', { name: 'Next control' })

    await user.tab()
    expect(trigger).toHaveFocus()
    expect(onBlur).not.toHaveBeenCalled()

    await user.tab()
    expect(nextControl).toHaveFocus()
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  test('does not fire onBlur when opening the popover moves focus into the calendar', async () => {
    const user = userEvent.setup()
    const onBlur = vi.fn()

    render(
      <ControlledDatePicker
        aria-label="Open check date"
        initialValue="2026-04-15"
        onBlur={onBlur}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Open check date' }))
    expect(await screen.findByRole('grid')).toBeVisible()
    expect(onBlur).not.toHaveBeenCalled()
  })

  test('syncs visibleMonth to selectedDate when reopening after navigating away', async () => {
    const user = userEvent.setup()

    render(
      <ControlledDatePicker
        aria-label="Start date"
        initialValue="2026-04-15"
        locale="en-US"
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Start date' })
    await user.click(trigger)
    expect(
      await screen.findByRole('button', { name: /April 15/i }),
    ).toBeVisible()

    // Navigate to May 2026, then dismiss with Escape
    await user.click(screen.getByRole('button', { name: /next month/i }))
    expect(screen.getByRole('button', { name: /May 15/i })).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })

    // Reopen -> month resets back to April 2026 (selectedDate)
    await user.click(trigger)
    expect(
      await screen.findByRole('button', { name: /April 15/i }),
    ).toBeVisible()
  })

  test('respects clearable={false} and hides footer when both showToday and clearable are false', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    const { rerender } = render(
      <ControlledDatePicker
        aria-label="Required date"
        initialValue="2026-04-15"
        clearable={false}
        onChange={onChange}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Required date' })
    await user.click(trigger)
    expect(await screen.findByRole('button', { name: 'Today' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Clear' }),
    ).not.toBeInTheDocument()

    // Clicking the already-selected day should not clear the value
    await user.click(screen.getByRole('button', { name: /April 15/i }))
    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    })

    // Hide both Today and Clear -> no footer container rendered
    rerender(
      <ControlledDatePicker
        aria-label="Required date"
        initialValue="2026-04-15"
        onChange={onChange}
        clearable={false}
        showToday={false}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Required date' }))
    expect(await screen.findByRole('grid')).toBeVisible()
    expect(
      document.querySelector('[data-slot="date-picker-footer"]'),
    ).toBeNull()
  })

  test('respects disabled prop and prevents opening the popover', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(
      <DatePicker
        aria-label="Locked date"
        value="2026-04-15"
        onChange={onChange}
        disabled
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Locked date' })
    expect(trigger).toBeDisabled()

    await user.click(trigger)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  test('respects disabledDates on calendar days and disables Today when today is matched', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const today = new Date()
    const todayDate = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    )

    render(
      <ControlledDatePicker
        aria-label="Restricted date"
        initialValue="2026-04-10"
        disabledDates={[todayDate, new Date(2026, 3, 20)]}
        onChange={onChange}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Restricted date' })
    await user.click(trigger)

    const todayButton = await screen.findByRole('button', { name: 'Today' })
    expect(todayButton).toBeDisabled()

    const disabledDay = screen.getByRole('button', { name: /April 20/i })
    expect(disabledDay).toBeDisabled()

    await user.click(disabledDay)
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('grid')).toBeVisible()
  })

  test('disables Today when today falls outside startMonth/endMonth bounds', async () => {
    const user = userEvent.setup()

    render(
      <ControlledDatePicker
        aria-label="Historical date"
        initialValue="2020-05-10"
        startMonth={new Date(2000, 0, 1)}
        endMonth={new Date(2020, 11, 1)}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Historical date' }))
    expect(await screen.findByRole('button', { name: 'Today' })).toBeDisabled()
  })

  test('forwards ARIA attributes, testid, custom className, hidden form name, and custom formatDate', () => {
    const { container } = render(
      <form data-testid="sample-form">
        <span id="date-heading">Visit date</span>
        <span id="date-error">Date is required</span>
        <DatePicker
          name="visitDate"
          value="2026-04-15"
          onChange={vi.fn()}
          formatDate={(date) => `Custom: ${toIsoDateString(date)}`}
          className="w-64"
          aria-invalid={true}
          aria-describedby="date-error"
          aria-labelledby="date-heading"
          data-testid="visit-date-picker"
        />
      </form>,
    )

    const trigger = screen.getByTestId('visit-date-picker')
    expect(trigger).toHaveTextContent('Custom: 2026-04-15')
    expect(trigger).toHaveClass('w-64')
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
    expect(trigger).toHaveAttribute('aria-describedby', 'date-error')
    expect(trigger).toHaveAttribute('aria-labelledby', 'date-heading')

    const form = container.querySelector('form')
    expect(form).not.toBeNull()
    const formData = new FormData(form as HTMLFormElement)
    expect(formData.get('visitDate')).toBe('2026-04-15')
  })

  test('handles invalid or rolled-over value strings safely without crashing', async () => {
    const user = userEvent.setup()

    render(
      <DatePicker
        aria-label="Invalid date"
        value="2026-02-31"
        placeholder="Pick a date"
        onChange={vi.fn()}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Invalid date' })
    expect(trigger).toHaveTextContent('Pick a date')
    expect(trigger).toHaveAttribute('data-placeholder', '')

    await user.click(trigger)
    expect(await screen.findByRole('grid')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled()
  })

  test('omits hidden input from FormData when disabled', () => {
    const { container } = render(
      <form>
        <DatePicker
          aria-label="Locked form date"
          name="lockedDate"
          value="2026-04-15"
          onChange={vi.fn()}
          disabled
        />
      </form>,
    )

    const form = container.querySelector('form')
    expect(form).not.toBeNull()
    const formData = new FormData(form as HTMLFormElement)
    expect(formData.get('lockedDate')).toBeNull()
  })
})
