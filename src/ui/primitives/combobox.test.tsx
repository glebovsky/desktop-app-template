import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'

import {
  Combobox,
  ComboboxClear,
  ComboboxInput,
  SearchableSelect,
  type SearchableSelectOption,
} from './combobox'

const sampleOptions: readonly SearchableSelectOption[] = [
  { value: 'gleb', label: 'Gleb', description: 'Admin', keywords: ['parent'] },
  {
    value: 'daria',
    label: 'Daria',
    description: 'Member',
    keywords: ['spouse'],
  },
  {
    value: 'adrian',
    label: 'Adrian',
    description: 'Child',
    keywords: ['pediatrics'],
  },
  {
    value: 'archived',
    label: 'Archived Member',
    disabled: true,
  },
]

function SearchableSelectHarness({
  initialValue = '',
  clearable = false,
  placeholder,
  emptyText,
  triggerLabel,
  clearLabel,
  ariaLabel,
  testId,
  onValueChange,
}: {
  readonly initialValue?: string
  readonly clearable?: boolean
  readonly placeholder?: string
  readonly emptyText?: string
  readonly triggerLabel?: string
  readonly clearLabel?: string
  readonly ariaLabel: string
  readonly testId: string
  readonly onValueChange: (value: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  return (
    <SearchableSelect
      options={sampleOptions}
      value={value}
      onValueChange={(next) => {
        setValue(next)
        onValueChange(next)
      }}
      clearable={clearable}
      placeholder={placeholder}
      emptyText={emptyText}
      triggerLabel={triggerLabel}
      clearLabel={clearLabel}
      aria-label={ariaLabel}
      data-testid={testId}
    />
  )
}

describe('SearchableSelect (Combobox)', () => {
  test('filters options by label, description, and keywords and selects an option', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()

    render(
      <SearchableSelectHarness
        placeholder="Select family member"
        emptyText="No matching family member."
        ariaLabel="Family member"
        testId="member-combobox"
        onValueChange={onValueChange}
      />,
    )

    const input = screen.getByTestId('member-combobox')
    await user.click(input)
    await user.type(input, 'pediatrics')

    const adrianOption = await screen.findByRole('option', { name: /Adrian/i })
    expect(adrianOption).toBeVisible()
    expect(
      screen.queryByRole('option', { name: /Gleb/i }),
    ).not.toBeInTheDocument()

    await user.click(adrianOption)

    await waitFor(() => {
      expect(onValueChange).toHaveBeenLastCalledWith('adrian')
      expect(input).toHaveValue('Adrian')
    })
  })

  test('renders emptyText when query matches no options and supports clearable reset', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()

    render(
      <SearchableSelectHarness
        initialValue="gleb"
        clearable
        emptyText="No member found."
        ariaLabel="Member"
        testId="clearable-combobox"
        onValueChange={onValueChange}
      />,
    )

    const input = screen.getByTestId('clearable-combobox')
    expect(input).toHaveValue('Gleb')

    const clearButton = screen.getByRole('button', { name: 'Clear selection' })
    await user.click(clearButton)
    expect(onValueChange).toHaveBeenLastCalledWith('')

    await user.click(input)
    await user.type(input, 'zzzzzz')
    expect(await screen.findByText('No member found.')).toBeVisible()
  })

  test('exposes default and custom localized accessible names for trigger and clear buttons', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()

    const { rerender } = render(
      <SearchableSelectHarness
        initialValue="gleb"
        clearable
        ariaLabel="Member"
        testId="default-labels-combobox"
        onValueChange={onValueChange}
      />,
    )

    const defaultTrigger = screen.getByRole('button', {
      name: 'Toggle options',
    })
    const defaultClear = screen.getByRole('button', {
      name: 'Clear selection',
    })
    expect(defaultTrigger).toBeInTheDocument()
    expect(defaultClear).toBeInTheDocument()
    expect(defaultTrigger.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(defaultClear.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )

    rerender(
      <SearchableSelectHarness
        initialValue="gleb"
        clearable
        triggerLabel="Открыть список"
        clearLabel="Очистить выбор"
        ariaLabel="Участник"
        testId="localized-labels-combobox"
        onValueChange={onValueChange}
      />,
    )

    expect(
      screen.getByRole('button', { name: 'Открыть список' }),
    ).toBeInTheDocument()
    const localizedClear = screen.getByRole('button', {
      name: 'Очистить выбор',
    })
    await user.click(localizedClear)
    expect(onValueChange).toHaveBeenLastCalledWith('')
  })

  test('ComboboxInput and ComboboxClear expose default and custom accessible labels directly', () => {
    const { rerender } = render(
      <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
        <ComboboxInput showTrigger showClear aria-label="Direct combobox" />
      </Combobox>,
    )

    expect(
      screen.getByRole('button', { name: 'Toggle options' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Clear selection' }),
    ).toBeInTheDocument()

    rerender(
      <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
        <ComboboxInput
          showTrigger
          showClear
          triggerLabel="Show choices"
          clearLabel="Reset choice"
          aria-label="Direct combobox"
        />
      </Combobox>,
    )

    expect(
      screen.getByRole('button', { name: 'Show choices' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Reset choice' }),
    ).toBeInTheDocument()

    rerender(
      <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
        <ComboboxClear />
      </Combobox>,
    )

    const standaloneDefaultClear = screen.getByRole('button', {
      name: 'Clear selection',
    })
    expect(standaloneDefaultClear).toBeInTheDocument()
    expect(standaloneDefaultClear.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )

    rerender(
      <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
        <ComboboxClear aria-label="Remove value" />
      </Combobox>,
    )

    const standaloneClear = screen.getByRole('button', { name: 'Remove value' })
    expect(standaloneClear).toBeInTheDocument()
    expect(standaloneClear.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })
})
