import { useTable } from '@tanstack/react-table'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FolderOpenIcon } from 'lucide-react'
import { Suspense, useState } from 'react'
import { createPortal } from 'react-dom'
import { describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import { Checkbox } from './checkbox'
import {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableRowActions,
  DataTableToolbar,
  DataTableView,
  DataTableViewOptions,
  dataTableFeatures,
} from './data-table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu'

interface Payment {
  readonly id: string
  readonly email: string
  readonly status: 'pending' | 'processing' | 'success' | 'failed'
  readonly amount: number
}

const samplePayments: readonly Payment[] = [
  { id: 'p-1', email: 'charlie@example.com', status: 'success', amount: 316 },
  { id: 'p-2', email: 'alice@example.com', status: 'processing', amount: 242 },
  { id: 'p-3', email: 'bob@example.com', status: 'failed', amount: 837 },
  { id: 'p-4', email: 'diana@example.com', status: 'pending', amount: 120 },
  { id: 'p-5', email: 'edward@example.com', status: 'success', amount: 540 },
]

const columnHelper = createDataTableColumnHelper<Payment>()

const baseColumns = columnHelper.columns([
  columnHelper.accessor('email', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Email" />
    ),
    enableHiding: false,
  }),
  columnHelper.accessor('status', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
  }),
  columnHelper.accessor('amount', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Amount" />
    ),
    cell: ({ row }) => `$${row.original.amount}`,
  }),
])

const selectableColumns = columnHelper.columns([
  columnHelper.display({
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        indeterminate={
          table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label={`Select ${row.original.email}`}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  }),
  ...baseColumns,
  columnHelper.display({
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <Button
        type="button"
        size="xs"
        variant="ghost"
        onClick={() => {}}
        aria-label={`Inspect ${row.original.email}`}
      >
        Inspect
      </Button>
    ),
    enableSorting: false,
    enableHiding: false,
  }),
])

function ComposableTableHarness() {
  const table = useTable({
    features: dataTableFeatures,
    data: samplePayments as Payment[],
    columns: baseColumns,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 2 },
    },
  })

  return (
    <div className="grid gap-3">
      <DataTableToolbar>
        <DataTableViewOptions table={table} />
      </DataTableToolbar>
      <DataTableView table={table} variant="simple" />
      <DataTablePagination table={table} pageSizeOptions={[2, 5]} />
    </div>
  )
}

function ManualPaginationHarness({
  onPageChange,
}: {
  readonly onPageChange: (pageIndex: number) => void
}) {
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 2 })

  return (
    <DataTable
      columns={baseColumns}
      data={samplePayments.slice(0, 2) as Payment[]}
      manualPagination
      pageCount={4}
      pagination={pagination}
      onPaginationChange={(updater) => {
        setPagination((prev) => {
          const next = typeof updater === 'function' ? updater(prev) : updater
          onPageChange(next.pageIndex)
          return next
        })
      }}
    />
  )
}

describe('DataTable', () => {
  test('renders bordered variant with pagination by default and supports simple and card variants', () => {
    const { container, rerender } = render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        searchColumn="email"
      />,
    )

    expect(
      container.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'bordered')
    expect(screen.getByText('Page 1 of 1')).toBeVisible()
    expect(screen.getByText('charlie@example.com')).toBeVisible()

    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        variant="simple"
        searchColumn="email"
      />,
    )
    expect(
      container.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'simple')

    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        variant="card"
        searchColumn="email"
      />,
    )
    expect(
      container.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'card')
    expect(
      container.querySelector('[data-slot="data-table-toolbar"]'),
    ).toHaveClass('px-(--card-spacing,1rem)')
    expect(
      container.querySelector('[data-slot="data-table-pagination"]'),
    ).toHaveClass('px-(--card-spacing,1rem)')
  })

  test('sorts rows via DataTableColumnHeader and sets aria-sort only on the active th', async () => {
    const user = userEvent.setup()

    render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        enablePagination={false}
      />,
    )

    const emailHeader = screen.getByRole('columnheader', { name: 'Email' })
    const statusHeader = screen.getByRole('columnheader', { name: 'Status' })
    const emailButton = within(emailHeader).getByRole('button', {
      name: 'Email',
    })

    expect(emailHeader).not.toHaveAttribute('aria-sort')
    expect(statusHeader).not.toHaveAttribute('aria-sort')
    expect(emailButton).not.toHaveAttribute('aria-sort')

    // Click direct-toggle non-hideable header -> ascending
    await user.click(emailButton)
    expect(emailHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(statusHeader).not.toHaveAttribute('aria-sort')
    expect(emailButton).not.toHaveAttribute('aria-sort')

    const ascRows = screen.getAllByRole('row').slice(1)
    expect(within(ascRows[0]).getByText('alice@example.com')).toBeVisible()

    // Click again -> descending
    await user.click(emailButton)
    expect(emailHeader).toHaveAttribute('aria-sort', 'descending')
    const descRows = screen.getAllByRole('row').slice(1)
    expect(within(descRows[0]).getByText('edward@example.com')).toBeVisible()

    // Third click -> clears sort and restores original order
    await user.click(emailButton)
    expect(emailHeader).not.toHaveAttribute('aria-sort')
    const resetRows = screen.getAllByRole('row').slice(1)
    expect(within(resetRows[0]).getByText('charlie@example.com')).toBeVisible()

    // Hideable column opens menu with Asc / Desc / Hide
    const statusTrigger = within(statusHeader).getByRole('button', {
      name: 'Status',
    })
    await user.click(statusTrigger)
    await user.click(await screen.findByRole('menuitem', { name: 'Asc' }))
    expect(statusHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(emailHeader).not.toHaveAttribute('aria-sort')

    await user.click(statusTrigger)
    await user.click(await screen.findByRole('menuitem', { name: 'Hide' }))
    expect(
      screen.queryByRole('columnheader', { name: 'Status' }),
    ).not.toBeInTheDocument()
  })

  test('filters by searchColumn and displays structured filtered Empty state when no rows match', async () => {
    const user = userEvent.setup()

    const { container } = render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        searchColumn="email"
        searchPlaceholder="Filter emails..."
      />,
    )

    const input = screen.getByPlaceholderText('Filter emails...')
    await user.type(input, 'alice')

    expect(screen.getByText('alice@example.com')).toBeVisible()
    expect(screen.queryByText('charlie@example.com')).not.toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'no-such-user')
    const emptySlot = container.querySelector('[data-slot="empty"]')
    expect(emptySlot).not.toBeNull()
    expect(container.querySelector('[data-slot="empty-icon"]')).toHaveAttribute(
      'data-variant',
      'icon',
    )
    expect(screen.getByText('No matching results')).toBeVisible()
    expect(
      screen.getByText('Try adjusting your search or filter criteria.'),
    ).toBeVisible()
    expect(
      screen.getByText('No matching results').closest('td'),
    ).toHaveAttribute('colspan', '3')
  })

  test('toggles column visibility via DataTableViewOptions and adjusts empty row colSpan to visible columns', async () => {
    const user = userEvent.setup()

    render(
      <DataTable
        columns={baseColumns}
        data={[]}
        enableColumnVisibility
        emptyState="Nothing here yet"
      />,
    )

    const emptyCellBefore = screen.getByText('Nothing here yet').closest('td')
    expect(emptyCellBefore).toHaveAttribute('colspan', '3')

    await user.click(screen.getByRole('button', { name: 'Columns' }))
    await user.click(
      await screen.findByRole('menuitemcheckbox', { name: 'status' }),
    )

    expect(
      screen.queryByRole('columnheader', { name: 'Status' }),
    ).not.toBeInTheDocument()
    const emptyCellAfter = screen.getByText('Nothing here yet').closest('td')
    expect(emptyCellAfter).toHaveAttribute('colspan', '2')
  })

  test('tracks row selection and ignores interactive control clicks inside clickable rows', async () => {
    const user = userEvent.setup()
    const onRowSelectionChange = vi.fn()
    const onRowClick = vi.fn()

    render(
      <DataTable
        columns={selectableColumns}
        data={samplePayments as Payment[]}
        enableRowSelection
        onRowSelectionChange={onRowSelectionChange}
        onRowClick={onRowClick}
      />,
    )

    expect(screen.getByText('0 of 5 row(s) selected.')).toBeVisible()

    // Clicking checkbox selects row without triggering onRowClick
    await user.click(
      screen.getByRole('checkbox', { name: 'Select alice@example.com' }),
    )
    expect(screen.getByText('1 of 5 row(s) selected.')).toBeVisible()
    expect(onRowSelectionChange).toHaveBeenLastCalledWith([samplePayments[1]])
    expect(onRowClick).not.toHaveBeenCalled()

    // Clicking action button inside row does not trigger onRowClick
    await user.click(
      screen.getByRole('button', { name: 'Inspect alice@example.com' }),
    )
    expect(onRowClick).not.toHaveBeenCalled()

    // Clicking data cell triggers onRowClick with row original
    await user.click(screen.getByText('alice@example.com'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenCalledWith(samplePayments[1])
  })

  test('handles client-side pagination, zero-row Page 1 of 1 readout, and enablePagination={false}', async () => {
    const user = userEvent.setup()

    const { rerender } = render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        pageSize={2}
        pageSizeOptions={[2, 5]}
      />,
    )

    expect(screen.getByText('Page 1 of 3')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Go to previous page' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Go to first page' }),
    ).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(screen.getByText('Page 2 of 3')).toBeVisible()
    expect(screen.getByText('bob@example.com')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(screen.getByText('Page 3 of 3')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Go to next page' }),
    ).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Go to first page' }))
    expect(screen.getByText('Page 1 of 3')).toBeVisible()

    // Change page size via Select dropdown
    await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))
    await user.click(await screen.findByRole('option', { name: '5' }))
    expect(screen.getByText('Page 1 of 1')).toBeVisible()
    expect(screen.getByText('edward@example.com')).toBeVisible()

    // Empty dataset shows Page 1 of 1 and disables all nav buttons
    rerender(<DataTable columns={baseColumns} data={[]} pageSize={2} />)
    expect(screen.getByText('Page 1 of 1')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Go to first page' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Go to previous page' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Go to next page' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Go to last page' }),
    ).toBeDisabled()

    // Disabling pagination hides the footer
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        enablePagination={false}
      />,
    )
    expect(screen.queryByText(/Page \d+ of \d+/)).not.toBeInTheDocument()
  })

  test('supports manual pagination callbacks without slicing data locally', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()

    render(<ManualPaginationHarness onPageChange={onPageChange} />)

    expect(screen.getByText('Page 1 of 4')).toBeVisible()
    expect(screen.getByText('charlie@example.com')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(onPageChange).toHaveBeenCalledWith(1)
    expect(screen.getByText('Page 2 of 4')).toBeVisible()
    expect(screen.getByText('charlie@example.com')).toBeVisible()
  })

  test('renders loading skeleton rows spanning visible columns', () => {
    const { container } = render(
      <DataTable columns={baseColumns} data={[]} loading loadingRowCount={3} />,
    )

    const bodyRows = container.querySelectorAll(
      '[data-slot="table-body"] [data-slot="table-row"]',
    )
    expect(bodyRows).toHaveLength(3)
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(9)
  })

  test('works as composable building blocks with custom useTable state', async () => {
    const user = userEvent.setup()

    render(<ComposableTableHarness />)

    expect(screen.getByText('Page 1 of 3')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(screen.getByText('Page 2 of 3')).toBeVisible()
    expect(screen.getByText('bob@example.com')).toBeVisible()
  })

  test('ignores clicks on portaled DropdownMenu items inside clickable rows', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onMenuAction = vi.fn()

    const menuColumns = columnHelper.columns([
      ...baseColumns,
      columnHelper.display({
        id: 'menu',
        header: () => <span className="sr-only">Menu</span>,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  aria-label={`Open menu for ${row.original.email}`}
                />
              }
            >
              More
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => onMenuAction(row.original.email)}
              >
                Inspect payment
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
        enableSorting: false,
        enableHiding: false,
      }),
    ])

    render(
      <DataTable
        columns={menuColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        onRowClick={onRowClick}
      />,
    )

    await user.click(
      screen.getByRole('button', { name: 'Open menu for charlie@example.com' }),
    )
    await user.click(
      await screen.findByRole('menuitem', { name: 'Inspect payment' }),
    )

    expect(onMenuAction).toHaveBeenCalledWith('charlie@example.com')
    expect(onRowClick).not.toHaveBeenCalled()
  })

  test('recalculates pageIndex when pageSize increases on page 2+ and supports unknown pageCount (-1)', async () => {
    const user = userEvent.setup()

    const { rerender } = render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        pageSize={2}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Go to next page' }))
    expect(screen.getByText('Page 2 of 3')).toBeVisible()

    // Increasing pageSize to 10 collapses total pages to 1 and keeps rows visible on Page 1 of 1
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        pageSize={10}
      />,
    )
    expect(screen.getByText('Page 1 of 1')).toBeVisible()
    expect(screen.getByText('charlie@example.com')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Go to previous page' }),
    ).toBeDisabled()

    // Unknown server total pages (pageCount={-1}) renders "Page 1" and allows navigating Next
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        manualPagination
        pageCount={-1}
        pageSize={2}
      />,
    )
    expect(screen.getByText('Page 1')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Go to next page' }),
    ).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Go to last page' }),
    ).toBeDisabled()
  })

  test('preserves uncontrolled internal state when onSortingChange observer is passed without sorting prop', async () => {
    const user = userEvent.setup()
    const onSortingChange = vi.fn()

    render(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        onSortingChange={onSortingChange}
      />,
    )

    const emailHeader = screen.getByRole('columnheader', { name: 'Email' })
    await user.click(within(emailHeader).getByRole('button', { name: 'Email' }))

    expect(onSortingChange).toHaveBeenCalledTimes(1)
    expect(emailHeader).toHaveAttribute('aria-sort', 'ascending')
  })

  test('supports keyboard focus and Enter/Space activation on clickable rows while ignoring nested controls and modifiers', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onInspect = vi.fn()

    const interactiveColumns = columnHelper.columns([
      selectableColumns[0],
      ...baseColumns,
      columnHelper.display({
        id: 'inspect',
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => onInspect(row.original.email)}
            aria-label={`Inspect ${row.original.email}`}
          >
            Inspect
          </Button>
        ),
        enableSorting: false,
        enableHiding: false,
      }),
    ])

    const { rerender } = render(
      <DataTable
        columns={interactiveColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        enableRowSelection
      />,
    )

    // Without onRowClick, data rows are not keyboard-focusable
    const nonClickableRows = screen.getAllByRole('row').slice(1)
    expect(nonClickableRows[0]).not.toHaveAttribute('tabindex')

    rerender(
      <DataTable
        columns={interactiveColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        enableRowSelection
        onRowClick={onRowClick}
      />,
    )

    const clickableRows = screen.getAllByRole('row').slice(1)
    const aliceRow = clickableRows[1]
    expect(aliceRow).toHaveAttribute('tabindex', '0')
    expect(aliceRow).toHaveClass(
      'cursor-pointer',
      'focus-visible:outline-solid',
      'focus-visible:outline-2',
      'focus-visible:-outline-offset-2',
      'focus-visible:outline-ring',
    )

    // Activate focused row with Enter
    aliceRow.focus()
    expect(aliceRow).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenLastCalledWith(samplePayments[1])

    // Activate focused row with Space and prevent page scroll
    const spaceEvent = new KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    })
    fireEvent(aliceRow, spaceEvent)
    expect(spaceEvent.defaultPrevented).toBe(true)
    expect(onRowClick).toHaveBeenCalledTimes(2)
    expect(onRowClick).toHaveBeenLastCalledWith(samplePayments[1])

    // Repeated Space keydown prevents scrolling without re-triggering onRowClick
    const repeatSpaceEvent = new KeyboardEvent('keydown', {
      key: ' ',
      repeat: true,
      bubbles: true,
      cancelable: true,
    })
    fireEvent(aliceRow, repeatSpaceEvent)
    expect(repeatSpaceEvent.defaultPrevented).toBe(true)
    expect(onRowClick).toHaveBeenCalledTimes(2)

    // Modifier keys do not activate row click
    fireEvent.keyDown(aliceRow, { key: 'Enter', shiftKey: true })
    fireEvent.keyDown(aliceRow, { key: 'Enter', ctrlKey: true })
    fireEvent.keyDown(aliceRow, { key: 'Enter', metaKey: true })
    fireEvent.keyDown(aliceRow, { key: 'Enter', altKey: true })
    fireEvent.keyDown(aliceRow, { key: ' ', shiftKey: true })
    expect(onRowClick).toHaveBeenCalledTimes(2)

    // Already defaultPrevented keydown is ignored
    const preventedEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    preventedEnter.preventDefault()
    fireEvent(aliceRow, preventedEnter)
    expect(onRowClick).toHaveBeenCalledTimes(2)

    // Pressing Space on nested checkbox toggles selection without triggering onRowClick
    const aliceCheckbox = screen.getByRole('checkbox', {
      name: 'Select alice@example.com',
    })
    aliceCheckbox.focus()
    await user.keyboard(' ')
    expect(aliceCheckbox).toHaveAttribute('aria-checked', 'true')
    expect(onRowClick).toHaveBeenCalledTimes(2)

    // Pressing Enter on nested button triggers button without triggering onRowClick
    const inspectButton = screen.getByRole('button', {
      name: 'Inspect alice@example.com',
    })
    inspectButton.focus()
    await user.keyboard('{Enter}')
    expect(onInspect).toHaveBeenCalledWith('alice@example.com')
    expect(onRowClick).toHaveBeenCalledTimes(2)
  })

  test('ignores keyboard activation on portaled DropdownMenu items inside clickable rows', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onMenuAction = vi.fn()

    const menuColumns = columnHelper.columns([
      ...baseColumns,
      columnHelper.display({
        id: 'menu',
        header: () => <span className="sr-only">Menu</span>,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  aria-label={`Open menu for ${row.original.email}`}
                />
              }
            >
              More
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onClick={() => onMenuAction(row.original.email)}
              >
                Inspect payment
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
        enableSorting: false,
        enableHiding: false,
      }),
    ])

    render(
      <DataTable
        columns={menuColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        onRowClick={onRowClick}
      />,
    )

    const trigger = screen.getByRole('button', {
      name: 'Open menu for charlie@example.com',
    })
    trigger.focus()
    await user.keyboard('{Enter}')
    const menuItem = await screen.findByRole('menuitem', {
      name: 'Inspect payment',
    })
    menuItem.focus()
    await user.keyboard('{Enter}')

    expect(onMenuAction).toHaveBeenCalledWith('charlie@example.com')
    expect(onRowClick).not.toHaveBeenCalled()
  })

  test('renders structured Empty state for initial empty data, customization config, filteredEmptyState, and custom nodes', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    const onReset = vi.fn()

    // 1. Default initial empty dataset
    const { container, rerender } = render(
      <DataTable columns={baseColumns} data={[]} />,
    )

    expect(container.querySelector('[data-slot="empty"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="empty-icon"]')).toHaveAttribute(
      'data-variant',
      'icon',
    )
    expect(screen.getByText('No results')).toBeVisible()
    expect(screen.getByText('There is no data to display yet.')).toBeVisible()

    // 2. String emptyState renders inside structured Empty without default English description
    rerender(
      <DataTable
        columns={baseColumns}
        data={[]}
        emptyState="Nothing here yet"
      />,
    )
    expect(container.querySelector('[data-slot="empty"]')).not.toBeNull()
    expect(screen.getByText('Nothing here yet')).toBeVisible()
    expect(
      screen.queryByText('There is no data to display yet.'),
    ).not.toBeInTheDocument()

    // 3. Structured config object customizes title, description, icon, variant, and actions
    rerender(
      <DataTable
        columns={baseColumns}
        data={[]}
        emptyState={{
          title: 'No payments recorded',
          description: 'Create your first payment to populate this table.',
          icon: (
            <FolderOpenIcon
              data-testid="custom-empty-icon"
              aria-hidden="true"
            />
          ),
          variant: 'outline',
          actions: (
            <Button type="button" size="sm" onClick={onCreate}>
              Add payment
            </Button>
          ),
        }}
      />,
    )

    expect(container.querySelector('[data-slot="empty"]')).toHaveAttribute(
      'data-variant',
      'outline',
    )
    expect(screen.getByTestId('custom-empty-icon')).toBeInTheDocument()
    expect(screen.getByText('No payments recorded')).toBeVisible()
    expect(
      screen.getByText('Create your first payment to populate this table.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Add payment' }))
    expect(onCreate).toHaveBeenCalledTimes(1)

    // 4. icon: null suppresses EmptyMedia and title-only omits default description
    rerender(
      <DataTable
        columns={baseColumns}
        data={[]}
        emptyState={{ title: 'Custom title only', icon: null }}
      />,
    )
    expect(container.querySelector('[data-slot="empty-icon"]')).toBeNull()
    expect(screen.getByText('Custom title only')).toBeVisible()
    expect(
      container.querySelector('[data-slot="empty-description"]'),
    ).toBeNull()

    // 5. filteredEmptyState overrides emptyState when filters remove all rows
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        searchColumn="email"
        searchPlaceholder="Filter emails..."
        emptyState={{ title: 'No payments recorded' }}
        filteredEmptyState={{
          title: 'No matching payments',
          description: 'Clear the filter to see all payments.',
          actions: (
            <Button type="button" size="sm" variant="outline" onClick={onReset}>
              Clear filter
            </Button>
          ),
        }}
      />,
    )

    await user.type(
      screen.getByPlaceholderText('Filter emails...'),
      'does-not-exist',
    )
    expect(screen.getByText('No matching payments')).toBeVisible()
    expect(
      screen.getByText('Clear the filter to see all payments.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(onReset).toHaveBeenCalledTimes(1)

    // 6. Manual filtering with empty data and active columnFilters uses filtered empty state
    rerender(
      <DataTable
        columns={baseColumns}
        data={[]}
        manualFiltering
        columnFilters={[{ id: 'email', value: 'missing' }]}
      />,
    )
    expect(screen.getByText('No matching results')).toBeVisible()

    // 7. Custom React node is rendered directly inside the spanning cell
    rerender(
      <DataTable
        columns={baseColumns}
        data={[]}
        emptyState={<div data-testid="custom-empty-node">Custom fallback</div>}
      />,
    )
    expect(screen.getByTestId('custom-empty-node')).toBeVisible()
    expect(container.querySelector('[data-slot="empty"]')).toBeNull()
    expect(
      screen.getByTestId('custom-empty-node').closest('td'),
    ).toHaveAttribute('colspan', '3')
  })

  test('ignores click, Enter, and Space on contentEditable and role=textbox cells without preventing Space typing', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()

    const editableColumns = columnHelper.columns([
      columnHelper.accessor('email', {
        header: 'Email',
        cell: ({ row }) => (
          <div
            contentEditable
            suppressContentEditableWarning
            data-testid={`editable-${row.original.id}`}
          >
            <span>{row.original.email}</span>
          </div>
        ),
      }),
      columnHelper.display({
        id: 'notes',
        header: 'Notes',
        cell: ({ row }) => (
          // biome-ignore lint/a11y/useSemanticElements: intentionally testing custom role="textbox" widget inside clickable rows.
          <div
            role="textbox"
            tabIndex={0}
            aria-label={`Notes for ${row.original.email}`}
          >
            Inline note
          </div>
        ),
      }),
      columnHelper.display({
        id: 'readonly',
        header: 'Read only',
        cell: ({ row }) => (
          <span
            contentEditable={false}
            data-testid={`readonly-${row.original.id}`}
          >
            {row.original.status}
          </span>
        ),
      }),
    ])

    render(
      <DataTable
        columns={editableColumns}
        data={samplePayments.slice(0, 1) as Payment[]}
        onRowClick={onRowClick}
      />,
    )

    const editableCell = screen.getByTestId('editable-p-1')
    const editableChild = editableCell.querySelector('span')
    expect(editableChild).not.toBeNull()

    await user.click(editableCell)
    const editableSpace = new KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    })
    fireEvent(editableCell, editableSpace)
    expect(editableSpace.defaultPrevented).toBe(false)
    fireEvent.keyDown(editableCell, { key: 'Enter' })
    fireEvent.keyDown(editableChild as HTMLElement, { key: ' ' })
    expect(onRowClick).not.toHaveBeenCalled()

    const textbox = screen.getByRole('textbox', {
      name: 'Notes for charlie@example.com',
    })
    await user.click(textbox)
    const textboxSpace = new KeyboardEvent('keydown', {
      key: ' ',
      bubbles: true,
      cancelable: true,
    })
    fireEvent(textbox, textboxSpace)
    expect(textboxSpace.defaultPrevented).toBe(false)
    fireEvent.keyDown(textbox, { key: 'Enter' })
    expect(onRowClick).not.toHaveBeenCalled()

    // Non-editable contentEditable="false" content still triggers row click
    await user.click(screen.getByTestId('readonly-p-1'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenCalledWith(samplePayments[0])
  })

  test('does not show filtered empty state when rows are empty only due to out-of-range controlled pagination', () => {
    const { rerender } = render(
      <DataTable
        columns={baseColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        pagination={{ pageIndex: 5, pageSize: 10 }}
      />,
    )

    expect(screen.getByText('No results')).toBeVisible()
    expect(screen.queryByText('No matching results')).not.toBeInTheDocument()

    // Also respects emptyState instead of filteredEmptyState when unfiltered pagination is out of range
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments.slice(0, 2) as Payment[]}
        pagination={{ pageIndex: 5, pageSize: 10 }}
        emptyState={{ title: 'Nothing on this page' }}
        filteredEmptyState={{ title: 'No filtered matches' }}
      />,
    )
    expect(screen.getByText('Nothing on this page')).toBeVisible()
    expect(screen.queryByText('No filtered matches')).not.toBeInTheDocument()

    // When a filter still has matching rows on an earlier page, out-of-range pagination is not a filtered-empty state
    rerender(
      <DataTable
        columns={baseColumns}
        data={samplePayments as Payment[]}
        columnFilters={[{ id: 'email', value: 'alice' }]}
        pagination={{ pageIndex: 5, pageSize: 10 }}
      />,
    )
    expect(screen.getByText('No results')).toBeVisible()
    expect(screen.queryByText('No matching results')).not.toBeInTheDocument()
  })

  test('passes ReactPortal and Promise ReactNode emptyState values through without misclassifying them as config objects', async () => {
    const portalTarget = document.createElement('div')
    document.body.appendChild(portalTarget)

    try {
      const { container, rerender } = render(
        <DataTable
          columns={baseColumns}
          data={[]}
          emptyState={createPortal(
            <div data-testid="portaled-empty">Portaled fallback</div>,
            portalTarget,
          )}
        />,
      )

      expect(within(portalTarget).getByTestId('portaled-empty')).toBeVisible()
      expect(container.querySelector('[data-slot="empty"]')).toBeNull()
      expect(screen.queryByText('No results')).not.toBeInTheDocument()

      const asyncEmptyNode = Promise.resolve(
        <div data-testid="async-empty">Async fallback</div>,
      )
      await act(async () => {
        rerender(
          <Suspense fallback={<div>Loading empty state...</div>}>
            <DataTable
              columns={baseColumns}
              data={[]}
              emptyState={asyncEmptyNode}
            />
          </Suspense>,
        )
      })

      expect(screen.getByTestId('async-empty')).toBeVisible()
      expect(container.querySelector('[data-slot="empty"]')).toBeNull()
      expect(screen.queryByText('No results')).not.toBeInTheDocument()
    } finally {
      portalTarget.remove()
    }
  })

  test('uses filteredEmptyState when isFiltered is true even with externally filtered empty data', () => {
    render(
      <DataTable
        columns={baseColumns}
        data={[]}
        isFiltered
        emptyState={{
          title: 'No records yet',
          description: 'Add a record to begin.',
        }}
        filteredEmptyState={{
          title: 'No matching category records',
          description: 'Reset your category filter to see all records.',
        }}
      />,
    )

    expect(screen.getByText('No matching category records')).toBeVisible()
    expect(screen.queryByText('No records yet')).not.toBeInTheDocument()
  })

  test('DataTableRowActions renders secondary button for 1 action and dropdown menu for 2+ actions without triggering row click', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    const onEdit = vi.fn()
    const onDelete = vi.fn()

    const singleColumns = columnHelper.columns([
      columnHelper.accessor('email', { header: 'Email' }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: () => (
          <DataTableRowActions
            actions={[
              {
                id: 'edit',
                label: 'Edit',
                onSelect: onEdit,
                testId: 'single-action-btn',
              },
            ]}
          />
        ),
      }),
    ])

    const { rerender } = render(
      <DataTable
        columns={singleColumns}
        data={samplePayments.slice(0, 1) as Payment[]}
        onRowClick={onRowClick}
      />,
    )

    const singleBtn = screen.getByTestId('single-action-btn')
    expect(singleBtn).toHaveAttribute('data-variant', 'secondary')
    await user.click(singleBtn)
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onRowClick).not.toHaveBeenCalled()

    const multiColumns = columnHelper.columns([
      columnHelper.accessor('email', { header: 'Email' }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: () => (
          <DataTableRowActions
            menuLabel="Payment actions"
            actions={[
              { id: 'edit', label: 'Edit', onSelect: onEdit },
              {
                id: 'delete',
                label: 'Delete',
                destructive: true,
                onSelect: onDelete,
                testId: 'menu-delete-item',
              },
            ]}
          />
        ),
      }),
    ])

    rerender(
      <DataTable
        columns={multiColumns}
        data={samplePayments.slice(0, 1) as Payment[]}
        onRowClick={onRowClick}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Payment actions' }))
    expect(onRowClick).not.toHaveBeenCalled()
    await user.click(await screen.findByTestId('menu-delete-item'))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  test('DataTableRowActions sizes dropdown menu to content and allows long labels to wrap', async () => {
    const user = userEvent.setup()

    const localizedColumns = columnHelper.columns([
      columnHelper.accessor('email', { header: 'Email' }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: () => (
          <DataTableRowActions
            menuLabel="Действия"
            actions={[
              {
                id: 'mark-unread',
                label: 'Отметить непрочитанным',
                testId: 'localized-action-item',
              },
              {
                id: 'archive',
                label: 'Архивировать платёж навсегда',
                destructive: true,
              },
            ]}
          />
        ),
      }),
    ])

    render(
      <DataTable
        columns={localizedColumns}
        data={samplePayments.slice(0, 1) as Payment[]}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Действия' }))
    const item = await screen.findByTestId('localized-action-item')
    const menuContent = item.closest('[data-slot="dropdown-menu-content"]')

    expect(menuContent).not.toBeNull()
    expect(menuContent).toHaveClass(
      'w-max',
      'min-w-[min(11rem,calc(100vw-2rem))]',
      'max-w-[min(22rem,calc(100vw-2rem))]',
    )
    expect(menuContent).not.toHaveClass('w-(--anchor-width)', 'min-w-32')
    expect(item).toHaveClass('whitespace-normal', 'break-words')
  })
})
