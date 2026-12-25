import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { describe, expect, test, vi } from 'vitest'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from './accordion'
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  alertVariants,
} from './alert'
import { Avatar, AvatarFallback } from './avatar'
import { Badge } from './badge'
import { Button } from './button'
import { Calendar } from './calendar'
import { Checkbox } from './checkbox'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './empty'
import { FieldHint } from './field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from './input-group'
import { Label } from './label'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from './pagination'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from './popover'
import { RadioGroup, RadioGroupItem } from './radio-group'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
} from './sidebar'
import { Slider } from './slider'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from './table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs'
import { Toggle } from './toggle'
import { ToggleGroup, ToggleGroupItem } from './toggle-group'

function SingleCalendarHarness() {
  const [selected, setSelected] = useState<Date | undefined>(undefined)
  return (
    <Calendar
      mode="single"
      defaultMonth={new Date(2026, 5, 1)}
      selected={selected}
      onSelect={setSelected}
    />
  )
}

function RangeCalendarHarness() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)
  return (
    <Calendar
      mode="range"
      defaultMonth={new Date(2026, 5, 1)}
      selected={range}
      onSelect={setRange}
    />
  )
}

function CustomRouterLink({
  disabled,
  ...props
}: React.ComponentProps<'a'> & { disabled?: boolean }) {
  return <a data-router-disabled={String(Boolean(disabled))} {...props} />
}

describe('UI primitives', () => {
  test('Button keeps full border-box background fill on solid variants and bg-clip-padding only on outline', () => {
    render(
      <>
        <Button>Default</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="destructive">Destructive</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
        <Button variant="outline">Outline</Button>
      </>,
    )

    for (const label of ['Default', 'Secondary', 'Destructive', 'Ghost', 'Link']) {
      const button = screen.getByRole('button', { name: label })
      expect(button).toHaveClass('border', 'border-transparent')
      expect(button).not.toHaveClass('bg-clip-padding')
    }

    const outline = screen.getByRole('button', { name: 'Outline' })
    expect(outline).toHaveClass('border', 'border-border', 'bg-clip-padding')

    const link = screen.getByRole('button', { name: 'Link' })
    expect(link).toHaveClass(
      'text-primary',
      'underline',
      'decoration-current/50',
      'underline-offset-4',
      'hover:decoration-current',
    )
  })

  test('Button renders borderless semantic tone variants (success, info, warning, destructive) with expected data-variant, tint, hover, and focus-ring classes', () => {
    render(
      <>
        <Button variant="success">Approve</Button>
        <Button variant="info">Review</Button>
        <Button variant="warning">Caution</Button>
        <Button variant="destructive">Reject</Button>
      </>,
    )

    const standardTones = [
      {
        label: 'Approve',
        variant: 'success',
        token: 'success',
        hoverFg: 'success-hover-foreground',
      },
      {
        label: 'Review',
        variant: 'info',
        token: 'info',
        hoverFg: 'info-hover-foreground',
      },
      {
        label: 'Reject',
        variant: 'destructive',
        token: 'destructive',
        hoverFg: 'danger-hover-foreground',
      },
    ] as const

    for (const { label, variant, token, hoverFg } of standardTones) {
      const button = screen.getByRole('button', { name: label })
      expect(button).toHaveAttribute('data-slot', 'button')
      expect(button).toHaveAttribute('data-variant', variant)
      expect(button).toHaveAttribute('data-size', 'default')
      expect(button).toHaveClass(
        'border',
        'border-transparent',
        `bg-${token}/10`,
        `text-${token}`,
        `hover:bg-${token}/20`,
        `hover:text-${hoverFg}`,
        `aria-expanded:bg-${token}/20`,
        `aria-expanded:text-${hoverFg}`,
        `focus-visible:border-${token}/40`,
        `focus-visible:ring-${token}/20`,
        `dark:bg-${token}/20`,
        `dark:hover:bg-${token}/30`,
        `dark:aria-expanded:bg-${token}/30`,
        `dark:focus-visible:ring-${token}/40`,
      )
      expect(button).not.toHaveClass(`border-${token}/30`)
      expect(button).not.toHaveClass('bg-clip-padding')
    }

    const warningButton = screen.getByRole('button', { name: 'Caution' })
    expect(warningButton).toHaveAttribute('data-slot', 'button')
    expect(warningButton).toHaveAttribute('data-variant', 'warning')
    expect(warningButton).toHaveAttribute('data-size', 'default')
    expect(warningButton).toHaveClass(
      'border',
      'border-transparent',
      'bg-warning-badge/20',
      'text-warning',
      'hover:bg-warning-badge/30',
      'hover:text-warning-hover-foreground',
      'aria-expanded:bg-warning-badge/30',
      'aria-expanded:text-warning-hover-foreground',
      'focus-visible:border-warning/40',
      'focus-visible:ring-warning/20',
      'dark:bg-warning/20',
      'dark:hover:bg-warning/30',
      'dark:aria-expanded:bg-warning/30',
      'dark:focus-visible:ring-warning/40',
    )
    expect(warningButton).not.toHaveClass('border-warning-badge/55')
    expect(warningButton).not.toHaveClass('dark:border-warning/30')
    expect(warningButton).not.toHaveClass('bg-clip-padding')
  })

  test('Button semantic tone variants preserve typography, sizing, and token classes across all sizes', () => {
    const sizes = [
      { size: 'xs', expected: ['h-6', 'text-xs'] },
      { size: 'sm', expected: ['h-7', 'text-[0.8rem]'] },
      { size: 'default', expected: ['h-8', 'text-sm'] },
      { size: 'lg', expected: ['h-9', 'text-sm'] },
      { size: 'icon', expected: ['size-8'] },
      { size: 'icon-xs', expected: ['size-6'] },
      { size: 'icon-sm', expected: ['size-7'] },
      { size: 'icon-lg', expected: ['size-9'] },
    ] as const

    render(
      sizes.map(({ size }) => (
        <Button
          key={size}
          type="button"
          variant="success"
          size={size}
          aria-label={`Action ${size}`}
        >
          {size}
        </Button>
      )),
    )

    for (const { size, expected } of sizes) {
      const button = screen.getByRole('button', { name: `Action ${size}` })
      expect(button).toHaveAttribute('data-variant', 'success')
      expect(button).toHaveAttribute('data-size', size)
      expect(button).toHaveClass(
        'border',
        'border-transparent',
        'bg-success/10',
        'text-success',
        'hover:text-success-hover-foreground',
        ...expected,
      )
      expect(button).not.toHaveClass('bg-clip-padding')
    }
  })

  test('Alert renders default and unified soft-tinted destructive variants with role="alert"', () => {
    render(
      <>
        <Alert>
          <AlertTitle>Update available</AlertTitle>
          <AlertDescription>Restart to apply the update.</AlertDescription>
          <AlertAction>
            <Button type="button" size="xs">
              Restart
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="destructive">
          <AlertTitle>Save failed</AlertTitle>
          <AlertDescription>Disk quota exceeded.</AlertDescription>
        </Alert>
      </>,
    )

    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(2)
    expect(alerts[0]).toHaveAttribute('data-slot', 'alert')
    expect(alerts[0]).toHaveAttribute('data-variant', 'default')
    expect(alerts[0]).toHaveClass('border', 'bg-card', 'text-card-foreground')
    expect(alerts[0]).not.toHaveClass('border-transparent')
    expect(screen.getByText('Update available')).toBeVisible()
    expect(screen.getByText('Restart to apply the update.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Restart' })).toBeVisible()
    expect(screen.getByText('Save failed')).toBeVisible()
    expect(alerts[1]).toHaveAttribute('data-slot', 'alert')
    expect(alerts[1]).toHaveAttribute('data-variant', 'destructive')
    expect(alerts[1]).toHaveClass(
      'border',
      'border-transparent',
      'bg-danger/10',
      'text-danger',
      '*:data-[slot=alert-description]:text-danger',
      'dark:bg-danger/20',
      '*:[svg]:text-current',
    )
    expect(alerts[1]).not.toHaveClass('bg-card')
    expect(alerts[1]).not.toHaveClass('border-danger/30')
    expect(alerts[1]).not.toHaveClass('border-destructive/30')
    expect(alertVariants({ variant: 'destructive' })).toBe(
      alertVariants({ variant: 'danger' }),
    )
  })

  test('Alert renders borderless semantic tone variants with expected data-variant, tint, text, and description classes', () => {
    render(
      <>
        <Alert variant="success">
          <svg aria-hidden="true" />
          <AlertTitle>Backup verified</AlertTitle>
          <AlertDescription>
            Checksums match. <a href="#audit">View log</a>
          </AlertDescription>
        </Alert>
        <Alert variant="info" role="status">
          <svg aria-hidden="true" />
          <AlertTitle>
            Offline mode <a href="#docs">enabled</a>
          </AlertTitle>
          <AlertDescription>Edits sync on reconnect.</AlertDescription>
        </Alert>
        <Alert variant="warning">
          <svg aria-hidden="true" />
          <AlertTitle>Storage quota near limit</AlertTitle>
          <AlertDescription>Archive old snapshots soon.</AlertDescription>
          <AlertAction>
            <Button type="button" variant="warning" size="xs">
              Manage
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="danger">
          <svg aria-hidden="true" />
          <AlertTitle>Sync conflict detected</AlertTitle>
          <AlertDescription>Review remote edits first.</AlertDescription>
        </Alert>
        <Alert variant={null}>
          <AlertTitle>Fallback variant</AlertTitle>
        </Alert>
      </>,
    )

    const standardTones = [
      {
        title: 'Backup verified',
        description: /Checksums match\./,
        variant: 'success',
        role: 'alert',
      },
      {
        title: /Offline mode/,
        description: 'Edits sync on reconnect.',
        variant: 'info',
        role: 'status',
      },
      {
        title: 'Sync conflict detected',
        description: 'Review remote edits first.',
        variant: 'danger',
        role: 'alert',
      },
    ] as const

    for (const { title, description, variant, role } of standardTones) {
      const titleEl = screen.getByText(title)
      const alert = titleEl.closest('[data-slot="alert"]')
      expect(alert).not.toBeNull()
      expect(alert).toHaveAttribute('role', role)
      expect(alert).toHaveAttribute('data-variant', variant)
      expect(alert).toHaveClass(
        'border',
        'border-transparent',
        `bg-${variant}/10`,
        `text-${variant}`,
        `*:data-[slot=alert-description]:text-${variant}`,
        `dark:bg-${variant}/20`,
        '*:[svg]:text-current',
      )
      expect(alert).not.toHaveClass('bg-card')
      expect(alert).not.toHaveClass(`border-${variant}/30`)
      expect(screen.getByText(description)).toBeVisible()
    }

    const warningAlert = screen
      .getByText('Storage quota near limit')
      .closest('[data-slot="alert"]')
    expect(warningAlert).not.toBeNull()
    expect(warningAlert).toHaveAttribute('role', 'alert')
    expect(warningAlert).toHaveAttribute('data-variant', 'warning')
    expect(warningAlert).toHaveClass(
      'border',
      'border-transparent',
      'bg-warning-badge/20',
      'text-warning',
      '*:data-[slot=alert-description]:text-warning',
      'dark:bg-warning/20',
      '*:[svg]:text-current',
    )
    expect(warningAlert).not.toHaveClass('bg-card')
    expect(warningAlert).not.toHaveClass('border-warning-badge/55')
    expect(warningAlert).not.toHaveClass('dark:border-warning/30')
    expect(screen.getByRole('button', { name: 'Manage' })).toBeVisible()

    // Links inside AlertTitle and AlertDescription keep underline and readable hover class
    const auditLink = screen.getByRole('link', { name: 'View log' })
    expect(auditLink.closest('[data-slot="alert-description"]')).toHaveClass(
      '[&_a]:underline',
      '[&_a]:hover:text-foreground',
    )
    const docsLink = screen.getByRole('link', { name: 'enabled' })
    expect(docsLink.closest('[data-slot="alert-title"]')).toHaveClass(
      '[&_a]:underline',
      '[&_a]:hover:text-foreground',
    )

    // Null variant safely resolves to default
    const fallbackAlert = screen
      .getByText('Fallback variant')
      .closest('[data-slot="alert"]')
    expect(fallbackAlert).toHaveAttribute('data-variant', 'default')
    expect(fallbackAlert).toHaveClass('bg-card', 'text-card-foreground')

    // AlertAction uses a grid trailing column instead of absolute positioning
    const actionEl = screen
      .getByRole('button', { name: 'Manage' })
      .closest('[data-slot="alert-action"]')
    expect(actionEl).toHaveClass(
      'col-start-2',
      'row-span-2',
      'group-has-[>svg]/alert:col-start-3',
    )
    expect(actionEl).not.toHaveClass('absolute')
    expect(warningAlert).toHaveClass(
      'has-[>svg]:has-data-[slot=alert-action]:grid-cols-[auto_1fr_auto]',
    )
    expect(warningAlert).not.toHaveClass('has-data-[slot=alert-action]:pr-18')
  })

  test('FieldHint renders a focusable icon tooltip button with accessible label', async () => {
    const user = userEvent.setup()

    render(
      <FieldHint
        label="Explain strict ZDR"
        content="Only route requests to providers enforcing zero data retention."
        delay={0}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Explain strict ZDR' })
    expect(trigger).toHaveAttribute('data-slot', 'field-hint')
    await user.hover(trigger)
    expect(
      await screen.findByText(
        'Only route requests to providers enforcing zero data retention.',
      ),
    ).toBeVisible()
  })

  test('Accordion expands and collapses sections via click and keyboard', async () => {
    const user = userEvent.setup()

    render(
      <Accordion>
        <AccordionItem value="first">
          <AccordionTrigger>First question</AccordionTrigger>
          <AccordionContent>First answer body</AccordionContent>
        </AccordionItem>
        <AccordionItem value="second">
          <AccordionTrigger>Second question</AccordionTrigger>
          <AccordionContent>Second answer body</AccordionContent>
        </AccordionItem>
      </Accordion>,
    )

    const firstTrigger = screen.getByRole('button', { name: 'First question' })
    const secondTrigger = screen.getByRole('button', {
      name: 'Second question',
    })

    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false')

    await user.click(firstTrigger)
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('First answer body')).toBeVisible()

    secondTrigger.focus()
    await user.keyboard('{Enter}')
    expect(secondTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Second answer body')).toBeVisible()
  })

  test('Badge renders variants and supports custom element via render prop', () => {
    render(
      <>
        <Badge>Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="destructive">Error</Badge>
        <Badge variant="secondary" render={<a href="#changelog" />}>
          v2.0
        </Badge>
        <Badge variant="ghost">Ghost</Badge>
        <Badge variant="link">Link</Badge>
      </>,
    )

    const defaultBadge = screen.getByText('Default')
    expect(defaultBadge).toHaveAttribute('data-slot', 'badge')
    expect(defaultBadge).toHaveAttribute('data-variant', 'default')
    expect(defaultBadge).toHaveClass(
      'border-primary-badge/30',
      'bg-primary-badge/10',
      'text-primary-badge-foreground',
      'dark:bg-primary-badge/20',
      'dark:[a]:hover:bg-primary-badge/30',
    )
    expect(defaultBadge).not.toHaveClass('border-transparent')

    const secondaryBadge = screen.getByText('Secondary')
    expect(secondaryBadge).toHaveAttribute('data-variant', 'secondary')
    expect(secondaryBadge).toHaveClass(
      'border-foreground/15',
      'bg-secondary',
      'text-secondary-foreground',
    )
    expect(secondaryBadge).not.toHaveClass('border-transparent')

    const errorBadge = screen.getByText('Error')
    expect(errorBadge).toHaveAttribute('data-variant', 'destructive')
    expect(errorBadge).toHaveClass(
      'border-destructive/30',
      'bg-destructive/10',
      'text-destructive',
      'dark:bg-destructive/20',
      'dark:[a]:hover:bg-destructive/30',
    )
    expect(errorBadge).not.toHaveClass('border-transparent')

    const linkBadge = screen.getByRole('link', { name: 'v2.0' })
    expect(linkBadge).toHaveAttribute('data-slot', 'badge')
    expect(linkBadge).toHaveAttribute('data-variant', 'secondary')
    expect(linkBadge).toHaveAttribute('href', '#changelog')
    expect(linkBadge).toHaveClass(
      'border-foreground/15',
      'bg-secondary',
      'text-secondary-foreground',
    )
    expect(linkBadge).not.toHaveClass('border-transparent')

    const ghostBadge = screen.getByText('Ghost')
    expect(ghostBadge).toHaveAttribute('data-variant', 'ghost')
    expect(ghostBadge).toHaveClass('border-transparent')

    const textLinkBadge = screen.getByText('Link')
    expect(textLinkBadge).toHaveAttribute('data-variant', 'link')
    expect(textLinkBadge).toHaveClass('border-transparent', 'text-primary')
  })

  test('Badge renders semantic status variants with expected data-variant and token classes', () => {
    render(
      <>
        <Badge variant="success">Verified</Badge>
        <Badge variant="warning">Pending</Badge>
        <Badge variant="destructive">Failed</Badge>
        <Badge variant="info">Syncing</Badge>
      </>,
    )

    const cases = [
      { label: 'Verified', variant: 'success' },
      { label: 'Failed', variant: 'destructive' },
      { label: 'Syncing', variant: 'info' },
    ] as const

    for (const { label, variant } of cases) {
      const badge = screen.getByText(label)
      expect(badge).toHaveAttribute('data-slot', 'badge')
      expect(badge).toHaveAttribute('data-variant', variant)
      expect(badge).toHaveClass(
        `border-${variant}/30`,
        `bg-${variant}/10`,
        `text-${variant}`,
        `dark:bg-${variant}/20`,
      )
      expect(badge).not.toHaveClass('border-transparent')
    }

    const pendingBadge = screen.getByText('Pending')
    expect(pendingBadge).toHaveAttribute('data-slot', 'badge')
    expect(pendingBadge).toHaveAttribute('data-variant', 'warning')
    expect(pendingBadge).toHaveClass(
      'border-warning-badge/55',
      'bg-warning-badge/20',
      'text-warning',
      'dark:border-warning/30',
      'dark:bg-warning/20',
    )
    expect(pendingBadge).not.toHaveClass('border-transparent')
  })

  test('Tabs switches active panels on click and keyboard navigation', async () => {
    const user = userEvent.setup()

    render(
      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>
        <TabsContent value="general">General tab panel</TabsContent>
        <TabsContent value="security">Security tab panel</TabsContent>
      </Tabs>,
    )

    const generalTab = screen.getByRole('tab', { name: 'General' })
    const securityTab = screen.getByRole('tab', { name: 'Security' })

    expect(generalTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('General tab panel')).toBeVisible()

    await user.click(securityTab)
    expect(securityTab).toHaveAttribute('aria-selected', 'true')
    expect(generalTab).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByText('Security tab panel')).toBeVisible()

    await user.keyboard('{ArrowLeft}')
    expect(generalTab).toHaveFocus()
  })

  test('Tabs forwards vertical orientation for aria-orientation and ArrowDown/ArrowUp navigation', async () => {
    const user = userEvent.setup()

    render(
      <Tabs defaultValue="account" orientation="vertical">
        <TabsList>
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
        </TabsList>
        <TabsContent value="account">Account panel</TabsContent>
        <TabsContent value="billing">Billing panel</TabsContent>
      </Tabs>,
    )

    const tablist = screen.getByRole('tablist')
    expect(tablist).toHaveAttribute('aria-orientation', 'vertical')

    const accountTab = screen.getByRole('tab', { name: 'Account' })
    const billingTab = screen.getByRole('tab', { name: 'Billing' })

    accountTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(accountTab).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(billingTab).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(accountTab).toHaveFocus()
  })

  test('TabsTrigger uses elevated card surface on default active pill and keeps line variant transparent', () => {
    render(
      <>
        <Tabs defaultValue="overview">
          <TabsList aria-label="Default tabs">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">Overview panel</TabsContent>
          <TabsContent value="details">Details panel</TabsContent>
        </Tabs>
        <Tabs defaultValue="summary">
          <TabsList aria-label="Line tabs" variant="line">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
          <TabsContent value="summary">Summary panel</TabsContent>
          <TabsContent value="history">History panel</TabsContent>
        </Tabs>
      </>,
    )

    const defaultList = screen.getByRole('tablist', { name: 'Default tabs' })
    expect(defaultList).toHaveAttribute('data-variant', 'default')
    expect(defaultList).toHaveClass('bg-muted')

    const lineList = screen.getByRole('tablist', { name: 'Line tabs' })
    expect(lineList).toHaveAttribute('data-variant', 'line')
    expect(lineList).toHaveClass('bg-transparent')
    expect(lineList).not.toHaveClass('bg-muted')

    const activeDefaultTab = screen.getByRole('tab', { name: 'Overview' })
    const inactiveDefaultTab = screen.getByRole('tab', { name: 'Details' })
    const activeLineTab = screen.getByRole('tab', { name: 'Summary' })

    expect(activeDefaultTab).toHaveAttribute('data-active')
    expect(inactiveDefaultTab).not.toHaveAttribute('data-active')
    expect(activeLineTab).toHaveAttribute('data-active')

    for (const tab of [activeDefaultTab, activeLineTab]) {
      expect(tab).toHaveClass(
        'data-active:text-foreground',
        'dark:data-active:text-foreground',
        'group-data-[variant=default]/tabs-list:data-active:bg-card',
        'group-data-[variant=default]/tabs-list:data-active:shadow-sm',
        'dark:group-data-[variant=default]/tabs-list:data-active:border-input',
        'group-data-[variant=line]/tabs-list:bg-transparent',
        'group-data-[variant=line]/tabs-list:data-active:bg-transparent',
        'group-data-[variant=line]/tabs-list:data-active:shadow-none',
        'dark:group-data-[variant=line]/tabs-list:data-active:border-transparent',
        'dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent',
      )
      expect(tab).not.toHaveClass('data-active:bg-background')
      expect(tab).not.toHaveClass('dark:data-active:bg-input/30')
      expect(tab).not.toHaveClass('dark:data-active:border-input')
    }
  })

  test('Popover opens on trigger click and closes on Escape', async () => {
    const user = userEvent.setup()

    render(
      <Popover>
        <PopoverTrigger render={<Button type="button" />}>
          Open details
        </PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>Sync status</PopoverTitle>
            <PopoverDescription>
              Last verified 2 minutes ago.
            </PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>,
    )

    const trigger = screen.getByRole('button', { name: 'Open details' })
    await user.click(trigger)

    expect(await screen.findByText('Sync status')).toBeVisible()
    expect(screen.getByText('Last verified 2 minutes ago.')).toBeVisible()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByText('Sync status')).not.toBeInTheDocument()
    })
  })

  test('Calendar selects a single date, navigates months, and supports range selection', async () => {
    const user = userEvent.setup()

    const { unmount } = render(<SingleCalendarHarness />)

    expect(screen.getByText('June 2026')).toBeVisible()

    const day15 = screen.getByRole('button', { name: /15/ })
    await user.click(day15)
    expect(day15).toHaveAttribute('data-selected-single', 'true')

    await user.click(screen.getByRole('button', { name: /next month/i }))
    expect(screen.getByText('July 2026')).toBeVisible()

    unmount()

    render(<RangeCalendarHarness />)

    const startDay = screen.getByRole('button', { name: /10/ })
    const endDay = screen.getByRole('button', { name: /14/ })
    await user.click(startDay)
    await user.click(endDay)

    expect(startDay).toHaveAttribute('data-range-start', 'true')
    expect(endDay).toHaveAttribute('data-range-end', 'true')
  })

  test('Calendar today cell clears background only on single selection and Avatar inherits custom border radius', () => {
    const today = new Date()
    const { container } = render(
      <>
        <Calendar mode="single" defaultMonth={today} selected={today} />
        <Avatar className="rounded-lg">
          <AvatarFallback>GL</AvatarFallback>
        </Avatar>
      </>,
    )

    const todayCell = container.querySelector('td.rdp-today')
    expect(todayCell).not.toBeNull()
    expect(todayCell?.className).toContain(
      'has-data-[selected-single=true]:bg-transparent',
    )
    expect(todayCell?.className).toContain(
      'has-data-[range-middle=true]:rounded-none',
    )

    const avatar = container.querySelector('[data-slot="avatar"]')
    expect(avatar?.className).toContain('after:rounded-[inherit]')
  })

  test('Checkbox toggles checked state via click and label, and respects disabled', async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()

    render(
      <>
        <div className="flex items-center gap-2">
          <Checkbox id="terms-check" onCheckedChange={onCheckedChange} />
          <Label htmlFor="terms-check">Accept terms</Label>
        </div>
        <Checkbox aria-label="Locked option" disabled />
      </>,
    )

    const checkbox = screen.getByRole('checkbox', { name: 'Accept terms' })
    expect(checkbox).toHaveAttribute('aria-checked', 'false')

    await user.click(screen.getByText('Accept terms'))
    expect(checkbox).toHaveAttribute('aria-checked', 'true')
    expect(onCheckedChange).toHaveBeenCalledTimes(1)

    const disabledCheckbox = screen.getByRole('checkbox', {
      name: 'Locked option',
    })
    expect(disabledCheckbox).toHaveAttribute('aria-disabled', 'true')
  })

  test('RadioGroup enforces single selection on click and keyboard navigation', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()

    render(
      <RadioGroup
        aria-label="Theme mode"
        defaultValue="light"
        onValueChange={onValueChange}
      >
        <div className="flex items-center gap-2">
          <RadioGroupItem id="rg-light" value="light" />
          <Label htmlFor="rg-light">Light</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="rg-dark" value="dark" />
          <Label htmlFor="rg-dark">Dark</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="rg-system" value="system" />
          <Label htmlFor="rg-system">System</Label>
        </div>
      </RadioGroup>,
    )

    const light = screen.getByRole('radio', { name: 'Light' })
    const dark = screen.getByRole('radio', { name: 'Dark' })
    const system = screen.getByRole('radio', { name: 'System' })

    expect(light).toHaveAttribute('aria-checked', 'true')
    expect(dark).toHaveAttribute('aria-checked', 'false')

    await user.click(dark)
    expect(dark).toHaveAttribute('aria-checked', 'true')
    expect(light).toHaveAttribute('aria-checked', 'false')
    expect(onValueChange).toHaveBeenCalled()

    await user.keyboard('{ArrowDown}')
    expect(system).toHaveAttribute('aria-checked', 'true')
  })

  test('Slider renders single or range thumbs and updates value on keyboard input', async () => {
    const user = userEvent.setup()

    const { container } = render(
      <>
        <Slider
          aria-label="Volume"
          defaultValue={40}
          min={0}
          max={100}
          step={5}
        />
        <Slider
          aria-label="Price range"
          defaultValue={[20, 80]}
          min={0}
          max={100}
        />
      </>,
    )

    const thumbs = container.querySelectorAll('[data-slot="slider-thumb"]')
    expect(thumbs).toHaveLength(3)

    // Base UI hides edge-aligned thumbs until layout measurement (0px in JSDOM),
    // so query hidden range inputs and verify aria-valuenow + keyboard updates.
    const sliderInputs = screen.getAllByRole('slider', { hidden: true })
    expect(sliderInputs).toHaveLength(3)
    expect(sliderInputs[0]).toHaveAttribute('aria-valuenow', '40')
    expect(sliderInputs[1]).toHaveAttribute('aria-valuenow', '20')
    expect(sliderInputs[2]).toHaveAttribute('aria-valuenow', '80')

    sliderInputs[0].focus()
    await user.keyboard('{ArrowRight}')
    expect(sliderInputs[0]).toHaveAttribute('aria-valuenow', '45')
  })

  test('InputGroup focuses input on addon click and invokes InputGroupButton handler', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn()

    render(
      <InputGroup>
        <InputGroupAddon>Search</InputGroupAddon>
        <InputGroupInput aria-label="Search query" defaultValue="tokens" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton onClick={onClear}>Clear</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>,
    )

    const input = screen.getByRole('textbox', { name: 'Search query' })
    await user.click(screen.getByText('Search'))
    expect(input).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  test('Toggle and ToggleGroup update pressed state in single and multiple modes', async () => {
    const user = userEvent.setup()

    render(
      <>
        <Toggle aria-label="Mute audio">Mute</Toggle>
        <ToggleGroup aria-label="Alignment" defaultValue={['left']}>
          <ToggleGroupItem value="left">Left</ToggleGroupItem>
          <ToggleGroupItem value="center">Center</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup aria-label="Formatting" multiple defaultValue={['bold']}>
          <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
          <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
        </ToggleGroup>
      </>,
    )

    const mute = screen.getByRole('button', { name: 'Mute audio' })
    expect(mute).toHaveAttribute('aria-pressed', 'false')
    await user.click(mute)
    expect(mute).toHaveAttribute('aria-pressed', 'true')

    const left = screen.getByRole('button', { name: 'Left' })
    const center = screen.getByRole('button', { name: 'Center' })
    expect(left).toHaveAttribute('aria-pressed', 'true')
    expect(center).toHaveAttribute('aria-pressed', 'false')

    await user.click(center)
    expect(center).toHaveAttribute('aria-pressed', 'true')
    expect(left).toHaveAttribute('aria-pressed', 'false')

    const bold = screen.getByRole('button', { name: 'Bold' })
    const italic = screen.getByRole('button', { name: 'Italic' })
    expect(bold).toHaveAttribute('aria-pressed', 'true')
    expect(italic).toHaveAttribute('aria-pressed', 'false')

    await user.click(italic)
    expect(bold).toHaveAttribute('aria-pressed', 'true')
    expect(italic).toHaveAttribute('aria-pressed', 'true')
  })

  test('ToggleGroup forwards vertical orientation for ArrowDown/ArrowUp navigation', async () => {
    const user = userEvent.setup()

    render(
      <ToggleGroup
        aria-label="Vertical alignment"
        orientation="vertical"
        defaultValue={['top']}
      >
        <ToggleGroupItem value="top">Top</ToggleGroupItem>
        <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
      </ToggleGroup>,
    )

    const group = screen.getByRole('group', { name: 'Vertical alignment' })
    expect(group).toHaveAttribute('data-orientation', 'vertical')

    const top = screen.getByRole('button', { name: 'Top' })
    const bottom = screen.getByRole('button', { name: 'Bottom' })

    top.focus()
    await user.keyboard('{ArrowRight}')
    expect(top).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(bottom).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(top).toHaveFocus()
  })

  test('Empty renders structured empty state slots, polymorphic title, paragraph description, and action content', () => {
    const { container } = render(
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <span aria-hidden="true">+</span>
          </EmptyMedia>
          <EmptyTitle render={<h2>No items yet</h2>} />
          <EmptyDescription>Create your first item to begin.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" size="sm">
            Create item
          </Button>
        </EmptyContent>
      </Empty>,
    )

    expect(container.querySelector('[data-slot="empty"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="empty-header"]')).not.toBeNull()
    expect(container.querySelector('[data-slot="empty-icon"]')).toHaveAttribute(
      'data-variant',
      'icon',
    )
    expect(
      container.querySelector('[data-slot="empty-content"]'),
    ).not.toBeNull()

    const title = screen.getByRole('heading', {
      level: 2,
      name: 'No items yet',
    })
    expect(title).toBeVisible()
    expect(title).toHaveAttribute('data-slot', 'empty-title')

    const description = screen.getByText('Create your first item to begin.')
    expect(description).toBeVisible()
    expect(description.tagName).toBe('P')
    expect(description).toHaveAttribute('data-slot', 'empty-description')

    expect(screen.getByRole('button', { name: 'Create item' })).toBeVisible()
  })

  test('Empty supports default and outline dashed border variants', () => {
    const { container } = render(
      <>
        <Empty>
          <EmptyTitle>Default empty</EmptyTitle>
        </Empty>
        <Empty variant="outline">
          <EmptyTitle>Outline empty</EmptyTitle>
        </Empty>
      </>,
    )

    const empties = container.querySelectorAll('[data-slot="empty"]')
    expect(empties).toHaveLength(2)

    expect(empties[0]).toHaveAttribute('data-variant', 'default')
    expect(empties[0]).not.toHaveClass('border')
    expect(empties[0]).not.toHaveClass('border-dashed')

    expect(empties[1]).toHaveAttribute('data-variant', 'outline')
    expect(empties[1]).toHaveClass('border', 'border-dashed')
  })

  test('SidebarGroupLabel collapses height without negative margin or pointer capture and SidebarSeparator uses auto horizontal width', () => {
    const { container } = render(
      <SidebarProvider defaultOpen={false}>
        <Sidebar collapsible="icon">
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Workspace</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>Home</SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupLabel>Analytics</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>Reports</SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>,
    )

    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')

    const labels = container.querySelectorAll(
      '[data-slot="sidebar-group-label"]',
    )
    expect(labels).toHaveLength(2)
    for (const label of labels) {
      expect(label).toHaveClass(
        'overflow-hidden',
        'whitespace-nowrap',
        'transition-[height,padding,opacity,visibility]',
        'group-data-[collapsible=icon]:pointer-events-none',
        'group-data-[collapsible=icon]:invisible',
        'group-data-[collapsible=icon]:h-0',
        'group-data-[collapsible=icon]:py-0',
        'group-data-[collapsible=icon]:opacity-0',
        'group-data-[collapsible=icon]:select-none',
      )
      expect(label).not.toHaveClass('group-data-[collapsible=icon]:-mt-8')
    }

    const separator = container.querySelector('[data-slot="sidebar-separator"]')
    expect(separator).not.toBeNull()
    expect(separator).toHaveClass(
      'mx-2',
      'data-horizontal:w-auto',
      'bg-sidebar-border',
    )
    expect(separator).not.toHaveClass('data-horizontal:w-full')
  })

  test('interactive SidebarGroupLabel is skipped by Tab when icon-collapsed and focusable when expanded', async () => {
    const user = userEvent.setup()

    const renderSidebar = (open: boolean) => (
      <SidebarProvider open={open}>
        <Sidebar collapsible="icon">
          <SidebarContent>
            <SidebarGroup>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>Before</SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel render={<button type="button" />}>
                Analytics
              </SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton>After</SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>
    )

    const { rerender } = render(renderSidebar(false))

    const beforeButton = screen.getByRole('button', { name: 'Before' })
    const afterButton = screen.getByRole('button', { name: 'After' })
    const collapsedLabel = document.querySelector(
      '[data-slot="sidebar-group-label"]',
    )
    expect(collapsedLabel).not.toBeNull()
    expect(collapsedLabel).toHaveAttribute('aria-hidden', 'true')
    expect(collapsedLabel).toHaveAttribute('inert')
    expect(collapsedLabel).toHaveAttribute('tabindex', '-1')
    expect(collapsedLabel).toHaveClass(
      'group-data-[collapsible=icon]:invisible',
    )

    beforeButton.focus()
    expect(beforeButton).toHaveFocus()
    await user.tab()
    expect(afterButton).toHaveFocus()
    expect(collapsedLabel).not.toHaveFocus()

    rerender(renderSidebar(true))

    const expandedLabel = screen.getByRole('button', { name: 'Analytics' })
    expect(expandedLabel).not.toHaveAttribute('aria-hidden')
    expect(expandedLabel).not.toHaveAttribute('inert')
    expect(expandedLabel).not.toHaveAttribute('tabindex', '-1')

    beforeButton.focus()
    expect(beforeButton).toHaveFocus()
    await user.tab()
    expect(expandedLabel).toHaveFocus()
    await user.tab()
    expect(afterButton).toHaveFocus()
  })

  test('Pagination renders semantic nav, active page link, and accessible ellipsis without redundant role', () => {
    const { container } = render(
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#page-1" />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#page-1">1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#page-2" isActive>
              2
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#page-3" />
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    )

    const nav = screen.getByRole('navigation', { name: 'pagination' })
    expect(nav).toHaveAttribute('data-slot', 'pagination')
    expect(nav).not.toHaveAttribute('role')

    const page1 = screen.getByRole('link', { name: '1' })
    const page2 = screen.getByRole('link', { name: '2' })
    expect(page1).not.toHaveAttribute('aria-current')
    expect(page2).toHaveAttribute('aria-current', 'page')
    expect(page2).toHaveAttribute('data-active', 'true')
    expect(page2).toHaveClass('border-border')

    const ellipsis = container.querySelector('[data-slot="pagination-ellipsis"]')
    expect(ellipsis).not.toBeNull()
    expect(ellipsis).not.toHaveAttribute('aria-hidden')
    expect(ellipsis?.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    expect(screen.getByText('More pages')).toHaveClass('sr-only')
  })

  test('Pagination supports native button rendering via render prop and blocks disabled link clicks', async () => {
    const user = userEvent.setup()
    const onPrevLinkClick = vi.fn()
    const onNextButtonClick = vi.fn()
    const onDisabledButtonClick = vi.fn()

    render(
      <>
        <Pagination aria-label="Button pagination">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                render={<button type="button" />}
                disabled
                onClick={onDisabledButtonClick}
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink render={<button type="button" />} isActive>
                1
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                render={<button type="button" />}
                onClick={onNextButtonClick}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>

        <Pagination aria-label="Link pagination">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#prev"
                disabled
                onClick={onPrevLinkClick}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </>,
    )

    const disabledPrevButton = screen.getByRole('button', {
      name: 'Go to previous page',
    })
    expect(disabledPrevButton).toBeDisabled()
    await user.click(disabledPrevButton)
    expect(onDisabledButtonClick).not.toHaveBeenCalled()

    const nextButton = screen.getByRole('button', { name: 'Go to next page' })
    expect(nextButton).toBeEnabled()
    await user.click(nextButton)
    expect(onNextButtonClick).toHaveBeenCalledTimes(1)

    const disabledPrevLink = screen.getByRole('link', {
      name: 'Go to previous page',
    })
    expect(disabledPrevLink).toHaveAttribute('aria-disabled', 'true')
    expect(disabledPrevLink).toHaveAttribute('tabindex', '-1')
    expect(disabledPrevLink).toHaveClass('pointer-events-none', 'opacity-50')
    disabledPrevLink.click()
    expect(onPrevLinkClick).not.toHaveBeenCalled()
  })

  test('Pagination disabled state blocks render-prop onClick and forwards native disabled to Button and custom Link components', async () => {
    const user = userEvent.setup()
    const onAnchorRenderClick = vi.fn()
    const onButtonRenderClick = vi.fn()
    const onCustomLinkClick = vi.fn()

    render(
      <Pagination aria-label="Disabled render pagination">
        <PaginationContent>
          <PaginationItem>
            <PaginationLink
              disabled
              render={<a href="/page/2" onClick={onAnchorRenderClick} />}
            >
              Anchor
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink
              disabled
              render={<Button type="button" onClick={onButtonRenderClick} />}
            >
              ButtonItem
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink
              disabled
              render={
                <CustomRouterLink href="#router" onClick={onCustomLinkClick} />
              }
            >
              RouterLink
            </PaginationLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    )

    const anchor = screen.getByRole('link', { name: 'Anchor' })
    anchor.click()
    expect(onAnchorRenderClick).not.toHaveBeenCalled()

    const buttonItem = screen.getByRole('button', { name: 'ButtonItem' })
    expect(buttonItem).toBeDisabled()
    await user.click(buttonItem)
    expect(onButtonRenderClick).not.toHaveBeenCalled()

    const routerLink = screen.getByRole('link', { name: 'RouterLink' })
    expect(routerLink).toHaveAttribute('data-router-disabled', 'true')
    expect(routerLink).toHaveAttribute('aria-disabled', 'true')
    routerLink.click()
    expect(onCustomLinkClick).not.toHaveBeenCalled()
  })

  test('Table renders all semantic slots with default col scope and overridable row scope', () => {
    const { container } = render(
      <Table>
        <TableCaption>Release build sizes</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Target</TableHead>
            <TableHead>Size</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableHead scope="row">macOS</TableHead>
            <TableCell>14.2 MB</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
            <TableCell>14.2 MB</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    )

    for (const slot of [
      'table-container',
      'table',
      'table-caption',
      'table-header',
      'table-body',
      'table-footer',
      'table-row',
      'table-head',
      'table-cell',
    ]) {
      expect(container.querySelector(`[data-slot="${slot}"]`)).not.toBeNull()
    }

    expect(screen.getByRole('columnheader', { name: 'Target' })).toHaveAttribute(
      'scope',
      'col',
    )
    expect(screen.getByRole('rowheader', { name: 'macOS' })).toHaveAttribute(
      'scope',
      'row',
    )
    expect(screen.getByText('Release build sizes').tagName).toBe('CAPTION')
  })

  test('Table supports simple, bordered, and card edge-to-edge variants', () => {
    const { container } = render(
      <>
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>Simple row</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Table variant="bordered">
          <TableBody>
            <TableRow>
              <TableCell>Bordered row</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Table variant="card">
          <TableBody>
            <TableRow>
              <TableCell>Card row</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </>,
    )

    const containers = container.querySelectorAll('[data-slot="table-container"]')
    expect(containers).toHaveLength(3)

    expect(containers[0]).toHaveAttribute('data-variant', 'simple')
    expect(containers[0]).not.toHaveClass('border')
    expect(containers[0]).not.toHaveClass('rounded-lg')

    expect(containers[1]).toHaveAttribute('data-variant', 'bordered')
    expect(containers[1]).toHaveClass('rounded-lg', 'border')

    expect(containers[2]).toHaveAttribute('data-variant', 'card')
    expect(containers[2]).toHaveClass(
      'border-y',
      '[&_th:first-child]:pl-(--card-spacing,1rem)',
      '[&_td:first-child]:pl-(--card-spacing,1rem)',
      '[&_th:last-child]:pr-(--card-spacing,1rem)',
      '[&_td:last-child]:pr-(--card-spacing,1rem)',
    )
    expect(containers[2]).not.toHaveClass('rounded-lg')
  })
})
