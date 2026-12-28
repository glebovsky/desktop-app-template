import { useCloseGuard } from '@app/close-guard/use-close-guard'
import { useIsMobile } from '@ui/hooks/use-mobile'
import { formatDate, parseIsoDateLocal, toIsoDateString } from '@ui/lib/date'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@ui/primitives/accordion'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@ui/primitives/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui/primitives/alert-dialog'
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from '@ui/primitives/attachment'
import { Avatar, AvatarFallback } from '@ui/primitives/avatar'
import { Badge } from '@ui/primitives/badge'
import { Button } from '@ui/primitives/button'
import { ButtonGroup } from '@ui/primitives/button-group'
import { Calendar } from '@ui/primitives/calendar'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import { Checkbox } from '@ui/primitives/checkbox'
import {
  createDataTableColumnHelper,
  DataTable,
  DataTableColumnHeader,
} from '@ui/primitives/data-table'
import { DatePicker } from '@ui/primitives/date-picker'
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@ui/primitives/dialog'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@ui/primitives/drawer'
import {
  DropdownMenu,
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
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@ui/primitives/field'
import { Input } from '@ui/primitives/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@ui/primitives/input-group'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@ui/primitives/item'
import { Label } from '@ui/primitives/label'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@ui/primitives/pagination'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@ui/primitives/popover'
import { RadioGroup, RadioGroupItem } from '@ui/primitives/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/primitives/select'
import { Separator } from '@ui/primitives/separator'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@ui/primitives/sheet'
import { Skeleton } from '@ui/primitives/skeleton'
import { Slider } from '@ui/primitives/slider'
import { toast } from '@ui/primitives/sonner'
import { Switch } from '@ui/primitives/switch'
import type { TableVariant } from '@ui/primitives/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@ui/primitives/tabs'
import { Textarea } from '@ui/primitives/textarea'
import { Toggle } from '@ui/primitives/toggle'
import { ToggleGroup, ToggleGroupItem } from '@ui/primitives/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import { Page, PageHeader } from '@ui/shell/page-layout'
import {
  ActivityIcon,
  AlertCircleIcon,
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircle2Icon,
  FileArchiveIcon,
  FileCodeIcon,
  FileTextIcon,
  FolderPlusIcon,
  HomeIcon,
  InboxIcon,
  InfoIcon,
  LayersIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TerminalIcon,
  XIcon,
} from 'lucide-react'
import { useId, useState } from 'react'

import { ThemePreviewBar } from '../components/theme-preview-bar'

const activityBars = [
  { label: 'Mon', value: 54, height: '54%', color: 'var(--chart-1)' },
  { label: 'Tue', value: 78, height: '78%', color: 'var(--chart-2)' },
  { label: 'Wed', value: 64, height: '64%', color: 'var(--chart-3)' },
  { label: 'Thu', value: 92, height: '92%', color: 'var(--accent)' },
  { label: 'Fri', value: 71, height: '71%', color: 'var(--chart-4)' },
  { label: 'Sat', value: 46, height: '46%', color: 'var(--chart-5)' },
] as const

const profileOptions = [
  { value: 'production', label: 'Production' },
  { value: 'staging', label: 'Staging' },
  { value: 'local', label: 'Local Sandbox' },
] as const

const densityOptions = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
  { value: 'relaxed', label: 'Relaxed' },
] as const

const recentEvents = [
  {
    id: 'evt-1',
    initials: 'DS',
    title: 'Design tokens synchronized',
    meta: 'tokens.css · 2m ago',
    icon: SparklesIcon,
  },
  {
    id: 'evt-2',
    initials: 'RS',
    title: 'Atomic file backup verified',
    meta: 'safe_file_store.rs · 14m ago',
    icon: ShieldCheckIcon,
  },
  {
    id: 'evt-3',
    initials: 'CI',
    title: 'Playwright smoke suite passed',
    meta: 'e2e/smoke.spec.ts · 38m ago',
    icon: CheckCircle2Icon,
  },
] as const

const previewNavPrimary = [
  { id: 'overview', label: 'Overview', badge: '4', icon: HomeIcon },
  { id: 'inbox', label: 'Inbox', badge: '12', icon: InboxIcon },
  { id: 'modules', label: 'Modules', badge: '3', icon: LayersIcon },
] as const

const previewNavSecondary = [
  { id: 'activity', label: 'Activity', icon: ActivityIcon },
  { id: 'console', label: 'Console', icon: TerminalIcon },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
] as const

const inspectorChecks = [
  {
    id: 'layer-tokens',
    title: 'Visual Tokens',
    path: 'src/theme/base-tokens.css',
    detail:
      'Upstream-synced OKLCH surfaces, borders, radii, motion timings, and built-in palettes.',
  },
  {
    id: 'layer-overrides',
    title: 'App Overrides',
    path: 'src/theme/tokens.css',
    detail:
      'Protected by .templatesyncignore so brand accents and custom palettes survive syncs.',
  },
  {
    id: 'layer-adapter',
    title: 'UI-Kit Adapter',
    path: 'src/theme/adapters/shadcn.css',
    detail:
      'Maps semantic tokens to primitive CSS variables and desktop window chrome rules.',
  },
  {
    id: 'layer-boundaries',
    title: 'Architecture Boundaries',
    path: 'src/test/architecture-boundary.test.ts',
    detail:
      'AST tests keep src/app and src/platform UI-agnostic and src/features platform-agnostic.',
  },
  {
    id: 'layer-routing',
    title: 'Thin Route Adapters',
    path: 'src/routes/__root.tsx',
    detail:
      'File-based TanStack Router routes delegate directly to feature pages and AppShell.',
  },
  {
    id: 'layer-capabilities',
    title: 'Least-Privilege Capabilities',
    path: 'src-tauri/capabilities/default.json',
    detail:
      'Pinned allowlist scoped to the main window without broad fs, shell, or opener grants.',
  },
  {
    id: 'layer-csp',
    title: 'Strict CSP Parity',
    path: 'src-tauri/tauri.conf.json',
    detail:
      'Web builds inject the same script-src and connect-src policy enforced by Tauri webviews.',
  },
  {
    id: 'layer-scroll',
    title: 'Sticky Sheet Regions',
    path: 'src/ui/primitives/sheet.tsx',
    detail:
      'SheetHeader and SheetFooter stay pinned while SheetBody scrolls independently.',
  },
  {
    id: 'layer-close-guard',
    title: 'Unsaved Close Guard',
    path: 'src/app/services/close-guard-service.ts',
    detail:
      'Coordinates browser beforeunload prompts and desktop window close confirmation dialogs.',
  },
  {
    id: 'layer-logging',
    title: 'Structured Logging',
    path: 'src/app/services/log-service.ts',
    detail:
      'Captures render errors, uncaught exceptions, and unhandled rejections in console and logs.',
  },
] as const

interface GalleryAttachment {
  id: string
  name: string
  description: string
  state: 'idle' | 'uploading' | 'processing' | 'error' | 'done'
  kind: 'code' | 'document' | 'archive'
}

const initialAttachments: GalleryAttachment[] = [
  {
    id: 'att-1',
    name: 'schema-migration.sql',
    description: '18.4 KB · Ready',
    state: 'done',
    kind: 'code',
  },
  {
    id: 'att-2',
    name: 'release-notes.pdf',
    description: '1.2 MB · Verifying…',
    state: 'uploading',
    kind: 'document',
  },
  {
    id: 'att-3',
    name: 'corrupt-snapshot.zip',
    description: 'Checksum mismatch',
    state: 'error',
    kind: 'archive',
  },
]

const retentionOptions = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
] as const

const syncDrawerSnapPoints = ['22rem', 1]

const drawerSyncWindows = [
  {
    value: 'now',
    label: 'Immediate sync',
    description: 'Run verification right away in the background.',
    badge: 'Fastest',
  },
  {
    value: 'idle',
    label: 'Next idle slot',
    description: 'Wait until workspace activity pauses for 5 minutes.',
  },
  {
    value: 'nightly',
    label: 'Nightly archive',
    description: 'Bundle snapshots once daily at 02:00 local time.',
  },
] as const

interface GalleryRelease {
  readonly id: string
  readonly release: string
  readonly channel: 'stable' | 'beta' | 'canary'
  readonly status: 'verified' | 'building' | 'failed'
  readonly durationSec: number
  readonly target: string
}

const galleryReleases: GalleryRelease[] = [
  {
    id: 'rel-1',
    release: 'v2.4.0',
    channel: 'stable',
    status: 'verified',
    durationSec: 118,
    target: 'macOS arm64',
  },
  {
    id: 'rel-2',
    release: 'v2.4.1-beta.1',
    channel: 'beta',
    status: 'verified',
    durationSec: 132,
    target: 'Windows x64',
  },
  {
    id: 'rel-3',
    release: 'v2.4.1-beta.2',
    channel: 'beta',
    status: 'building',
    durationSec: 94,
    target: 'Linux AppImage',
  },
  {
    id: 'rel-4',
    release: 'v2.5.0-canary.1',
    channel: 'canary',
    status: 'failed',
    durationSec: 67,
    target: 'macOS universal',
  },
  {
    id: 'rel-5',
    release: 'v2.3.9',
    channel: 'stable',
    status: 'verified',
    durationSec: 124,
    target: 'Web SPA',
  },
  {
    id: 'rel-6',
    release: 'v2.3.8',
    channel: 'stable',
    status: 'verified',
    durationSec: 115,
    target: 'macOS arm64',
  },
]

const releaseColumnHelper = createDataTableColumnHelper<GalleryRelease>()

const releaseColumns = releaseColumnHelper.columns([
  releaseColumnHelper.display({
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        indeterminate={
          table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all releases"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label={`Select ${row.original.release}`}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  }),
  releaseColumnHelper.accessor('release', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Release" />
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs font-medium">
        {row.original.release}
      </span>
    ),
    enableHiding: false,
  }),
  releaseColumnHelper.accessor('channel', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Channel" />
    ),
    cell: ({ row }) => (
      <Badge variant="secondary" className="capitalize">
        {row.original.channel}
      </Badge>
    ),
  }),
  releaseColumnHelper.accessor('status', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Status" />
    ),
    cell: ({ row }) => {
      const status = row.original.status
      const badgeVariant =
        status === 'verified'
          ? 'success'
          : status === 'failed'
            ? 'destructive'
            : 'info'
      return (
        <Badge variant={badgeVariant} className="capitalize">
          {status}
        </Badge>
      )
    },
  }),
  releaseColumnHelper.accessor('target', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Target" />
    ),
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.target}</span>
    ),
  }),
  releaseColumnHelper.accessor('durationSec', {
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title="Duration"
        className="justify-end"
      />
    ),
    cell: ({ row }) => (
      <div className="text-right font-mono text-xs tabular-nums">
        {row.original.durationSec}s
      </div>
    ),
  }),
  releaseColumnHelper.display({
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Actions for ${row.original.release}`}
              />
            }
          >
            <MoreHorizontalIcon className="size-3.5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Release actions</DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() =>
                  toast('Inspecting build manifest', {
                    description: `${row.original.release} (${row.original.target})`,
                  })
                }
              >
                Inspect manifest
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  toast.success('Checksum verified', {
                    description: row.original.release,
                  })
                }
              >
                Verify signature
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
  }),
])

const paginationTotalPages = 5

export function ComponentsGalleryPage() {
  const [profile, setProfile] = useState<string>('production')
  const [budget, setBudget] = useState('256')
  const [notes, setNotes] = useState(
    'Atomic writes with SHA-256 baseline check and .bak rotation.',
  )
  const [density, setDensity] = useState<string>('comfortable')
  const [autoSync, setAutoSync] = useState(true)
  const [reducedGlow, setReducedGlow] = useState(false)
  const [simulateUnsavedChanges, setSimulateUnsavedChanges] = useState(false)
  const [activeNavId, setActiveNavId] = useState<string>('overview')
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [summaryRange, setSummaryRange] = useState<'7d' | '30d' | '90d'>('30d')
  const [selectedDateIso, setSelectedDateIso] = useState<string>('2026-12-15')
  const selectedDate = parseIsoDateLocal(selectedDateIso)
  const [attachments, setAttachments] =
    useState<GalleryAttachment[]>(initialAttachments)
  const [filterQuery, setFilterQuery] = useState('')
  const [retention, setRetention] = useState('30d')
  const [includeSymbols, setIncludeSymbols] = useState(true)
  const [verifyChecksum, setVerifyChecksum] = useState(true)
  const [concurrency, setConcurrency] = useState<number>(6)
  const [viewMode, setViewMode] = useState<string[]>(['grid'])
  const [toolbarPinned, setToolbarPinned] = useState(false)
  const isMobile = useIsMobile()
  const [galleryPage, setGalleryPage] = useState(1)
  const [tableVariant, setTableVariant] = useState<TableVariant>('card')
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false)
  const [snapDrawerOpen, setSnapDrawerOpen] = useState(false)
  const [confirmedSyncWindow, setConfirmedSyncWindow] = useState<string>('now')
  const [draftSyncWindow, setDraftSyncWindow] = useState<string>('now')

  const profileId = useId()
  const budgetId = useId()
  const notesId = useId()
  const densityId = useId()
  const autoSyncId = useId()
  const reducedGlowId = useId()
  const unsavedChangesId = useId()
  const filterId = useId()
  const symbolsId = useId()
  const checksumId = useId()
  const retentionIdPrefix = useId()
  const maintenanceDateId = useId()
  const syncWindowIdPrefix = useId()
  const syncDrawerTitleId = useId()
  const snapDrawerTitleId = useId()

  function handleSyncDrawerOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraftSyncWindow(confirmedSyncWindow)
    }
    setSyncDrawerOpen(nextOpen)
  }

  function handleSnapDrawerOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraftSyncWindow(confirmedSyncWindow)
    }
    setSnapDrawerOpen(nextOpen)
  }

  useCloseGuard(simulateUnsavedChanges)

  const summaryMultiplier =
    summaryRange === '7d' ? 1 : summaryRange === '30d' ? 4 : 12

  return (
    <Page width="wide" data-testid="design-system-components">
      <ThemePreviewBar showToastTriggers />

      <PageHeader
        eyebrow="Design System Gallery"
        title="Composed App Preview"
        description={
          <>
            A realistic bento gallery of composed application surfaces built
            exclusively with{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              src/ui/primitives/*
            </code>{' '}
            and semantic tokens from{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              src/theme/tokens.css
            </code>
            .
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {/* Column 1 */}
        <div className="grid gap-4">
          {/* 1. Activity / Bar Chart Card */}
          <Card data-testid="gallery-card-activity">
            <CardHeader>
              <CardTitle>Weekly Activity</CardTitle>
              <CardDescription>
                Tokenized chart series driven by <code>--chart-1..5</code>.
              </CardDescription>
              <CardAction>
                <Badge variant="secondary" className="font-mono tabular-nums">
                  +18.4%
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
              <figure
                className="grid h-36 grid-cols-6 items-end gap-2 rounded-lg border bg-muted/30 p-3"
                aria-label="Weekly activity bar chart"
              >
                {activityBars.map((bar) => (
                  <Tooltip key={bar.label}>
                    <TooltipTrigger
                      render={
                        <div className="flex h-full flex-col items-center justify-end gap-1.5" />
                      }
                    >
                      <div
                        className="w-full rounded-t-md transition-opacity hover:opacity-85"
                        style={{
                          height: bar.height,
                          backgroundColor: bar.color,
                        }}
                      />
                      <span className="text-[11px] text-muted-foreground">
                        {bar.label}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {bar.label}: {bar.value} operations
                    </TooltipContent>
                  </Tooltip>
                ))}
              </figure>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border bg-muted/30 p-2.5">
                  <p className="text-xs text-muted-foreground">Peak day</p>
                  <p className="text-lg font-semibold tabular-nums">92 ops</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-2.5">
                  <p className="text-xs text-muted-foreground">Avg latency</p>
                  <p className="text-lg font-semibold tabular-nums">14 ms</p>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                className="w-full"
                onClick={() =>
                  toast('Activity report exported', {
                    description: 'Generated summary for the last 6 days.',
                  })
                }
              >
                Export Activity Report
              </Button>
            </CardFooter>
          </Card>

          {/* 5. Key-Value Summary Card */}
          <Card data-testid="gallery-card-summary">
            <CardHeader>
              <CardTitle>Storage & Snapshot</CardTitle>
              <CardDescription>
                Hero metric with tabular key-value breakdown.
              </CardDescription>
              <CardAction>
                <Badge variant="secondary" className="gap-1.5">
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  Healthy
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-semibold tracking-tight tabular-nums">
                  {(128.4 * summaryMultiplier).toFixed(1)} MB
                </span>
                <ButtonGroup>
                  {(['7d', '30d', '90d'] as const).map((range) => (
                    <Button
                      key={range}
                      type="button"
                      size="xs"
                      variant={summaryRange === range ? 'default' : 'outline'}
                      onClick={() => setSummaryRange(range)}
                    >
                      {range}
                    </Button>
                  ))}
                </ButtonGroup>
              </div>

              <Separator />

              <dl className="grid gap-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Active documents</dt>
                  <dd className="font-mono text-xs font-medium tabular-nums">
                    {14 * summaryMultiplier}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Atomic backups</dt>
                  <dd className="font-mono text-xs font-medium tabular-nums">
                    {6 * summaryMultiplier}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Integrity hash</dt>
                  <dd className="font-mono text-xs text-muted-foreground">
                    SHA-256
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-muted-foreground">
                Verified on every desktop save before replacing the target file.
              </p>
            </CardContent>
          </Card>

          {/* 4. Empty State Card (Empty + AlertDialog + Sheet + Dialog) */}
          <Card data-testid="gallery-card-empty">
            <CardContent className="p-0">
              <Empty className="gap-3 py-6">
                <EmptyHeader>
                  <EmptyMedia
                    variant="icon"
                    className="size-11 rounded-xl border text-muted-foreground"
                  >
                    <FolderPlusIcon className="size-5" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle
                    className="text-base"
                    render={<h2>No workspace snapshots yet</h2>}
                  />
                  <EmptyDescription className="text-xs">
                    Create your first local snapshot or inspect the quick-start
                    drawer to preview overlay surfaces.
                  </EmptyDescription>
                </EmptyHeader>

                <EmptyContent className="flex-row flex-wrap items-center justify-center gap-2 pt-1">
                  <AlertDialog>
                    <AlertDialogTrigger render={<Button size="sm" />}>
                      Create Snapshot
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Create local snapshot?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          This writes a verified backup beside your active
                          workspace file using atomic replacement.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() =>
                            toast.success('Snapshot created', {
                              description: 'SHA-256 checksum recorded.',
                            })
                          }
                        >
                          Confirm
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <Sheet>
                    <SheetTrigger
                      render={<Button variant="outline" size="sm" />}
                    >
                      Open Drawer
                    </SheetTrigger>
                    <SheetContent data-testid="gallery-inspector-sheet">
                      <SheetHeader>
                        <SheetTitle>Template Inspector</SheetTitle>
                        <SheetDescription>
                          Slide-over drawers inherit popover surfaces, border
                          hairlines, and motion timings from tokens.css.
                        </SheetDescription>
                      </SheetHeader>
                      <SheetBody className="grid gap-3 text-sm text-muted-foreground">
                        <p>
                          Use <code>Sheet</code> for secondary inspectors,
                          detail views, or contextual forms without leaving the
                          current route.
                        </p>
                        <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs text-foreground">
                          src/ui/primitives/sheet.tsx
                        </div>
                        <div className="grid gap-2.5">
                          {inspectorChecks.map((check) => (
                            <div
                              key={check.id}
                              data-testid={`inspector-check-${check.id}`}
                              className="grid gap-1 rounded-lg border bg-muted/25 p-3"
                            >
                              <div className="font-medium text-foreground">
                                {check.title}
                              </div>
                              <div className="font-mono text-xs text-foreground/80">
                                {check.path}
                              </div>
                              <p className="text-xs leading-relaxed">
                                {check.detail}
                              </p>
                            </div>
                          ))}
                        </div>
                      </SheetBody>
                      <SheetFooter>
                        <Button
                          onClick={() => toast('Inspector action triggered')}
                        >
                          Run Check
                        </Button>
                      </SheetFooter>
                    </SheetContent>
                  </Sheet>

                  <Dialog>
                    <DialogTrigger
                      render={<Button variant="outline" size="sm" />}
                    >
                      Open Dialog
                    </DialogTrigger>
                    <DialogContent
                      showCloseButton
                      data-testid="gallery-scrollable-dialog"
                    >
                      <DialogHeader>
                        <DialogTitle>Architecture Checklist</DialogTitle>
                        <DialogDescription>
                          Modal dialogs keep their header and footer pinned
                          while DialogBody scrolls independently.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogBody className="grid gap-3 text-sm text-muted-foreground">
                        <p>
                          Use <code>Dialog</code> for focused forms, checklists,
                          or detail previews with bounded height and contained
                          scrolling.
                        </p>
                        <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs text-foreground">
                          src/ui/primitives/dialog.tsx
                        </div>
                        <div className="grid gap-2.5">
                          {inspectorChecks.map((check) => (
                            <div
                              key={check.id}
                              data-testid={`dialog-check-${check.id}`}
                              className="grid gap-1 rounded-lg border bg-muted/25 p-3"
                            >
                              <div className="font-medium text-foreground">
                                {check.title}
                              </div>
                              <div className="font-mono text-xs text-foreground/80">
                                {check.path}
                              </div>
                              <p className="text-xs leading-relaxed">
                                {check.detail}
                              </p>
                            </div>
                          ))}
                        </div>
                      </DialogBody>
                      <DialogFooter>
                        <DialogClose render={<Button variant="outline" />}>
                          Cancel
                        </DialogClose>
                        <Button
                          onClick={() => toast('Dialog checklist confirmed')}
                        >
                          Confirm
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>

                  <Drawer
                    open={syncDrawerOpen}
                    onOpenChange={handleSyncDrawerOpenChange}
                    showSwipeHandle={isMobile}
                    swipeDirection={isMobile ? 'down' : 'right'}
                  >
                    <DrawerTrigger
                      render={<Button variant="outline" size="sm" />}
                    >
                      Swipe Drawer
                    </DrawerTrigger>
                    <DrawerContent data-testid="gallery-swipe-drawer">
                      <DrawerHeader>
                        <DrawerTitle id={syncDrawerTitleId}>
                          Schedule snapshot sync
                        </DrawerTitle>
                        <DrawerDescription>
                          Choose a sync schedule and confirm, or swipe to
                          dismiss.
                        </DrawerDescription>
                      </DrawerHeader>
                      <div className="min-h-0 flex-1 scroll-fade overflow-y-auto p-4">
                        <RadioGroup
                          aria-labelledby={syncDrawerTitleId}
                          value={draftSyncWindow}
                          onValueChange={setDraftSyncWindow}
                          className="gap-2"
                        >
                          {drawerSyncWindows.map((option) => {
                            const optionId = `${syncWindowIdPrefix}-${option.value}`
                            return (
                              <FieldLabel key={option.value} htmlFor={optionId}>
                                <Field orientation="horizontal">
                                  <FieldContent>
                                    <FieldTitle className="flex items-center gap-2">
                                      {option.label}
                                      {'badge' in option ? (
                                        <Badge variant="secondary">
                                          {option.badge}
                                        </Badge>
                                      ) : null}
                                    </FieldTitle>
                                    <FieldDescription>
                                      {option.description}
                                    </FieldDescription>
                                  </FieldContent>
                                  <RadioGroupItem
                                    value={option.value}
                                    id={optionId}
                                  />
                                </Field>
                              </FieldLabel>
                            )
                          })}
                        </RadioGroup>
                      </div>
                      <DrawerFooter>
                        <DrawerClose
                          render={
                            <Button
                              onClick={() => {
                                const selected = drawerSyncWindows.find(
                                  (option) => option.value === draftSyncWindow,
                                )
                                setConfirmedSyncWindow(draftSyncWindow)
                                if (selected) {
                                  toast('Sync schedule updated', {
                                    description: selected.label,
                                  })
                                }
                              }}
                            />
                          }
                        >
                          Confirm Schedule
                        </DrawerClose>
                        <DrawerClose render={<Button variant="outline" />}>
                          Cancel
                        </DrawerClose>
                      </DrawerFooter>
                    </DrawerContent>
                  </Drawer>

                  <Drawer
                    open={snapDrawerOpen}
                    onOpenChange={handleSnapDrawerOpenChange}
                    snapPoints={syncDrawerSnapPoints}
                    showSwipeHandle
                  >
                    <DrawerTrigger
                      render={<Button variant="outline" size="sm" />}
                    >
                      Snap Drawer
                    </DrawerTrigger>
                    <DrawerContent data-testid="gallery-snap-drawer">
                      <DrawerHeader>
                        <DrawerTitle id={snapDrawerTitleId}>
                          Schedule snapshot sync
                        </DrawerTitle>
                        <DrawerDescription>
                          Choose a sync schedule and confirm, or drag the handle
                          to expand or dismiss.
                        </DrawerDescription>
                      </DrawerHeader>
                      <div className="min-h-0 flex-1 scroll-fade overflow-y-auto p-4">
                        <RadioGroup
                          aria-labelledby={snapDrawerTitleId}
                          value={draftSyncWindow}
                          onValueChange={setDraftSyncWindow}
                          className="gap-2"
                        >
                          {drawerSyncWindows.map((option) => {
                            const optionId = `${syncWindowIdPrefix}-snap-${option.value}`
                            return (
                              <FieldLabel key={option.value} htmlFor={optionId}>
                                <Field orientation="horizontal">
                                  <FieldContent>
                                    <FieldTitle className="flex items-center gap-2">
                                      {option.label}
                                      {'badge' in option ? (
                                        <Badge variant="secondary">
                                          {option.badge}
                                        </Badge>
                                      ) : null}
                                    </FieldTitle>
                                    <FieldDescription>
                                      {option.description}
                                    </FieldDescription>
                                  </FieldContent>
                                  <RadioGroupItem
                                    value={option.value}
                                    id={optionId}
                                  />
                                </Field>
                              </FieldLabel>
                            )
                          })}
                        </RadioGroup>
                      </div>
                      <DrawerFooter>
                        <DrawerClose
                          render={
                            <Button
                              onClick={() => {
                                const selected = drawerSyncWindows.find(
                                  (option) => option.value === draftSyncWindow,
                                )
                                setConfirmedSyncWindow(draftSyncWindow)
                                if (selected) {
                                  toast('Sync schedule updated', {
                                    description: selected.label,
                                  })
                                }
                              }}
                            />
                          }
                        >
                          Confirm Schedule
                        </DrawerClose>
                        <DrawerClose render={<Button variant="outline" />}>
                          Cancel
                        </DrawerClose>
                      </DrawerFooter>
                    </DrawerContent>
                  </Drawer>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>

          {/* 9. Alerts & Badges Card */}
          <Card data-testid="gallery-card-alerts">
            <CardHeader>
              <CardTitle>Alerts & Badges</CardTitle>
              <CardDescription>
                Inline status alerts and semantic badge variants.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge>Stable</Badge>
                <Badge variant="secondary">v2.4</Badge>
                <Badge variant="success">Verified</Badge>
                <Badge variant="info">Syncing</Badge>
                <Badge variant="warning">Pending</Badge>
                <Badge variant="destructive">Action Required</Badge>
              </div>

              <Alert>
                <InfoIcon aria-hidden="true" />
                <AlertTitle>Template sync available</AlertTitle>
                <AlertDescription>
                  New UI primitives are ready to pull via{' '}
                  <code>template:sync</code>.
                </AlertDescription>
                <AlertAction>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => toast('Checked upstream template')}
                  >
                    Inspect
                  </Button>
                </AlertAction>
              </Alert>

              <Alert variant="success">
                <CheckCircle2Icon aria-hidden="true" />
                <AlertTitle>Backup verified</AlertTitle>
                <AlertDescription>
                  All local workspace checksums match the latest snapshot.
                </AlertDescription>
              </Alert>

              <Alert variant="info">
                <InfoIcon aria-hidden="true" />
                <AlertTitle>Offline mode supported</AlertTitle>
                <AlertDescription>
                  Changes queue locally until connectivity returns.
                </AlertDescription>
              </Alert>

              <Alert variant="warning">
                <AlertTriangleIcon aria-hidden="true" />
                <AlertTitle>Storage quota at 85%</AlertTitle>
                <AlertDescription>
                  Archive older snapshots to avoid interrupted saves.
                </AlertDescription>
              </Alert>

              <Alert variant="danger">
                <AlertCircleIcon aria-hidden="true" />
                <AlertTitle>Sync conflict detected</AlertTitle>
                <AlertDescription>
                  Review conflicting edits before overwriting the file.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>

          {/* 10. Calendar & Popover Card */}
          <Card data-testid="gallery-card-calendar">
            <CardHeader>
              <CardTitle>Schedule & Calendar</CardTitle>
              <CardDescription>
                CSP-safe DatePicker and Calendar with Popover preview.
              </CardDescription>
              <CardAction>
                <Popover>
                  <PopoverTrigger
                    render={
                      <Button type="button" variant="outline" size="xs" />
                    }
                  >
                    <CalendarIcon className="size-3.5" aria-hidden="true" />
                    {selectedDate
                      ? formatDate(
                          selectedDate,
                          {
                            month: 'short',
                            day: 'numeric',
                          },
                          'en-US',
                        )
                      : 'Pick date'}
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-60">
                    <PopoverHeader>
                      <PopoverTitle>Maintenance schedule</PopoverTitle>
                      <PopoverDescription>
                        {selectedDate
                          ? `Scheduled for ${formatDate(selectedDate, { dateStyle: 'medium' }, 'en-US')}.`
                          : 'Select a date in the calendar to schedule.'}
                      </PopoverDescription>
                    </PopoverHeader>
                  </PopoverContent>
                </Popover>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3">
              <Field>
                <FieldLabel htmlFor={maintenanceDateId}>
                  Maintenance date
                </FieldLabel>
                <DatePicker
                  id={maintenanceDateId}
                  value={selectedDateIso}
                  onChange={setSelectedDateIso}
                  data-testid="gallery-date-picker"
                />
              </Field>
              <Separator />
              <div className="flex justify-center">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(nextDate) =>
                    setSelectedDateIso(toIsoDateString(nextDate))
                  }
                  defaultMonth={new Date(2026, 11, 1)}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Column 2 */}
        <div className="grid gap-4">
          {/* 2. Configuration Form Card */}
          <Card data-testid="gallery-card-config">
            <CardHeader>
              <CardTitle>Runtime Profile</CardTitle>
              <CardDescription>
                Composed form using Field, Select, Input, and Textarea.
              </CardDescription>
              <CardAction>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Reset form defaults"
                        onClick={() => {
                          setProfile('production')
                          setBudget('256')
                          setNotes(
                            'Atomic writes with SHA-256 baseline check and .bak rotation.',
                          )
                          toast('Profile form reset')
                        }}
                      />
                    }
                  >
                    <XIcon className="size-4" aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent>Reset defaults</TooltipContent>
                </Tooltip>
              </CardAction>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-4"
                onSubmit={(event) => {
                  event.preventDefault()
                  toast.success('Configuration saved', {
                    description: `Profile "${profile}" · Max ${budget} MB`,
                  })
                }}
              >
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor={profileId}>Environment</FieldLabel>
                    <Select
                      items={profileOptions}
                      value={profile}
                      onValueChange={(value) => {
                        if (value) setProfile(value)
                      }}
                    >
                      <SelectTrigger id={profileId} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {profileOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor={budgetId}>
                      Max file size (MB)
                    </FieldLabel>
                    <Input
                      id={budgetId}
                      type="number"
                      min={1}
                      max={1024}
                      value={budget}
                      onChange={(event) => setBudget(event.target.value)}
                      className="tabular-nums"
                    />
                    <FieldDescription>
                      Enforced by <code>safe_file_store.rs</code> before reading
                      bytes into memory.
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor={notesId}>Policy notes</FieldLabel>
                    <Textarea
                      id={notesId}
                      rows={3}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                    />
                  </Field>
                </FieldGroup>

                <Button type="submit" className="w-full">
                  Save Configuration
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* 6. Recent Activity List Card */}
          <Card data-testid="gallery-card-recent">
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>
                Compact rows with hover states, tooltips, and row menus.
              </CardDescription>
              <CardAction>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Refresh activity list"
                        onClick={() => toast('Activity list refreshed')}
                      />
                    }
                  >
                    <RefreshCwIcon className="size-3.5" aria-hidden="true" />
                  </TooltipTrigger>
                  <TooltipContent>Refresh events</TooltipContent>
                </Tooltip>
              </CardAction>
            </CardHeader>
            <CardContent>
              <ItemGroup className="gap-1">
                {recentEvents.map((item) => {
                  const Icon = item.icon
                  return (
                    <Item
                      key={item.id}
                      role="listitem"
                      size="xs"
                      className="flex-nowrap px-2 hover:bg-accent/60"
                    >
                      <ItemMedia>
                        <Avatar className="size-8 rounded-lg bg-muted">
                          <AvatarFallback className="rounded-lg bg-muted text-xs font-medium text-foreground">
                            <Icon className="size-3.5" aria-hidden="true" />
                          </AvatarFallback>
                        </Avatar>
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle className="w-full truncate">
                          {item.title}
                        </ItemTitle>
                        <ItemDescription className="truncate font-mono text-[11px]">
                          {item.meta}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Actions for ${item.title}`}
                              />
                            }
                          >
                            <MoreHorizontalIcon
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuGroup>
                              <DropdownMenuLabel>
                                Event actions
                              </DropdownMenuLabel>
                              <DropdownMenuItem
                                onClick={() =>
                                  toast('Copied event details', {
                                    description: item.title,
                                  })
                                }
                              >
                                Copy summary
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  toast('Opened audit log', {
                                    description: item.meta,
                                  })
                                }
                              >
                                Inspect source
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() =>
                                toast.error('Event dismissed', {
                                  description: item.title,
                                })
                              }
                            >
                              Dismiss
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </ItemActions>
                    </Item>
                  )
                })}
              </ItemGroup>
            </CardContent>
          </Card>

          {/* 11. Attachments Card */}
          <Card data-testid="gallery-card-attachments">
            <CardHeader>
              <CardTitle>Attachments</CardTitle>
              <CardDescription>
                Tokenized attachment chips with media, states, and actions.
              </CardDescription>
              <CardAction>
                <Badge variant="secondary" className="tabular-nums">
                  {attachments.length}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="grid gap-2">
                {attachments.map((item) => {
                  const Icon =
                    item.kind === 'code'
                      ? FileCodeIcon
                      : item.kind === 'archive'
                        ? FileArchiveIcon
                        : FileTextIcon
                  return (
                    <Attachment
                      key={item.id}
                      state={item.state}
                      className="w-full"
                    >
                      <AttachmentTrigger
                        aria-label={`Inspect ${item.name}`}
                        onClick={() =>
                          toast('Attachment selected', {
                            description: `${item.name} (${item.description})`,
                          })
                        }
                      />
                      <AttachmentMedia>
                        {item.state === 'uploading' ? (
                          <Loader2Icon
                            className="animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Icon aria-hidden="true" />
                        )}
                      </AttachmentMedia>
                      <AttachmentContent>
                        <AttachmentTitle>{item.name}</AttachmentTitle>
                        <AttachmentDescription>
                          {item.description}
                        </AttachmentDescription>
                      </AttachmentContent>
                      <AttachmentActions>
                        <AttachmentAction
                          aria-label={`Remove ${item.name}`}
                          onClick={() =>
                            setAttachments((current) =>
                              current.filter((entry) => entry.id !== item.id),
                            )
                          }
                        >
                          <XIcon aria-hidden="true" />
                        </AttachmentAction>
                      </AttachmentActions>
                    </Attachment>
                  )
                })}
              </div>

              <AttachmentGroup>
                <Attachment state="idle" size="sm">
                  <AttachmentTrigger
                    aria-label="Add sample attachment"
                    onClick={() => {
                      const nextId = `att-${Date.now()}`
                      setAttachments((current) => [
                        ...current,
                        {
                          id: nextId,
                          name: `snapshot-${current.length + 1}.json`,
                          description: '4.2 KB · Ready',
                          state: 'done',
                          kind: 'code',
                        },
                      ])
                      toast.success('Sample attachment added')
                    }}
                  />
                  <AttachmentMedia>
                    <PlusIcon aria-hidden="true" />
                  </AttachmentMedia>
                  <AttachmentContent>
                    <AttachmentTitle>Add sample file</AttachmentTitle>
                    <AttachmentDescription>
                      Click to append an attachment
                    </AttachmentDescription>
                  </AttachmentContent>
                </Attachment>
              </AttachmentGroup>
            </CardContent>
          </Card>

          {/* 12. Tabs & Accordion Card */}
          <Card data-testid="gallery-card-disclosure">
            <CardHeader>
              <CardTitle>Tabs & Accordion</CardTitle>
              <CardDescription>
                Segmented tab panels and collapsible FAQ disclosure.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Tabs defaultValue="overview">
                <TabsList className="w-full">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="security">Security</TabsTrigger>
                  <TabsTrigger value="sync">Sync</TabsTrigger>
                </TabsList>
                <TabsContent
                  value="overview"
                  className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground"
                >
                  All primitives inherit semantic OKLCH tokens and adapt across
                  every built-in palette automatically.
                </TabsContent>
                <TabsContent
                  value="security"
                  className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground"
                >
                  Strict CSP (<code>style-src &apos;self&apos;</code>) and{' '}
                  <code>freezePrototype</code> stay enforced on every view.
                </TabsContent>
                <TabsContent
                  value="sync"
                  className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground"
                >
                  Downstream apps receive primitive updates with{' '}
                  <code>pnpm run template:sync</code>.
                </TabsContent>
              </Tabs>

              <Separator />

              <Accordion defaultValue={['sync']}>
                <AccordionItem value="sync">
                  <AccordionTrigger>
                    How are primitives updated downstream?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    Run <code>pnpm run template:sync</code> to pull new files
                    under <code>src/ui/primitives/</code> while preserving app
                    tokens and routes.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="csp">
                  <AccordionTrigger>
                    Do any primitives inject inline styles?
                  </AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">
                    No. Every primitive is styled with Tailwind utility classes
                    and verified against strict CSP in Playwright.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </div>

        {/* Column 3 */}
        <div className="grid gap-4 lg:col-span-2 xl:col-span-1">
          {/* 3. Progress & Milestones Card */}
          <Card data-testid="gallery-card-progress">
            <CardHeader>
              <CardTitle>Release Readiness</CardTitle>
              <CardDescription>
                Inset metric tiles with semantic progress bars.
              </CardDescription>
              <CardAction>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() =>
                    toast.success('All gates green', {
                      description: 'Web, Rust, and boundary checks passing.',
                    })
                  }
                >
                  Verify
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
                  <span className="text-xs text-muted-foreground">
                    Quality gates
                  </span>
                  <span className="text-2xl font-semibold tabular-nums">
                    94%
                  </span>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-[94%] rounded-full bg-primary" />
                  </div>
                </div>
                <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
                  <span className="text-xs text-muted-foreground">
                    Token coverage
                  </span>
                  <span className="text-2xl font-semibold tabular-nums">
                    100%
                  </span>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full w-full rounded-full"
                      style={{ backgroundColor: 'var(--chart-2)' }}
                    />
                  </div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Tracked automatically on every pull request by GitHub Actions.
              </p>
            </CardContent>
          </Card>

          {/* 7. Preferences Card */}
          <Card data-testid="gallery-card-preferences">
            <CardHeader>
              <CardTitle>Workspace Preferences</CardTitle>
              <CardDescription>
                Interactive Select and Switch controls.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="gap-4">
                <Field orientation="horizontal" className="justify-between">
                  <FieldContent>
                    <FieldLabel htmlFor={densityId}>
                      Interface density
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      Control vertical rhythm in dense lists.
                    </FieldDescription>
                  </FieldContent>
                  <Select
                    items={densityOptions}
                    value={density}
                    onValueChange={(value) => {
                      if (value) setDensity(value)
                    }}
                  >
                    <SelectTrigger id={densityId} className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {densityOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Separator />

                <Field orientation="horizontal" className="justify-between">
                  <FieldContent>
                    <FieldLabel htmlFor={autoSyncId}>
                      Auto-sync template metadata
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      Track upstream commits in .template-meta.json.
                    </FieldDescription>
                  </FieldContent>
                  <Switch
                    id={autoSyncId}
                    aria-label="Auto-sync template metadata"
                    checked={autoSync}
                    onCheckedChange={setAutoSync}
                  />
                </Field>

                <Field orientation="horizontal" className="justify-between">
                  <FieldContent>
                    <FieldLabel htmlFor={reducedGlowId}>
                      High-contrast borders
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      Emphasize card hairlines on external monitors.
                    </FieldDescription>
                  </FieldContent>
                  <Switch
                    id={reducedGlowId}
                    aria-label="High-contrast borders"
                    checked={reducedGlow}
                    onCheckedChange={setReducedGlow}
                  />
                </Field>

                <Separator />

                <Field orientation="horizontal" className="justify-between">
                  <FieldContent>
                    <FieldLabel htmlFor={unsavedChangesId}>
                      Simulate unsaved changes
                    </FieldLabel>
                    <FieldDescription className="text-xs">
                      Triggers the close guard before leaving or quitting.
                    </FieldDescription>
                  </FieldContent>
                  <Switch
                    id={unsavedChangesId}
                    aria-label="Simulate unsaved changes"
                    checked={simulateUnsavedChanges}
                    onCheckedChange={setSimulateUnsavedChanges}
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          {/* 8. Mini Navigation Preview + Skeleton Card */}
          <Card data-testid="gallery-card-navigation">
            <CardHeader>
              <CardTitle>Sidebar & States</CardTitle>
              <CardDescription>
                Mini chrome preview using <code>--sidebar-*</code> tokens.
              </CardDescription>
              <CardAction>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setShowSkeleton((current) => !current)}
                >
                  {showSkeleton ? 'Show Live' : 'Skeleton'}
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-3">
              {showSkeleton ? (
                <div
                  className="grid grid-cols-2 gap-3 rounded-lg border bg-sidebar p-3"
                  data-testid="gallery-skeleton-preview"
                >
                  <div className="grid gap-2">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-4/5" />
                  </div>
                  <div className="grid gap-2">
                    <Skeleton className="h-3 w-14" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-full" />
                    <Skeleton className="h-7 w-3/4" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-sidebar-border bg-sidebar p-2.5 text-sidebar-foreground">
                  <div className="grid gap-1 content-start">
                    <span className="px-2 py-1 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                      Workspace
                    </span>
                    {previewNavPrimary.map((item) => {
                      const Icon = item.icon
                      const active = activeNavId === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveNavId(item.id)}
                          className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                            active
                              ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                              : 'hover:bg-sidebar-accent/60'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <Icon
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <Badge
                            variant="secondary"
                            className="h-4 px-1.5 font-mono text-[10px] text-muted-foreground tabular-nums"
                          >
                            {item.badge}
                          </Badge>
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid gap-1 content-start">
                    <span className="px-2 py-1 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                      System
                    </span>
                    {previewNavSecondary.map((item) => {
                      const Icon = item.icon
                      const active = activeNavId === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveNavId(item.id)}
                          className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                            active
                              ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                              : 'hover:bg-sidebar-accent/60'
                          }`}
                        >
                          <Icon
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <Separator />

              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="xs">Primary</Button>
                <Button size="xs" variant="secondary">
                  Secondary
                </Button>
                <Button size="xs" variant="outline">
                  Outline
                </Button>
                <Button size="xs" variant="ghost">
                  Ghost
                </Button>
                <Button size="xs" variant="link">
                  Link
                </Button>
                <Button size="xs" variant="destructive">
                  Destructive
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" size="xs" variant="success">
                  Success
                </Button>
                <Button type="button" size="xs" variant="info">
                  Info
                </Button>
                <Button type="button" size="xs" variant="warning">
                  Warning
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 13. Form Controls Card */}
          <Card data-testid="gallery-card-form-controls">
            <CardHeader>
              <CardTitle>Form Controls</CardTitle>
              <CardDescription>
                InputGroup, Checkbox, RadioGroup, Slider, and ToggleGroup.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field>
                <FieldLabel htmlFor={filterId}>Filter primitives</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <SearchIcon aria-hidden="true" />
                  </InputGroupAddon>
                  <InputGroupInput
                    id={filterId}
                    placeholder="Search tokens or controls…"
                    value={filterQuery}
                    onChange={(event) => setFilterQuery(event.target.value)}
                  />
                  {filterQuery ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label="Clear filter"
                        onClick={() => setFilterQuery('')}
                      >
                        <XIcon aria-hidden="true" />
                      </InputGroupButton>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>
              </Field>

              <Separator />

              <Field>
                <FieldLabel>Backup retention</FieldLabel>
                <RadioGroup
                  aria-label="Backup retention"
                  value={retention}
                  onValueChange={(value) => {
                    if (typeof value === 'string') setRetention(value)
                  }}
                  className="grid-cols-3"
                >
                  {retentionOptions.map((option) => {
                    const optionId = `${retentionIdPrefix}-${option.value}`
                    return (
                      <div
                        key={option.value}
                        className="flex items-center gap-2"
                      >
                        <RadioGroupItem id={optionId} value={option.value} />
                        <Label htmlFor={optionId}>{option.label}</Label>
                      </div>
                    )
                  })}
                </RadioGroup>
              </Field>

              <FieldGroup className="gap-2">
                <Field orientation="horizontal">
                  <Checkbox
                    id={symbolsId}
                    checked={includeSymbols}
                    onCheckedChange={setIncludeSymbols}
                  />
                  <FieldLabel htmlFor={symbolsId}>
                    Include debug symbols
                  </FieldLabel>
                </Field>
                <Field orientation="horizontal">
                  <Checkbox
                    id={checksumId}
                    checked={verifyChecksum}
                    onCheckedChange={setVerifyChecksum}
                  />
                  <FieldLabel htmlFor={checksumId}>
                    Verify SHA-256 on open
                  </FieldLabel>
                </Field>
              </FieldGroup>

              <Separator />

              <Field>
                <div className="flex items-center justify-between text-sm">
                  <FieldLabel>Worker concurrency</FieldLabel>
                  <Badge
                    variant="secondary"
                    className="font-mono text-xs tabular-nums"
                  >
                    {concurrency} jobs
                  </Badge>
                </div>
                <Slider
                  aria-label="Worker concurrency"
                  min={1}
                  max={16}
                  step={1}
                  value={concurrency}
                  onValueChange={(nextValue) => {
                    const resolved = Array.isArray(nextValue)
                      ? nextValue[0]
                      : nextValue
                    if (typeof resolved === 'number') {
                      setConcurrency(resolved)
                    }
                  }}
                />
              </Field>

              <Separator />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <ToggleGroup
                  aria-label="View layout"
                  variant="outline"
                  size="sm"
                  spacing={0}
                  value={viewMode}
                  onValueChange={(next) => {
                    if (next.length > 0) setViewMode(next as string[])
                  }}
                >
                  <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
                  <ToggleGroupItem value="list">List</ToggleGroupItem>
                  <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
                </ToggleGroup>

                <Toggle
                  variant="outline"
                  size="sm"
                  aria-label="Pin toolbar"
                  pressed={toolbarPinned}
                  onPressedChange={setToolbarPinned}
                >
                  <PinIcon aria-hidden="true" />
                  {toolbarPinned ? 'Pinned' : 'Pin'}
                </Toggle>
              </div>
            </CardContent>
          </Card>

          {/* 14. Pagination Card */}
          <Card data-testid="gallery-card-pagination">
            <CardHeader>
              <CardTitle>Pagination</CardTitle>
              <CardDescription>
                Button-rendered or link-rendered page navigation with ellipsis.
              </CardDescription>
              <CardAction>
                <Badge
                  variant="secondary"
                  className="font-mono text-xs tabular-nums"
                >
                  Page {galleryPage} / {paginationTotalPages}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent>
              <Pagination aria-label="Gallery sample pagination">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      render={<button type="button" />}
                      disabled={galleryPage === 1}
                      onClick={() =>
                        setGalleryPage((current) => Math.max(1, current - 1))
                      }
                    />
                  </PaginationItem>
                  {[1, 2, 3].map((pageNumber) => (
                    <PaginationItem key={pageNumber}>
                      <PaginationLink
                        render={<button type="button" />}
                        isActive={galleryPage === pageNumber}
                        onClick={() => setGalleryPage(pageNumber)}
                      >
                        {pageNumber}
                      </PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationEllipsis />
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationLink
                      render={<button type="button" />}
                      isActive={galleryPage === paginationTotalPages}
                      onClick={() => setGalleryPage(paginationTotalPages)}
                    >
                      {paginationTotalPages}
                    </PaginationLink>
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationNext
                      render={<button type="button" />}
                      disabled={galleryPage === paginationTotalPages}
                      onClick={() =>
                        setGalleryPage((current) =>
                          Math.min(paginationTotalPages, current + 1),
                        )
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 15. Full-width Data Table Card */}
      <Card data-testid="gallery-card-data-table">
        <CardHeader>
          <CardTitle>Data Table</CardTitle>
          <CardDescription>
            TanStack Table v9 with sorting, search, column toggles, selection,
            pagination, and live <code>card</code>, <code>bordered</code>, and{' '}
            <code>simple</code> styles.
          </CardDescription>
          <CardAction>
            <ToggleGroup
              aria-label="Table style"
              variant="outline"
              size="sm"
              spacing={0}
              value={[tableVariant]}
              onValueChange={(next) => {
                const selected = next[0]
                if (
                  selected === 'card' ||
                  selected === 'bordered' ||
                  selected === 'simple'
                ) {
                  setTableVariant(selected)
                }
              }}
            >
              <ToggleGroupItem value="card">Card</ToggleGroupItem>
              <ToggleGroupItem value="bordered">Bordered</ToggleGroupItem>
              <ToggleGroupItem value="simple">Simple</ToggleGroupItem>
            </ToggleGroup>
          </CardAction>
        </CardHeader>
        {tableVariant === 'card' ? (
          <DataTable
            columns={releaseColumns}
            data={galleryReleases}
            variant="card"
            searchColumn="release"
            searchPlaceholder="Filter releases..."
            enableColumnVisibility
            enableRowSelection
            pageSize={4}
            pageSizeOptions={[4, 6]}
            onRowClick={(row) =>
              toast(`Selected ${row.release}`, {
                description: `${row.target} · ${row.status}`,
              })
            }
          />
        ) : (
          <CardContent>
            <DataTable
              columns={releaseColumns}
              data={galleryReleases}
              variant={tableVariant}
              searchColumn="release"
              searchPlaceholder="Filter releases..."
              enableColumnVisibility
              enableRowSelection
              pageSize={4}
              pageSizeOptions={[4, 6]}
              onRowClick={(row) =>
                toast(`Selected ${row.release}`, {
                  description: `${row.target} · ${row.status}`,
                })
              }
            />
          </CardContent>
        )}
      </Card>
    </Page>
  )
}
