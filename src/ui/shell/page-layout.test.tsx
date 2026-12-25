import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createNoopCloseGuardService } from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import { createNoopConnectivityService } from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import { createNoopLogService } from '@app/services/log-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import { createNoopUpdateService } from '@app/services/update-service'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import { appConfig } from '@/app.config'
import { HomePage } from '@/features/home/pages/home-page'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { Page, PageHeader, PageSection, PageToolbar } from './page-layout'
import {
  SettingsItem,
  SettingsItemGroup,
  SettingsPage,
  SettingsPageSection,
  SettingsPageTitle,
} from './settings-layout'

function createTestServices(): AppServices {
  const storage = createMemoryPreferencesStorage()
  return {
    files: {
      capabilities: {
        open: 'unsupported',
        saveAs: 'unsupported',
        download: false,
      },
      openFile: async () => ({ status: 'cancelled' }),
      saveFile: async () => ({ status: 'cancelled' }),
      release: () => {},
    },
    clipboard: createClipboardService(
      {
        writeText: async () => ({ status: 'completed' }),
        clear: async () => ({ status: 'completed' }),
      },
      { write: 'available', clear: 'reliable' },
    ),
    activity: createActivityService({ subscribe: () => () => {} }),
    connectivity: createNoopConnectivityService(),
    hotkeys: createHotkeyService(createNativeBrowserHotkeySource()),
    theme: createThemeService(
      {
        readPreferences: () => null,
        writePreferences: () => true,
        getSystemTheme: () => 'light',
        subscribeToSystemTheme: () => () => {},
        applyTheme: () => {},
      },
      {
        defaultPalette: appConfig.defaultPalette,
        validPalettes: appConfig.palettes.map((palette) => palette.id),
      },
    ),
    preferences: createPreferencesService(storage, 'page-layout.test'),
    commands: createCommandService(),
    platform: {
      kind: 'browser',
      isMacOS: true,
      prefersReducedMotion: () => true,
      subscribeReducedMotion: () => () => {},
      subscribeOpenSettings: () => () => {},
      subscribeCheckForUpdates: () => () => {},
      isFullscreen: async () => false,
      subscribeFullscreenChange: () => () => {},
      revealWindow: async () => {},
      getBuildManifest: async () => ({
        buildId: 'test-build',
        version: '1.0.0',
        builtAt: '2026-01-01T00:00:00.000Z',
      }),
      openExternal: async () => true,
    },
    updates: createNoopUpdateService(),
    log: createNoopLogService(),
    closeGuard: createNoopCloseGuardService(),
  }
}

describe('PageLayout primitives', () => {
  test('applies Page width tiers, merges className, and forwards HTML/ARIA attributes', () => {
    const { rerender } = render(
      <Page data-testid="page" aria-label="Workspace overview">
        Content
      </Page>,
    )

    const defaultContainer = screen.getByTestId('page')
    expect(defaultContainer).toHaveClass(
      'mx-auto',
      'grid',
      'w-full',
      'min-w-0',
      'grid-cols-1',
      'gap-6',
      'max-w-5xl',
    )
    expect(defaultContainer).toHaveAttribute('aria-label', 'Workspace overview')

    rerender(
      <Page width="narrow" data-testid="page">
        Content
      </Page>,
    )
    expect(screen.getByTestId('page')).toHaveClass('max-w-2xl')
    expect(screen.getByTestId('page')).not.toHaveClass('max-w-5xl')

    rerender(
      <Page width="wide" data-testid="page">
        Content
      </Page>,
    )
    expect(screen.getByTestId('page')).toHaveClass('max-w-7xl')

    rerender(
      <Page width="full" className="gap-8" data-testid="page">
        Content
      </Page>,
    )
    const fullContainer = screen.getByTestId('page')
    expect(fullContainer).toHaveClass(
      'mx-auto',
      'grid',
      'w-full',
      'min-w-0',
      'grid-cols-1',
      'gap-8',
    )
    expect(fullContainer).not.toHaveClass('max-w-2xl', 'max-w-5xl', 'max-w-7xl')

    rerender(
      <Page className="md:grid-cols-2" data-testid="page">
        Content
      </Page>,
    )
    expect(screen.getByTestId('page')).toHaveClass(
      'min-w-0',
      'grid-cols-1',
      'md:grid-cols-2',
    )

    rerender(
      <Page className="grid-cols-2" data-testid="page">
        Content
      </Page>,
    )
    expect(screen.getByTestId('page')).toHaveClass('min-w-0', 'grid-cols-2')
    expect(screen.getByTestId('page')).not.toHaveClass('grid-cols-1')
  })

  test('renders PageHeader typography, optional slots, and responsive actions layout', () => {
    const { rerender } = render(
      <PageHeader title="Overview" data-testid="page-header" />,
    )

    const simpleHeader = screen.getByTestId('page-header')
    expect(simpleHeader).toHaveClass('grid', 'min-w-0', 'grid-cols-1', 'gap-1')
    const heading = within(simpleHeader).getByRole('heading', {
      level: 1,
      name: 'Overview',
    })
    expect(heading).toHaveClass('text-3xl', 'font-semibold', 'tracking-tight')
    expect(simpleHeader.querySelectorAll('p')).toHaveLength(0)

    rerender(
      <PageHeader
        data-testid="page-header"
        backLink={<a href="/docs">Back to Docs</a>}
        eyebrow="Workspace"
        title="Notes"
        description="Manage local notes and quick captures."
        actions={<button type="button">New Note</button>}
      />,
    )

    const fullHeader = screen.getByTestId('page-header')
    expect(fullHeader).toHaveClass(
      'flex',
      'min-w-0',
      'flex-wrap',
      'items-end',
      'justify-between',
      'gap-4',
    )
    expect(fullHeader.firstElementChild).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-1',
      'gap-1',
    )
    expect(
      within(fullHeader).getByRole('link', { name: 'Back to Docs' }),
    ).toBeVisible()
    expect(
      fullHeader.querySelector('[data-slot="page-header-back-link"]'),
    ).not.toBeNull()
    expect(screen.getByText('Workspace')).toHaveClass('eyebrow')
    expect(
      screen.getByText('Manage local notes and quick captures.'),
    ).toHaveClass('max-w-2xl', 'text-sm', 'text-muted-foreground')
    expect(
      within(fullHeader).getByRole('button', { name: 'New Note' }),
    ).toBeVisible()
  })

  test('renders semantic PageSection with optional title, description, actions, and ARIA attributes', () => {
    const { rerender } = render(
      <PageSection aria-label="Color swatches" data-testid="page-section">
        <div>Swatch grid</div>
      </PageSection>,
    )

    const unlabeledSection = screen.getByRole('region', {
      name: 'Color swatches',
    })
    expect(unlabeledSection.tagName).toBe('SECTION')
    expect(unlabeledSection).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-1',
      'gap-4',
    )
    expect(within(unlabeledSection).queryByRole('heading')).toBeNull()

    rerender(
      <PageSection
        data-testid="page-section"
        title="Recent activity"
        description="Latest workspace events."
        actions={<button type="button">Refresh</button>}
        className="gap-6 md:grid-cols-2"
      >
        <div>Items</div>
      </PageSection>,
    )

    const headedSection = screen.getByTestId('page-section')
    expect(headedSection).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-1',
      'gap-6',
      'md:grid-cols-2',
    )
    const sectionHeaderRow = headedSection.firstElementChild
    expect(sectionHeaderRow).toHaveClass(
      'flex',
      'min-w-0',
      'flex-wrap',
      'items-end',
      'justify-between',
      'gap-3',
    )
    expect(sectionHeaderRow?.firstElementChild).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-1',
      'gap-0.5',
    )
    const sectionHeading = within(headedSection).getByRole('heading', {
      level: 2,
      name: 'Recent activity',
    })
    expect(sectionHeading).toHaveClass(
      'text-lg',
      'font-medium',
      'tracking-tight',
    )
    expect(screen.getByText('Latest workspace events.')).toHaveClass(
      'text-sm',
      'text-muted-foreground',
    )
    expect(
      within(headedSection).getByRole('button', { name: 'Refresh' }),
    ).toBeVisible()

    rerender(
      <PageSection data-testid="page-section" className="grid-cols-2">
        <div>Column A</div>
        <div>Column B</div>
      </PageSection>,
    )
    expect(screen.getByTestId('page-section')).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-2',
    )
    expect(screen.getByTestId('page-section')).not.toHaveClass('grid-cols-1')
  })

  test('renders PageToolbar sticky from md breakpoint by default and supports stickyOnMobile opt-in', () => {
    const { rerender } = render(
      <PageToolbar
        data-testid="toolbar"
        aria-label="Page controls"
        className="px-4"
      >
        <span>Controls</span>
      </PageToolbar>,
    )

    const toolbar = screen.getByTestId('toolbar')
    expect(toolbar).toHaveClass(
      'md:sticky',
      'md:top-2',
      'z-20',
      'min-w-0',
      'rounded-xl',
      'border',
      'bg-background/90',
      'px-4',
    )
    expect(toolbar).not.toHaveClass('sticky', 'top-2')
    expect(toolbar).not.toHaveAttribute('stickyOnMobile')
    expect(toolbar).toHaveAttribute('aria-label', 'Page controls')
    expect(within(toolbar).getByText('Controls')).toBeVisible()

    rerender(
      <PageToolbar data-testid="toolbar" stickyOnMobile className="top-4">
        <span>Controls</span>
      </PageToolbar>,
    )
    const mobileStickyToolbar = screen.getByTestId('toolbar')
    expect(mobileStickyToolbar).toHaveClass('sticky', 'top-4', 'z-20')
    expect(mobileStickyToolbar).not.toHaveClass(
      'md:sticky',
      'md:top-2',
      'top-2',
    )
    expect(mobileStickyToolbar).not.toHaveAttribute('stickyOnMobile')

    rerender(
      <PageToolbar data-testid="toolbar" className="md:static">
        <span>Controls</span>
      </PageToolbar>,
    )
    const staticToolbar = screen.getByTestId('toolbar')
    expect(staticToolbar).toHaveClass('md:static')
    expect(staticToolbar).not.toHaveClass('md:sticky', 'sticky')
  })

  test('aligns SettingsPage layout components with PageLayout conventions', () => {
    const { container, rerender } = render(
      <SettingsPage className="bg-muted p-4">
        <SettingsPageTitle eyebrow="Preferences" title="Settings" />
        <SettingsPageSection title="Appearance" description="Theme controls">
          <div>Theme select</div>
        </SettingsPageSection>
      </SettingsPage>,
    )

    const outerWrapper = container.firstElementChild
    const innerColumn = outerWrapper?.firstElementChild
    expect(outerWrapper).toHaveClass('bg-muted', 'p-4')
    expect(outerWrapper).not.toHaveClass('max-w-2xl')
    expect(innerColumn).toHaveClass(
      'mx-auto',
      'grid',
      'w-full',
      'min-w-0',
      'grid-cols-1',
      'gap-6',
      'max-w-2xl',
    )
    expect(innerColumn).not.toHaveClass('mx-0', 'bg-muted', 'p-4')
    expect(screen.getByText('Preferences')).toHaveClass('eyebrow')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Settings' }),
    ).toHaveClass('text-3xl', 'font-semibold', 'tracking-tight')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Appearance' }),
    ).toHaveClass('text-lg', 'font-medium', 'tracking-tight')

    rerender(
      <SettingsPage centered={false} className="p-2">
        <SettingsPageTitle title="Left Settings" />
      </SettingsPage>,
    )
    const leftOuter = container.firstElementChild
    const leftInner = leftOuter?.firstElementChild
    expect(leftOuter).toHaveClass('p-2')
    expect(leftOuter).not.toHaveClass('max-w-2xl')
    expect(leftInner).toHaveClass('mx-0', 'max-w-2xl')
    expect(leftInner).not.toHaveClass('mx-auto', 'p-2')

    rerender(
      <SettingsPage width="full" className="bg-card">
        <SettingsPageTitle title="Full Settings" />
      </SettingsPage>,
    )
    const fullOuter = container.firstElementChild
    const fullInner = fullOuter?.firstElementChild
    expect(fullOuter).toHaveClass('bg-card')
    expect(fullInner).toHaveClass('mx-auto', 'w-full')
    expect(fullInner).not.toHaveClass('mx-0', 'max-w-2xl', 'bg-card')
  })

  test('renders standalone SettingsItem with card surface, outline border, and responsive spacing', () => {
    const { container } = render(
      <SettingsItem
        title="Color theme"
        description="Choose the color palette."
        action={<button type="button">Change</button>}
        className="px-4"
      />,
    )

    const item = container.querySelector('[data-slot="item"]')
    const content = container.querySelector('[data-slot="item-content"]')
    expect(item).toHaveClass(
      'flex-col',
      'items-start',
      'gap-2.5',
      'sm:flex-row',
      'sm:items-center',
      'sm:gap-x-12',
      'rounded-lg',
      'border',
      'border-border',
      'bg-card',
      'text-card-foreground',
      'px-4',
    )
    expect(content).toHaveClass('min-w-0')
    expect(screen.getByText('Color theme')).toBeVisible()
    expect(screen.getByText('Choose the color palette.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Change' })).toBeVisible()
  })

  test('renders stacked SettingsItem without sm:flex-row or sm:items-center centering', () => {
    const { container } = render(
      <SettingsItem
        title="Ambient gradient"
        description="Choose the background gradient fill behind frosted glass surfaces."
        layout="stacked"
        action={<div data-testid="stacked-control">Presets</div>}
      />,
    )

    const item = container.querySelector('[data-slot="item"]')
    expect(item).toHaveClass(
      'flex-col',
      'items-stretch',
      'gap-2.5',
      'sm:gap-3',
      'bg-card',
      'text-card-foreground',
    )
    expect(item).not.toHaveClass(
      'items-start',
      'items-center',
      'sm:flex-row',
      'sm:items-center',
      'sm:gap-x-12',
    )
    expect(screen.getByTestId('stacked-control')).toBeVisible()
  })

  test('renders SettingsItemGroup as a unified card container with dividers and custom className', () => {
    const { rerender } = render(
      <SettingsItemGroup>
        <SettingsItem
          title="Color theme"
          description="Choose a color palette."
          action={<button type="button">Default</button>}
        />
        <SettingsItem
          title="Mode"
          description="Follow system, light, or dark mode."
          action={<button type="button">System</button>}
        />
        {null}
      </SettingsItemGroup>,
    )

    const group = screen.getByRole('list')
    expect(group).toHaveAttribute('data-slot', 'item-group')
    expect(group).toHaveClass(
      'gap-0',
      'has-data-[size=sm]:gap-0',
      'has-data-[size=xs]:gap-0',
      'divide-y',
      'divide-border',
      'overflow-hidden',
      'rounded-lg',
      'border',
      'border-border',
      'bg-card',
      'text-card-foreground',
      '*:data-[slot=item]:rounded-none',
      '*:data-[slot=item]:border-x-0',
      '*:data-[slot=item]:border-t-0',
      '*:data-[slot=item]:last:border-b-0',
    )
    expect(group).not.toHaveClass(
      'gap-4',
      'has-data-[size=sm]:gap-2.5',
      'has-data-[size=xs]:gap-2',
    )
    expect(group.querySelectorAll('[data-slot="item"]')).toHaveLength(2)

    rerender(
      <SettingsItemGroup className="rounded-xl">
        <SettingsItem
          title="Runtime"
          description="Active host adapter."
          action={<span>browser</span>}
        />
      </SettingsItemGroup>,
    )

    const singleGroup = screen.getByRole('list')
    expect(singleGroup).toHaveClass('rounded-xl', 'gap-0', 'divide-y')
    expect(singleGroup).not.toHaveClass('rounded-lg')
    expect(singleGroup.querySelectorAll('[data-slot="item"]')).toHaveLength(1)
  })

  test('renders HomePage using shared Page and PageHeader primitives', async () => {
    const services = createTestServices()
    const rootRoute = createRootRoute({
      component: HomePage,
    })
    const router = createRouter({
      routeTree: rootRoute,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })

    const { container } = render(
      <AppProviders services={services}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: `Welcome to ${appConfig.name}`,
    })
    expect(heading).toBeVisible()
    expect(container.firstElementChild).toHaveClass(
      'mx-auto',
      'grid',
      'w-full',
      'gap-6',
      'max-w-5xl',
    )
  })
})
