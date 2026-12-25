import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'

import { SearchableSelect, type SearchableSelectOption } from './combobox'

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
  ariaLabel,
  testId,
  onValueChange,
}: {
  readonly initialValue?: string
  readonly clearable?: boolean
  readonly placeholder?: string
  readonly emptyText?: string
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

    const clearButton = document.querySelector<HTMLButtonElement>(
      '[data-slot="combobox-clear"]',
    )
    expect(clearButton).not.toBeNull()
    await user.click(clearButton as HTMLButtonElement)
    expect(onValueChange).toHaveBeenLastCalledWith('')

    await user.click(input)
    await user.type(input, 'zzzzzz')
    expect(await screen.findByText('No member found.')).toBeVisible()
  })
})
