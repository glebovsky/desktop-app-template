import { useTable } from '@tanstack/react-table'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'

import { Button } from './button'
import { Checkbox } from './checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu'
import {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
  DataTableView,
  DataTableViewOptions,
  dataTableFeatures,
} from './data-table'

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
          const next =
            typeof updater === 'function' ? updater(prev) : updater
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

  test('filters by searchColumn and displays empty state when no rows match', async () => {
    const user = userEvent.setup()

    render(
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
    expect(screen.getByText('No results.')).toBeVisible()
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
      <DataTable
        columns={baseColumns}
        data={[]}
        loading
        loadingRowCount={3}
      />,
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
    expect(screen.getByRole('button', { name: 'Go to next page' })).toBeEnabled()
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
})
