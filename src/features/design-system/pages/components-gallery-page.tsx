import { useCloseGuard } from '@app/close-guard/use-close-guard'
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
import { Avatar, AvatarFallback } from '@ui/primitives/avatar'
import { Button } from '@ui/primitives/button'
import { ButtonGroup } from '@ui/primitives/button-group'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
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
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@ui/primitives/field'
import { Input } from '@ui/primitives/input'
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
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@ui/primitives/sheet'
import { Skeleton } from '@ui/primitives/skeleton'
import { toast } from '@ui/primitives/sonner'
import { Switch } from '@ui/primitives/switch'
import { Textarea } from '@ui/primitives/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import { Page, PageHeader } from '@ui/shell/page-layout'
import {
  ActivityIcon,
  CheckCircle2Icon,
  FolderPlusIcon,
  HomeIcon,
  InboxIcon,
  LayersIcon,
  MoreHorizontalIcon,
  RefreshCwIcon,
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

  const profileId = useId()
  const budgetId = useId()
  const notesId = useId()
  const densityId = useId()
  const autoSyncId = useId()
  const reducedGlowId = useId()
  const unsavedChangesId = useId()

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
                <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium text-secondary-foreground tabular-nums">
                  +18.4%
                </span>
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
                <span className="inline-flex items-center gap-1 rounded-full border bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  Healthy
                </span>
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

          {/* 4. Empty State Card (AlertDialog + Sheet) */}
          <Card data-testid="gallery-card-empty">
            <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
              <div className="flex size-11 items-center justify-center rounded-xl border bg-muted text-muted-foreground">
                <FolderPlusIcon className="size-5" aria-hidden="true" />
              </div>
              <div className="grid max-w-xs gap-1">
                <h2 className="text-base font-medium">
                  No workspace snapshots yet
                </h2>
                <p className="text-xs text-muted-foreground">
                  Create your first local snapshot or inspect the quick-start
                  drawer to preview overlay surfaces.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <AlertDialog>
                  <AlertDialogTrigger render={<Button size="sm" />}>
                    Create Snapshot
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Create local snapshot?</AlertDialogTitle>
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
                  <SheetTrigger render={<Button variant="outline" size="sm" />}>
                    Open Drawer
                  </SheetTrigger>
                  <SheetContent>
                    <SheetHeader>
                      <SheetTitle>Template Inspector</SheetTitle>
                      <SheetDescription>
                        Slide-over drawers inherit popover surfaces, border
                        hairlines, and motion timings from tokens.css.
                      </SheetDescription>
                    </SheetHeader>
                    <div className="grid gap-3 px-4 text-sm text-muted-foreground">
                      <p>
                        Use <code>Sheet</code> for secondary inspectors, detail
                        views, or contextual forms without leaving the current
                        route.
                      </p>
                      <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs text-foreground">
                        src/ui/primitives/sheet.tsx
                      </div>
                    </div>
                    <SheetFooter>
                      <Button
                        onClick={() =>
                          toast('Inspector action triggered')
                        }
                      >
                        Run Check
                      </Button>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>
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
            <CardContent className="grid gap-1">
              {recentEvents.map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60"
                  >
                    <Avatar className="size-8 rounded-lg border bg-muted">
                      <AvatarFallback className="rounded-lg bg-muted text-xs font-medium text-foreground">
                        <Icon className="size-3.5" aria-hidden="true" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {item.title}
                      </span>
                      <span className="truncate font-mono text-[11px] text-muted-foreground">
                        {item.meta}
                      </span>
                    </div>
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
                          <DropdownMenuLabel>Event actions</DropdownMenuLabel>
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
                  </div>
                )
              })}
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
            <CardContent className="grid gap-4">
              <div className="flex items-center justify-between gap-4">
                <div className="grid gap-0.5">
                  <label htmlFor={densityId} className="text-sm font-medium">
                    Interface density
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Control vertical rhythm in dense lists.
                  </p>
                </div>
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
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-4">
                <div className="grid gap-0.5">
                  <label htmlFor={autoSyncId} className="text-sm font-medium">
                    Auto-sync template metadata
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Track upstream commits in .template-meta.json.
                  </p>
                </div>
                <Switch
                  id={autoSyncId}
                  aria-label="Auto-sync template metadata"
                  checked={autoSync}
                  onCheckedChange={setAutoSync}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="grid gap-0.5">
                  <label
                    htmlFor={reducedGlowId}
                    className="text-sm font-medium"
                  >
                    High-contrast borders
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Emphasize card hairlines on external monitors.
                  </p>
                </div>
                <Switch
                  id={reducedGlowId}
                  aria-label="High-contrast borders"
                  checked={reducedGlow}
                  onCheckedChange={setReducedGlow}
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-4">
                <div className="grid gap-0.5">
                  <label
                    htmlFor={unsavedChangesId}
                    className="text-sm font-medium"
                  >
                    Simulate unsaved changes
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Triggers the close guard before leaving or quitting.
                  </p>
                </div>
                <Switch
                  id={unsavedChangesId}
                  aria-label="Simulate unsaved changes"
                  checked={simulateUnsavedChanges}
                  onCheckedChange={setSimulateUnsavedChanges}
                />
              </div>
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
                            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.25 font-mono text-[10px] text-muted-foreground tabular-nums">
                            {item.badge}
                          </span>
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
                          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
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
                <Button size="xs" variant="destructive">
                  Destructive
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Page>
  )
}
