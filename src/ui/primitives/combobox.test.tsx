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
  disabled = false,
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
  readonly disabled?: boolean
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
      disabled={disabled}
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

  test('reaches ComboboxClear via Tab from filled input, activates with Enter/Space, and preserves disabled/explicit tabIndex', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()

    const { rerender } = render(
      <div>
        <SearchableSelectHarness
          initialValue="gleb"
          clearable
          ariaLabel="Member"
          testId="keyboard-clear-combobox"
          onValueChange={onValueChange}
        />
        <button type="button">Next control</button>
      </div>,
    )

    const input = screen.getByTestId('keyboard-clear-combobox')
    const triggerButton = screen.getByRole('button', { name: 'Toggle options' })
    const clearButton = screen.getByRole('button', { name: 'Clear selection' })
    const nextControl = screen.getByRole('button', { name: 'Next control' })

    expect(triggerButton).toHaveClass(
      'group-has-data-[slot=combobox-clear]/input-group:hidden',
    )
    expect(clearButton).toHaveAttribute('tabindex', '0')

    input.focus()
    expect(input).toHaveFocus()

    // In jsdom, Tailwind's group-has-data-[slot=combobox-clear]/input-group:hidden
    // rule is not evaluated into computed display:none, so Tab crosses the trigger
    // before Clear. In browsers with CSS loaded, Tab moves straight to Clear.
    await user.tab()
    expect(triggerButton).toHaveFocus()
    await user.tab()
    expect(clearButton).toHaveFocus()

    await user.tab()
    expect(nextControl).toHaveFocus()

    await user.tab({ shift: true })
    expect(clearButton).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(onValueChange).toHaveBeenLastCalledWith('')
    expect(input).toHaveValue('')

    // Re-render with a fresh selected value and verify Space activation as well
    rerender(
      <div>
        <SearchableSelectHarness
          key="space-reset"
          initialValue="daria"
          clearable
          ariaLabel="Member"
          testId="keyboard-clear-combobox"
          onValueChange={onValueChange}
        />
        <button type="button">Next control</button>
      </div>,
    )

    const spaceInput = screen.getByTestId('keyboard-clear-combobox')
    const spaceClear = screen.getByRole('button', { name: 'Clear selection' })
    spaceInput.focus()
    await user.tab()
    await user.tab()
    expect(spaceClear).toHaveFocus()
    await user.keyboard(' ')
    expect(onValueChange).toHaveBeenLastCalledWith('')
    expect(spaceInput).toHaveValue('')

    // Direct ComboboxInput without trigger: single Tab moves directly from input -> Clear -> Next control
    rerender(
      <div>
        <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
          <ComboboxInput
            showTrigger={false}
            showClear
            aria-label="Direct keyboard combobox"
          />
        </Combobox>
        <button type="button">Next control</button>
      </div>,
    )

    const directInput = screen.getByRole('combobox', {
      name: 'Direct keyboard combobox',
    })
    const directClear = screen.getByRole('button', { name: 'Clear selection' })
    const directNext = screen.getByRole('button', { name: 'Next control' })
    directInput.focus()
    await user.tab()
    expect(directClear).toHaveFocus()
    await user.tab()
    expect(directNext).toHaveFocus()
    await user.tab({ shift: true })
    expect(directClear).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(directInput).toHaveValue('')

    // Disabled Clear is not made focusable, and explicit caller tabIndex is preserved
    rerender(
      <div>
        <button type="button">Before disabled</button>
        <SearchableSelectHarness
          key="disabled-clear"
          initialValue="gleb"
          clearable
          disabled
          ariaLabel="Disabled member"
          testId="disabled-combobox"
          onValueChange={onValueChange}
        />
        <Combobox items={['Alpha', 'Beta']} defaultValue="Alpha">
          <ComboboxClear tabIndex={-1} aria-label="Non-tabbable clear" />
        </Combobox>
        <button type="button">After disabled</button>
      </div>,
    )

    const beforeDisabled = screen.getByRole('button', {
      name: 'Before disabled',
    })
    const disabledClear = screen.getByRole('button', {
      name: 'Clear selection',
    })
    const afterDisabled = screen.getByRole('button', {
      name: 'After disabled',
    })
    expect(disabledClear).toBeDisabled()
    expect(disabledClear).toHaveAttribute('data-slot', 'combobox-clear')
    expect(disabledClear).toHaveAttribute('tabindex', '-1')
    expect(
      screen.getByRole('button', { name: 'Non-tabbable clear' }),
    ).toHaveAttribute('tabindex', '-1')

    beforeDisabled.focus()
    await user.tab()
    expect(afterDisabled).toHaveFocus()
  })

  test('omits Clear without disabled descendants for readOnly ComboboxInput, marks standalone readOnly Clear aria-disabled, and disables root-disabled Clear', async () => {
    const user = userEvent.setup()

    const { container, rerender } = render(
      <div>
        <Combobox readOnly defaultValue="Alpha" items={['Alpha', 'Beta']}>
          <ComboboxInput showClear aria-label="Read-only combobox" />
        </Combobox>
        <button type="button">Next control</button>
      </div>,
    )

    const readOnlyInput = screen.getByRole('combobox', {
      name: 'Read-only combobox',
    })
    const inputGroup = container.querySelector('[data-slot="input-group"]')
    const readOnlyTrigger = screen.getByRole('button', {
      name: 'Toggle options',
    })
    const nextControl = screen.getByRole('button', { name: 'Next control' })

    expect(readOnlyInput).toHaveValue('Alpha')
    expect(
      screen.queryByRole('button', { name: 'Clear selection' }),
    ).not.toBeInTheDocument()
    expect(inputGroup).not.toBeNull()
    expect(inputGroup?.querySelector(':disabled')).toBeNull()

    readOnlyInput.focus()
    await user.tab()
    expect(readOnlyTrigger).toHaveFocus()
    await user.tab()
    expect(nextControl).toHaveFocus()
    expect(readOnlyInput).toHaveValue('Alpha')

    // With showTrigger={false}, Tab moves directly from readOnly input to Next control
    rerender(
      <div>
        <Combobox readOnly defaultValue="Alpha" items={['Alpha', 'Beta']}>
          <ComboboxInput
            showTrigger={false}
            showClear
            aria-label="Read-only combobox"
          />
        </Combobox>
        <button type="button">Next control</button>
      </div>,
    )

    const readOnlyInputNoTrigger = screen.getByRole('combobox', {
      name: 'Read-only combobox',
    })
    const readOnlyNext = screen.getByRole('button', { name: 'Next control' })
    expect(
      container
        .querySelector('[data-slot="input-group"]')
        ?.querySelector(':disabled'),
    ).toBeNull()
    readOnlyInputNoTrigger.focus()
    await user.tab()
    expect(readOnlyNext).toHaveFocus()
    expect(readOnlyInputNoTrigger).toHaveValue('Alpha')

    // Standalone ComboboxClear inside readOnly root uses aria-disabled + tabIndex=-1 without HTML disabled
    rerender(
      <div>
        <button type="button">Before standalone</button>
        <Combobox readOnly defaultValue="Alpha" items={['Alpha', 'Beta']}>
          <ComboboxClear />
        </Combobox>
        <button type="button">After standalone</button>
      </div>,
    )

    const beforeStandalone = screen.getByRole('button', {
      name: 'Before standalone',
    })
    const standaloneReadOnlyClear = screen.getByRole('button', {
      name: 'Clear selection',
    })
    const afterStandalone = screen.getByRole('button', {
      name: 'After standalone',
    })
    expect(standaloneReadOnlyClear).toHaveAttribute(
      'data-slot',
      'combobox-clear',
    )
    expect(standaloneReadOnlyClear).not.toBeDisabled()
    expect(standaloneReadOnlyClear).toHaveAttribute('aria-disabled', 'true')
    expect(standaloneReadOnlyClear).toHaveAttribute('tabindex', '-1')

    beforeStandalone.focus()
    await user.tab()
    expect(afterStandalone).toHaveFocus()

    // Root-level disabled Combobox also keeps Clear HTML-disabled and non-tabbable
    rerender(
      <div>
        <button type="button">Before disabled root</button>
        <Combobox disabled defaultValue="Alpha" items={['Alpha', 'Beta']}>
          <ComboboxInput showClear aria-label="Disabled root combobox" />
        </Combobox>
        <button type="button">After disabled root</button>
      </div>,
    )

    const beforeRoot = screen.getByRole('button', {
      name: 'Before disabled root',
    })
    const disabledRootClear = screen.getByRole('button', {
      name: 'Clear selection',
    })
    const afterRoot = screen.getByRole('button', {
      name: 'After disabled root',
    })
    expect(disabledRootClear).toBeDisabled()
    expect(disabledRootClear).not.toHaveAttribute('aria-disabled')
    expect(disabledRootClear).toHaveAttribute('tabindex', '-1')

    beforeRoot.focus()
    await user.tab()
    expect(afterRoot).toHaveFocus()
  })
})
