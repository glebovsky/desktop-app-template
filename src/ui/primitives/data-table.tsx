import {
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  type OnChangeFn,
  type PaginationState,
  type ReactTable,
  type RowData,
  type RowSelectionState,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type SortingState,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@ui/primitives/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@ui/primitives/empty'
import { Input } from '@ui/primitives/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/primitives/select'
import { Skeleton } from '@ui/primitives/skeleton'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableVariant,
} from '@ui/primitives/table'
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  EyeOffIcon,
  InboxIcon,
  MoreHorizontalIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import * as React from 'react'

const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: {
    includesString: filterFn_includesString,
  },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    text: sortFn_text,
  },
})

type DataTableFeatures = typeof dataTableFeatures

function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>()
}

const INTERACTIVE_ROW_TARGET_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="combobox"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="radio"]',
  '[role="searchbox"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="textbox"]',
  '[data-row-click-ignore]',
].join(', ')

function isEditableRowTarget(
  target: Element,
  rowElement: HTMLElement,
): boolean {
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true
  }
  const editableHost = target.closest('[contenteditable]')
  if (editableHost === null || !rowElement.contains(editableHost)) {
    return false
  }
  const value = editableHost.getAttribute('contenteditable')
  return value !== null && value.toLowerCase() !== 'false'
}

function isInteractiveRowTarget(
  target: EventTarget | null,
  rowElement: HTMLElement,
): boolean {
  if (!(target instanceof Node)) return false
  if (!rowElement.contains(target)) return true
  const targetElement =
    target instanceof Element ? target : target.parentElement
  if (targetElement === null || !rowElement.contains(targetElement)) {
    return false
  }
  if (isEditableRowTarget(targetElement, rowElement)) {
    return true
  }
  const interactive = targetElement.closest(INTERACTIVE_ROW_TARGET_SELECTOR)
  return interactive !== null && rowElement.contains(interactive)
}

interface DataTableEmptyStateConfig {
  title?: React.ReactNode
  description?: React.ReactNode
  icon?: React.ReactNode
  actions?: React.ReactNode
  variant?: React.ComponentProps<typeof Empty>['variant']
  className?: string
}

type DataTableEmptyState = React.ReactNode | DataTableEmptyStateConfig

function isEmptyStateConfig(
  value: DataTableEmptyState | undefined,
): value is DataTableEmptyStateConfig {
  if (typeof value !== 'object' || value === null) return false
  if (React.isValidElement(value) || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return false
  if ('$$typeof' in value || Symbol.iterator in value) return false
  if (typeof (value as { then?: unknown }).then === 'function') return false
  return true
}

function renderDataTableEmptyState(
  emptyState: DataTableEmptyState | undefined,
  isFilteredEmpty: boolean,
): React.ReactNode {
  const defaultIcon = isFilteredEmpty ? (
    <SearchXIcon aria-hidden="true" />
  ) : (
    <InboxIcon aria-hidden="true" />
  )
  const defaultTitle = isFilteredEmpty ? 'No matching results' : 'No results'
  const defaultDescription = isFilteredEmpty
    ? 'Try adjusting your search or filter criteria.'
    : 'There is no data to display yet.'

  if (emptyState === undefined) {
    return (
      <Empty className="gap-3 py-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">{defaultIcon}</EmptyMedia>
          <EmptyTitle>{defaultTitle}</EmptyTitle>
          <EmptyDescription>{defaultDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  if (typeof emptyState === 'string') {
    return (
      <Empty className="gap-3 py-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">{defaultIcon}</EmptyMedia>
          <EmptyTitle>{emptyState}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  if (isEmptyStateConfig(emptyState)) {
    const resolvedIcon =
      emptyState.icon !== undefined ? emptyState.icon : defaultIcon
    const resolvedTitle = emptyState.title ?? defaultTitle
    const resolvedDescription =
      emptyState.description !== undefined
        ? emptyState.description
        : emptyState.title !== undefined
          ? undefined
          : defaultDescription

    return (
      <Empty
        variant={emptyState.variant}
        className={cn('gap-3 py-6', emptyState.className)}
      >
        <EmptyHeader>
          {resolvedIcon !== null && resolvedIcon !== false ? (
            <EmptyMedia variant="icon">{resolvedIcon}</EmptyMedia>
          ) : null}
          <EmptyTitle>{resolvedTitle}</EmptyTitle>
          {resolvedDescription !== undefined &&
          resolvedDescription !== null &&
          resolvedDescription !== false ? (
            <EmptyDescription>{resolvedDescription}</EmptyDescription>
          ) : null}
        </EmptyHeader>
        {emptyState.actions !== undefined &&
        emptyState.actions !== null &&
        emptyState.actions !== false ? (
          <EmptyContent className="flex-row flex-wrap items-center justify-center gap-2 pt-1">
            {emptyState.actions}
          </EmptyContent>
        ) : null}
      </Empty>
    )
  }

  return emptyState
}

function DataTableToolbar({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="data-table-toolbar"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2',
        className,
      )}
      {...props}
    />
  )
}

interface DataTableColumnHeaderColumn {
  getCanSort?: () => boolean
  getIsSorted?: () => false | 'asc' | 'desc'
  toggleSorting?: (desc?: boolean, isMulti?: boolean) => void
  clearSorting?: () => void
  getCanHide?: () => boolean
  toggleVisibility?: (value?: boolean) => void
}

interface DataTableColumnHeaderProps extends React.ComponentProps<'div'> {
  column: DataTableColumnHeaderColumn
  title: string
}

function DataTableColumnHeader({
  column,
  title,
  className,
  ...props
}: DataTableColumnHeaderProps) {
  const canSort =
    typeof column.getCanSort === 'function' ? column.getCanSort() : false

  if (!canSort) {
    return (
      <div
        data-slot="data-table-column-header"
        className={cn(className)}
        {...props}
      >
        {title}
      </div>
    )
  }

  const sorted =
    typeof column.getIsSorted === 'function' ? column.getIsSorted() : false
  const canHide =
    typeof column.getCanHide === 'function' ? column.getCanHide() : false

  const sortIcon =
    sorted === 'desc' ? (
      <ArrowDownIcon className="size-3.5" aria-hidden="true" />
    ) : sorted === 'asc' ? (
      <ArrowUpIcon className="size-3.5" aria-hidden="true" />
    ) : (
      <ArrowUpDownIcon
        className="size-3.5 text-muted-foreground"
        aria-hidden="true"
      />
    )

  if (!canHide) {
    return (
      <div
        data-slot="data-table-column-header"
        className={cn('flex items-center', className)}
        {...props}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-description="Sortable"
          className="-ml-2.5 h-8"
          onClick={() => {
            if (sorted === 'desc') {
              if (column.clearSorting) column.clearSorting()
              else column.toggleSorting?.()
            } else {
              column.toggleSorting?.(sorted === 'asc')
            }
          }}
        >
          <span>{title}</span>
          {sortIcon}
        </Button>
      </div>
    )
  }

  return (
    <div
      data-slot="data-table-column-header"
      className={cn('flex items-center', className)}
      {...props}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-description="Sortable"
              className="-ml-2.5 h-8 data-[popup-open]:bg-accent"
            />
          }
        >
          <span>{title}</span>
          {sortIcon}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-36">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => column.toggleSorting?.(false)}>
              <ArrowUpIcon
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              Asc
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => column.toggleSorting?.(true)}>
              <ArrowDownIcon
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              Desc
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => column.toggleVisibility?.(false)}>
            <EyeOffIcon
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            Hide
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

interface DataTableViewOptionsProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>
  label?: string
  className?: string
}

function DataTableViewOptions<TData extends RowData>({
  table,
  label = 'Columns',
  className,
}: DataTableViewOptionsProps<TData>) {
  const hideableColumns = table
    .getAllColumns()
    .filter(
      (column) =>
        typeof column.accessorFn !== 'undefined' && column.getCanHide(),
    )

  if (hideableColumns.length === 0) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-slot="data-table-view-options"
            className={cn('ml-auto', className)}
          />
        }
      >
        <SlidersHorizontalIcon className="size-3.5" aria-hidden="true" />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {hideableColumns.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              className="capitalize"
              checked={column.getIsVisible()}
              onCheckedChange={(value) => column.toggleVisibility(!!value)}
            >
              {column.id}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const

interface DataTablePaginationProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>
  pageSizeOptions?: readonly number[]
  showSelectedCount?: boolean
  showPageSizeSelector?: boolean
  className?: string
}

function DataTablePagination<TData extends RowData>({
  table,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  showSelectedCount = false,
  showPageSizeSelector = true,
  className,
}: DataTablePaginationProps<TData>) {
  const pageSizeId = React.useId()
  const rawPageCount = table.getPageCount()
  const isUnknownPageCount = rawPageCount < 0
  const pageCount = Math.max(rawPageCount, 1)
  const pageIndex = table.state.pagination.pageIndex
  const pageSize = table.state.pagination.pageSize
  const currentPage = Math.min(pageIndex + 1, pageCount)
  const hasPages = rawPageCount > 0
  const canPrevious =
    (hasPages || isUnknownPageCount) && table.getCanPreviousPage()
  const canNext = (hasPages || isUnknownPageCount) && table.getCanNextPage()
  const canLast = hasPages && table.getCanNextPage()

  const resolvedPageSizeOptions = React.useMemo(() => {
    if (pageSizeOptions.includes(pageSize)) return pageSizeOptions
    return [...pageSizeOptions, pageSize].sort((a, b) => a - b)
  }, [pageSizeOptions, pageSize])

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-4',
        className,
      )}
    >
      <div className="flex-1 text-sm text-muted-foreground">
        {showSelectedCount ? (
          <span>
            {table.getFilteredSelectedRowModel().rows.length} of{' '}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-4 lg:gap-6">
        {showPageSizeSelector ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor={pageSizeId}
              className="text-sm font-medium text-muted-foreground"
            >
              Rows per page
            </label>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                if (value) table.setPageSize(Number(value))
              }}
            >
              <SelectTrigger
                id={pageSizeId}
                size="sm"
                aria-label="Rows per page"
                className="w-[70px] tabular-nums"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                <SelectGroup>
                  {resolvedPageSizeOptions.map((option) => (
                    <SelectItem
                      key={option}
                      value={String(option)}
                      className="tabular-nums"
                    >
                      {option}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="flex items-center justify-center text-sm font-medium tabular-nums">
          {isUnknownPageCount
            ? `Page ${pageIndex + 1}`
            : `Page ${currentPage} of ${pageCount}`}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Go to first page"
            onClick={() => table.setPageIndex(0)}
            disabled={!canPrevious}
          >
            <ChevronsLeftIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Go to previous page"
            onClick={() => table.previousPage()}
            disabled={!canPrevious}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Go to next page"
            onClick={() => table.nextPage()}
            disabled={!canNext}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Go to last page"
            onClick={() => table.setPageIndex(Math.max(rawPageCount - 1, 0))}
            disabled={!canLast}
          >
            <ChevronsRightIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}

interface DataTableViewProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData>
  variant?: TableVariant
  caption?: React.ReactNode
  loading?: boolean
  loadingRowCount?: number
  isFiltered?: boolean
  emptyState?: DataTableEmptyState
  filteredEmptyState?: DataTableEmptyState
  onRowClick?: (row: TData) => void
  className?: string
  containerClassName?: string
}

function DataTableView<TData extends RowData>({
  table,
  variant = 'bordered',
  caption,
  loading = false,
  loadingRowCount = 5,
  isFiltered = false,
  emptyState,
  filteredEmptyState,
  onRowClick,
  className,
  containerClassName,
}: DataTableViewProps<TData>) {
  const visibleLeafColumns = table.getVisibleLeafColumns()
  const visibleColumnCount = Math.max(visibleLeafColumns.length, 1)
  const loadingRowIds = React.useMemo(
    () =>
      Array.from({ length: loadingRowCount }, (_, n) => `loading-row-${n + 1}`),
    [loadingRowCount],
  )
  const loadingColumnIds =
    visibleLeafColumns.length > 0
      ? visibleLeafColumns.map((column) => column.id)
      : ['loading-col-1']
  const rows = table.getRowModel().rows
  const columnFilters = table.state.columnFilters ?? []
  const hasActiveFilters = columnFilters.some((filter) => {
    if (filter.value === undefined || filter.value === null) return false
    if (typeof filter.value === 'string') return filter.value.trim().length > 0
    if (Array.isArray(filter.value)) return filter.value.length > 0
    return true
  })
  const filteredRowCount = table.getFilteredRowModel().rows.length
  const isFilteredEmpty =
    rows.length === 0 &&
    filteredRowCount === 0 &&
    (isFiltered || hasActiveFilters || table.getCoreRowModel().rows.length > 0)
  const activeEmptyState =
    isFilteredEmpty && filteredEmptyState !== undefined
      ? filteredEmptyState
      : emptyState

  return (
    <Table
      variant={variant}
      className={className}
      containerClassName={containerClassName}
    >
      {caption ? <TableCaption>{caption}</TableCaption> : null}
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const sorted = header.column.getIsSorted()
              const ariaSort =
                sorted === 'asc'
                  ? 'ascending'
                  : sorted === 'desc'
                    ? 'descending'
                    : undefined

              return (
                <TableHead
                  key={header.id}
                  colSpan={header.colSpan}
                  aria-sort={ariaSort}
                >
                  {header.isPlaceholder ? null : (
                    <table.FlexRender header={header} />
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {loading ? (
          loadingRowIds.map((rowId) => (
            <TableRow key={rowId}>
              {loadingColumnIds.map((columnId) => (
                <TableCell key={`${rowId}-${columnId}`}>
                  <Skeleton className="h-4 w-full" />
                </TableCell>
              ))}
            </TableRow>
          ))
        ) : rows.length > 0 ? (
          rows.map((row) => (
            <TableRow
              key={row.id}
              data-state={row.getIsSelected() ? 'selected' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={
                onRowClick
                  ? 'cursor-pointer outline-none focus-visible:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid'
                  : undefined
              }
              onClick={
                onRowClick
                  ? (event) => {
                      if (
                        event.defaultPrevented ||
                        isInteractiveRowTarget(
                          event.target,
                          event.currentTarget,
                        )
                      ) {
                        return
                      }
                      onRowClick(row.original)
                    }
                  : undefined
              }
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') {
                        return
                      }
                      if (
                        event.defaultPrevented ||
                        event.altKey ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.nativeEvent.isComposing ||
                        isInteractiveRowTarget(
                          event.target,
                          event.currentTarget,
                        )
                      ) {
                        return
                      }
                      if (event.key === ' ') {
                        event.preventDefault()
                      }
                      if (event.repeat) {
                        return
                      }
                      onRowClick(row.original)
                    }
                  : undefined
              }
            >
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))
        ) : (
          <TableRow className="hover:bg-transparent">
            <TableCell
              colSpan={visibleColumnCount}
              className="p-4 whitespace-normal"
            >
              {renderDataTableEmptyState(activeEmptyState, isFilteredEmpty)}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}

interface DataTableProps<TData extends RowData> {
  // biome-ignore lint/suspicious/noExplicitAny: TanStack column definitions carry heterogeneous cell value types.
  columns: ColumnDef<DataTableFeatures, TData, any>[]
  data: TData[]
  variant?: TableVariant
  className?: string
  tableClassName?: string
  caption?: React.ReactNode
  getRowId?: (originalRow: TData, index: number) => string

  searchColumn?: string
  searchPlaceholder?: string
  toolbarActions?: React.ReactNode
  enableColumnVisibility?: boolean

  enablePagination?: boolean
  pageSize?: number
  pageSizeOptions?: readonly number[]

  enableRowSelection?: boolean
  rowSelection?: RowSelectionState
  onRowSelectionStateChange?: OnChangeFn<RowSelectionState>
  onRowSelectionChange?: (selectedRows: TData[]) => void

  onRowClick?: (row: TData) => void

  loading?: boolean
  loadingRowCount?: number
  isFiltered?: boolean
  emptyState?: DataTableEmptyState
  filteredEmptyState?: DataTableEmptyState

  manualPagination?: boolean
  manualSorting?: boolean
  manualFiltering?: boolean
  rowCount?: number
  pageCount?: number

  pagination?: PaginationState
  onPaginationChange?: OnChangeFn<PaginationState>
  sorting?: SortingState
  onSortingChange?: OnChangeFn<SortingState>
  columnFilters?: ColumnFiltersState
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>
  columnVisibility?: ColumnVisibilityState
  onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>
}

function DataTable<TData extends RowData>({
  columns,
  data,
  variant = 'bordered',
  className,
  tableClassName,
  caption,
  getRowId,
  searchColumn,
  searchPlaceholder = 'Filter...',
  toolbarActions,
  enableColumnVisibility = false,
  enablePagination = true,
  pageSize = 10,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  enableRowSelection = false,
  rowSelection: controlledRowSelection,
  onRowSelectionStateChange,
  onRowSelectionChange,
  onRowClick,
  loading = false,
  loadingRowCount = 5,
  isFiltered = false,
  emptyState,
  filteredEmptyState,
  manualPagination = false,
  manualSorting = false,
  manualFiltering = false,
  rowCount,
  pageCount,
  pagination: controlledPagination,
  onPaginationChange: controlledOnPaginationChange,
  sorting: controlledSorting,
  onSortingChange: controlledOnSortingChange,
  columnFilters: controlledColumnFilters,
  onColumnFiltersChange: controlledOnColumnFiltersChange,
  columnVisibility: controlledColumnVisibility,
  onColumnVisibilityChange: controlledOnColumnVisibilityChange,
}: DataTableProps<TData>) {
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([])
  const [internalColumnFilters, setInternalColumnFilters] =
    React.useState<ColumnFiltersState>([])
  const [internalColumnVisibility, setInternalColumnVisibility] =
    React.useState<ColumnVisibilityState>({})
  const [internalRowSelection, setInternalRowSelection] =
    React.useState<RowSelectionState>({})
  const [internalPagination, setInternalPagination] =
    React.useState<PaginationState>({
      pageIndex: 0,
      pageSize,
    })

  React.useEffect(() => {
    setInternalPagination((prev) => {
      const nextSize = Math.max(1, pageSize)
      const topRowIndex = prev.pageSize * prev.pageIndex
      const nextIndex = Math.floor(topRowIndex / nextSize)
      return prev.pageSize === nextSize && prev.pageIndex === nextIndex
        ? prev
        : { pageIndex: nextIndex, pageSize: nextSize }
    })
  }, [pageSize])

  const sorting = controlledSorting ?? internalSorting
  const columnFilters = controlledColumnFilters ?? internalColumnFilters
  const columnVisibility =
    controlledColumnVisibility ?? internalColumnVisibility
  const rowSelection = controlledRowSelection ?? internalRowSelection
  const effectivePagination: PaginationState = enablePagination
    ? (controlledPagination ?? internalPagination)
    : { pageIndex: 0, pageSize: Math.max(data.length, 1) }

  const tableRef = React.useRef<ReactTable<DataTableFeatures, TData> | null>(
    null,
  )

  const handleRowSelectionChange: OnChangeFn<RowSelectionState> = (updater) => {
    const next = typeof updater === 'function' ? updater(rowSelection) : updater
    if (controlledRowSelection === undefined) {
      setInternalRowSelection(next)
    }
    onRowSelectionStateChange?.(updater)
    if (onRowSelectionChange) {
      const currentTable = tableRef.current
      if (currentTable) {
        const selectedRows = currentTable
          .getCoreRowModel()
          .rows.filter((row) => Boolean(next[row.id]))
          .map((row) => row.original)
        onRowSelectionChange(selectedRows)
      }
    }
  }

  const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
    if (controlledSorting === undefined) {
      setInternalSorting(updater)
    }
    controlledOnSortingChange?.(updater)
  }

  const handleColumnFiltersChange: OnChangeFn<ColumnFiltersState> = (
    updater,
  ) => {
    if (controlledColumnFilters === undefined) {
      setInternalColumnFilters(updater)
    }
    controlledOnColumnFiltersChange?.(updater)
  }

  const handleColumnVisibilityChange: OnChangeFn<ColumnVisibilityState> = (
    updater,
  ) => {
    if (controlledColumnVisibility === undefined) {
      setInternalColumnVisibility(updater)
    }
    controlledOnColumnVisibilityChange?.(updater)
  }

  const handlePaginationChange: OnChangeFn<PaginationState> = (updater) => {
    if (controlledPagination === undefined) {
      setInternalPagination(updater)
    }
    controlledOnPaginationChange?.(updater)
  }

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId,
    enableRowSelection,
    manualPagination,
    manualSorting,
    manualFiltering,
    rowCount,
    pageCount,
    onSortingChange: handleSortingChange,
    onColumnFiltersChange: handleColumnFiltersChange,
    onColumnVisibilityChange: handleColumnVisibilityChange,
    onRowSelectionChange: handleRowSelectionChange,
    onPaginationChange: handlePaginationChange,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination: effectivePagination,
    },
  })

  tableRef.current = table

  const searchColumnInstance = searchColumn
    ? table.getColumn(searchColumn)
    : undefined
  const showToolbar = Boolean(
    searchColumnInstance || toolbarActions || enableColumnVisibility,
  )
  const cardInsetClass =
    variant === 'card' ? 'px-(--card-spacing,1rem)' : undefined

  return (
    <div
      data-slot="data-table"
      data-variant={variant}
      className={cn('grid w-full gap-3', className)}
    >
      {showToolbar ? (
        <DataTableToolbar className={cardInsetClass}>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {searchColumnInstance ? (
              <Input
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                value={(searchColumnInstance.getFilterValue() as string) ?? ''}
                onChange={(event) =>
                  searchColumnInstance.setFilterValue(event.target.value)
                }
                className="h-8 w-full max-w-xs"
              />
            ) : null}
            {toolbarActions}
          </div>
          {enableColumnVisibility ? (
            <DataTableViewOptions table={table} />
          ) : null}
        </DataTableToolbar>
      ) : null}

      <DataTableView
        table={table}
        variant={variant}
        caption={caption}
        loading={loading}
        loadingRowCount={loadingRowCount}
        isFiltered={isFiltered}
        emptyState={emptyState}
        filteredEmptyState={filteredEmptyState}
        onRowClick={onRowClick}
        className={tableClassName}
      />

      {enablePagination ? (
        <DataTablePagination
          table={table}
          pageSizeOptions={pageSizeOptions}
          showSelectedCount={enableRowSelection}
          className={cardInsetClass}
        />
      ) : null}
    </div>
  )
}

interface DataTableRowAction {
  readonly id: string
  readonly label: string
  readonly ariaLabel?: string
  readonly icon?: React.ReactNode
  readonly render?: React.ReactElement
  readonly onSelect?: () => void
  readonly destructive?: boolean
  readonly disabled?: boolean
  readonly testId?: string
}

interface DataTableRowActionsProps {
  readonly actions: readonly DataTableRowAction[]
  readonly menuLabel?: string
}

/**
 * Standard table `Actions` cell renderer:
 * - 1 action: small secondary button (`size="sm" variant="secondary"`).
 * - 2+ actions: `DropdownMenu` triggered by a `variant="ghost"` 3-dots icon button.
 */
function DataTableRowActions({
  actions,
  menuLabel = 'Row actions',
}: DataTableRowActionsProps) {
  if (actions.length === 0) return null

  if (actions.length === 1) {
    const [action] = actions
    if (action.render) {
      return (
        <Button
          variant="secondary"
          size="sm"
          nativeButton={false}
          disabled={action.disabled}
          data-testid={action.testId}
          aria-label={action.ariaLabel}
          onClick={(event) => {
            event.stopPropagation()
            action.onSelect?.()
          }}
          render={action.render}
        >
          {action.icon}
          <span>{action.label}</span>
        </Button>
      )
    }

    return (
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={action.disabled}
        data-testid={action.testId}
        aria-label={action.ariaLabel}
        onClick={(event) => {
          event.stopPropagation()
          action.onSelect?.()
        }}
      >
        {action.icon}
        <span>{action.label}</span>
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={menuLabel}
            onClick={(event) => {
              event.stopPropagation()
            }}
          />
        }
      >
        <MoreHorizontalIcon className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-max min-w-[min(11rem,calc(100vw-2rem))] max-w-[min(22rem,calc(100vw-2rem))]"
      >
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.id}
            disabled={action.disabled}
            variant={action.destructive ? 'destructive' : 'default'}
            data-testid={action.testId}
            className="whitespace-normal break-words"
            render={action.render}
            onClick={(event) => {
              event.stopPropagation()
              action.onSelect?.()
            }}
          >
            {action.icon}
            <span className="min-w-0">{action.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
  type DataTableColumnHeaderProps,
  type DataTableEmptyState,
  type DataTableEmptyStateConfig,
  type DataTableFeatures,
  DataTablePagination,
  type DataTablePaginationProps,
  type DataTableProps,
  type DataTableRowAction,
  DataTableRowActions,
  type DataTableRowActionsProps,
  DataTableToolbar,
  DataTableView,
  DataTableViewOptions,
  type DataTableViewOptionsProps,
  type DataTableViewProps,
  dataTableFeatures,
}
