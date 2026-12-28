import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppShell } from '@ui/shell/app-shell'
import { describe, expect, test } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { ThemePreviewBar } from './components/theme-preview-bar'
import { ComponentsGalleryPage } from './pages/components-gallery-page'
import { FoundationsPage } from './pages/foundations-page'
import { TypographyPage } from './pages/typography-page'

function createShowcaseServices(): AppServices {
  const storage = createMemoryPreferencesStorage()
  let storedTheme: {
    palette: string
    preference: 'light' | 'dark' | 'system'
  } | null = null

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
        readPreferences: () => storedTheme,
        writePreferences: (next) => {
          storedTheme = next
          return true
        },
        getSystemTheme: () => 'light',
        subscribeToSystemTheme: () => () => {},
        applyTheme: () => {},
      },
      {
        defaultPalette: appConfig.defaultPalette,
        validPalettes: appConfig.palettes.map((palette) => palette.id),
      },
    ),
    preferences: createPreferencesService(storage, 'showcase.pref'),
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

function renderShowcaseRoute(initialPath: string) {
  const services = createShowcaseServices()

  const rootRoute = createRootRoute({
    component: function ShowcaseRoot() {
      return (
        <AppShell
          pathname={router.state.location.pathname}
          onNavigate={(path) => {
            void router.navigate({ to: path })
          }}
        >
          <Outlet />
        </AppShell>
      )
    },
  })

  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <h1>Home</h1>,
  })

  const foundationsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/design-system',
    component: FoundationsPage,
  })

  const componentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/design-system/components',
    component: ComponentsGalleryPage,
  })

  const typographyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/design-system/typography',
    component: TypographyPage,
  })

  const routeTree = rootRoute.addChildren([
    homeRoute,
    foundationsRoute,
    componentsRoute,
    typographyRoute,
  ])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })

  render(
    <AppProviders services={services}>
      <RouterProvider router={router} />
    </AppProviders>,
  )

  return { services, router }
}

describe('Design System showcase pages', () => {
  test('renders Foundations with live token swatches, typography, radii, and live theme/palette controls', async () => {
    const user = userEvent.setup()
    const { services } = renderShowcaseRoute('/design-system')

    expect(
      await screen.findByRole('heading', {
        name: 'Foundations & Visual Tokens',
      }),
    ).toBeVisible()
    expect(screen.getByText('--surface')).toBeVisible()
    expect(screen.getByText('--accent')).toBeVisible()
    expect(screen.getByText('--chart-1')).toBeVisible()
    expect(screen.getByText('Typography Scale')).toBeVisible()
    expect(screen.getByText('Border Radius Scale')).toBeVisible()

    // Switch mode and palette from the live preview bar
    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(services.theme.getSnapshot().preference).toBe('dark')

    const paletteTrigger = screen.getByRole('combobox', {
      name: 'Color palette',
    })
    await user.click(paletteTrigger)
    await user.click(await screen.findByRole('option', { name: 'Forest' }))
    expect(services.theme.getSnapshot().palette).toBe('forest')

    await user.click(paletteTrigger)
    await user.click(
      await screen.findByRole('option', { name: 'Catppuccin Mocha' }),
    )
    expect(services.theme.getSnapshot().palette).toBe('catppuccin-mocha')
    expect(
      screen.getByTestId('palette-trigger-swatch-catppuccin-mocha'),
    ).toHaveAttribute('data-palette', 'catppuccin-mocha')

    // Switch sidebar variant and collapse mode live from the preview bar
    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-variant', 'inset')
    expect(screen.getByTestId('sidebar-variant-inset')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('sidebar-collapsible-icon')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByTestId('sidebar-variant-floating'))
    expect(sidebar).toHaveAttribute('data-variant', 'floating')
    expect(screen.getByTestId('sidebar-variant-floating')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByTestId('sidebar-variant-sidebar'))
    expect(sidebar).toHaveAttribute('data-variant', 'sidebar')

    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(sidebar).toHaveAttribute('data-state', 'collapsed')
      expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    })

    await user.click(screen.getByTestId('sidebar-collapsible-offcanvas'))
    expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')
    expect(screen.getByTestId('sidebar-collapsible-offcanvas')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Reset button reverts live sidebar overrides back to app.config.ts defaults
    const resetButton = screen.getByTestId('preview-reset-sidebar-style')
    expect(resetButton).toBeVisible()
    await user.click(resetButton)
    expect(sidebar).toHaveAttribute('data-variant', 'inset')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    expect(
      screen.queryByTestId('preview-reset-sidebar-style'),
    ).not.toBeInTheDocument()
  })

  test('renders the 8 composed bento cards and interactive controls on Components Gallery', async () => {
    const user = userEvent.setup()
    renderShowcaseRoute('/design-system/components')

    expect(
      await screen.findByRole('heading', { name: 'Composed App Preview' }),
    ).toBeVisible()

    // Verify all 8 composed cards are rendered
    expect(screen.getByTestId('gallery-card-activity')).toBeVisible()
    expect(screen.getByTestId('gallery-card-config')).toBeVisible()
    expect(screen.getByTestId('gallery-card-progress')).toBeVisible()
    expect(screen.getByTestId('gallery-card-empty')).toBeVisible()
    expect(screen.getByTestId('gallery-card-summary')).toBeVisible()
    expect(screen.getByTestId('gallery-card-recent')).toBeVisible()
    expect(screen.getByTestId('gallery-card-preferences')).toBeVisible()
    expect(screen.getByTestId('gallery-card-navigation')).toBeVisible()

    // Toggle Switch inside Preferences card
    const autoSyncSwitch = screen.getByRole('switch', {
      name: 'Auto-sync template metadata',
    })
    expect(autoSyncSwitch).toHaveAttribute('aria-checked', 'true')
    await user.click(autoSyncSwitch)
    expect(autoSyncSwitch).toHaveAttribute('aria-checked', 'false')

    // Toggle Skeleton state inside Sidebar & States card
    const navigationCard = screen.getByTestId('gallery-card-navigation')
    for (const [label, variant] of [
      ['Link', 'link'],
      ['Success', 'success'],
      ['Info', 'info'],
      ['Warning', 'warning'],
      ['Destructive', 'destructive'],
    ] as const) {
      expect(
        within(navigationCard).getByRole('button', { name: label }),
      ).toHaveAttribute('data-variant', variant)
    }
    expect(
      within(navigationCard).queryByRole('button', { name: 'Danger' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Skeleton' }))
    expect(screen.getByTestId('gallery-skeleton-preview')).toBeVisible()

    // Open AlertDialog from Empty State card and verify Confirm closes dialog and restores focus
    const createSnapshotButton = screen.getByRole('button', {
      name: 'Create Snapshot',
    })
    await user.click(createSnapshotButton)
    expect(await screen.findByText('Create local snapshot?')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => {
      expect(
        screen.queryByText('Create local snapshot?'),
      ).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(createSnapshotButton).toHaveFocus()
    })

    // Trigger Command Palette and Shortcut Sheet directly from the preview bar
    const previewBar = screen.getByTestId('theme-preview-bar')
    await user.click(
      within(previewBar).getByRole('button', { name: /Palette/i }),
    )
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')

    await user.click(
      within(previewBar).getByRole('button', { name: /Shortcuts/i }),
    )
    expect(screen.getByTestId('shortcut-sheet')).toBeVisible()
  })

  test('renders Typography & Prose specimens with centered ThemePreviewBar dividers and no redundant view switcher', async () => {
    renderShowcaseRoute('/design-system/typography')

    const pageRoot = await screen.findByTestId('design-system-typography')
    expect(pageRoot).toBeVisible()
    expect(pageRoot).toHaveClass('max-w-7xl')
    const readingColumn = screen.getByTestId('typography-reading-column')
    expect(readingColumn).toHaveClass('mx-auto', 'grid', 'w-full', 'max-w-3xl')
    expect(
      within(readingColumn).getByRole('heading', {
        level: 1,
        name: 'Typography & Prose',
      }),
    ).toBeVisible()

    const previewBar = screen.getByTestId('theme-preview-bar')
    expect(readingColumn.contains(previewBar)).toBe(false)
    expect(
      within(previewBar).queryByRole('navigation', {
        name: 'Design system views',
      }),
    ).toBeNull()
    expect(within(previewBar).queryByRole('tablist')).toBeNull()
    const separators = previewBar.querySelectorAll('[data-slot="separator"]')
    expect(separators.length).toBeGreaterThan(0)
    for (const separator of separators) {
      expect(separator).toHaveClass('data-vertical:self-center')
      expect(separator).not.toHaveClass('data-vertical:self-stretch')
    }

    // Headings, lists, blockquote, code block, and table
    expect(
      screen.getByRole('heading', { level: 2, name: 'Headings & Body Copy' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'Subsection heading (H3)',
      }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { level: 4, name: 'Minor group label (H4)' }),
    ).toBeVisible()
    expect(pageRoot.querySelector('ul ul')).not.toBeNull()
    expect(pageRoot.querySelector('ol')).not.toBeNull()
    expect(pageRoot.querySelector('dl')).not.toBeNull()
    expect(pageRoot.querySelector('blockquote')).not.toBeNull()
    expect(pageRoot.querySelector('pre code')).not.toBeNull()
    expect(pageRoot.querySelector('.text-primary')).toBeNull()
    expect(screen.getAllByRole('table')).toHaveLength(2)
    expect(screen.getByText('Main shell bundle')).toBeVisible()

    // Uncarded long-form Terms of Service article styled via global .prose on bare HTML
    const uncardedArticle = screen.getByTestId('typography-uncarded-article')
    expect(uncardedArticle.tagName).toBe('ARTICLE')
    expect(uncardedArticle).toHaveClass('prose')
    expect(uncardedArticle.closest('[data-slot="card"]')).toBeNull()
    expect(within(uncardedArticle).getByText('Terms of Service')).toBeVisible()
    expect(uncardedArticle.querySelector('ol')).not.toBeNull()
    expect(uncardedArticle.querySelector('ul ul')).not.toBeNull()
    expect(uncardedArticle.querySelector('blockquote')).not.toBeNull()
    expect(uncardedArticle.querySelector('pre code')).not.toBeNull()
    expect(within(uncardedArticle).getByRole('table')).toBeVisible()

    // Bare semantic elements inside the uncarded .prose article need no utility classes
    for (const selector of [
      'section > h3',
      'section > h4',
      'section > p',
      'section > ol',
      'section > ul',
      'blockquote',
      'pre',
      'table',
    ]) {
      const element = uncardedArticle.querySelector(selector)
      expect(element).not.toBeNull()
      expect(element?.getAttribute('class')).toBeNull()
    }

    // Embedded callouts use Alert primitives and opt out of prose styles via .not-prose
    const callouts = screen.getByTestId('typography-not-prose-callouts')
    expect(callouts).toHaveClass('not-prose')
    expect(callouts.closest('.prose')).not.toBeNull()
    const calloutAlerts = within(callouts).getAllByRole('alert')
    expect(calloutAlerts).toHaveLength(2)
    expect(calloutAlerts[0]).toHaveAttribute('data-variant', 'info')
    expect(calloutAlerts[1]).toHaveAttribute('data-variant', 'danger')
    expect(
      callouts.querySelectorAll('[data-slot="code"]').length,
    ).toBeGreaterThan(0)

    // Standalone inline code, eyebrows, and table Delta pills use shared primitives/classes
    expect(
      pageRoot.querySelectorAll('[data-slot="code"]').length,
    ).toBeGreaterThan(0)
    expect(
      pageRoot.querySelectorAll('p.eyebrow').length,
    ).toBeGreaterThanOrEqual(3)
    expect(
      pageRoot.querySelectorAll(
        '[data-slot="badge"][data-variant="secondary"]',
      ),
    ).toHaveLength(4)
  })

  test('renders token-driven palette swatch dots from base-tokens.css and supports custom palettes', async () => {
    const user = userEvent.setup()
    const customPalettes = [
      ...appConfig.palettes,
      { id: 'ocean', label: 'Ocean' },
    ] as const
    const baseServices = createShowcaseServices()
    const services: AppServices = {
      ...baseServices,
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
          validPalettes: customPalettes.map((palette) => palette.id),
        },
      ),
    }

    const baseTokensCss = readFileSync(
      resolve(process.cwd(), 'src/theme/base-tokens.css'),
      'utf8',
    )
    const tokensCss = readFileSync(
      resolve(process.cwd(), 'src/theme/tokens.css'),
      'utf8',
    )
    const previewBarSource = readFileSync(
      resolve(
        process.cwd(),
        'src/features/design-system/components/theme-preview-bar.tsx',
      ),
      'utf8',
    )

    // Ensure no palette colors are hardcoded in TypeScript
    expect(previewBarSource).not.toMatch(/oklch\(|#[0-9a-fA-F]{3,8}/)

    // Ensure base-tokens.css defines light & dark selectors for every built-in palette
    for (const palette of appConfig.palettes) {
      expect(baseTokensCss).toContain(`[data-palette="${palette.id}"]`)
      expect(baseTokensCss).toContain(`.dark [data-palette="${palette.id}"]`)
    }

    // Mount base-tokens.css, app tokens.css, plus a documented custom palette rule
    const style = document.createElement('style')
    style.textContent = `
      ${baseTokensCss}
      ${tokensCss}
      [data-palette="ocean"] { --accent: rgb(14, 116, 144); }
      .dark[data-palette="ocean"], .dark [data-palette="ocean"] { --accent: rgb(56, 189, 248); }
    `
    document.head.appendChild(style)

    try {
      const rootRoute = createRootRoute({
        component: () => <ThemePreviewBar palettes={customPalettes} />,
      })
      const router = createRouter({
        routeTree: rootRoute,
        history: createMemoryHistory({ initialEntries: ['/design-system'] }),
      })

      render(
        <AppProviders services={services}>
          <RouterProvider router={router} />
        </AppProviders>,
      )

      const paletteTrigger = await screen.findByRole('combobox', {
        name: 'Color palette',
      })
      const defaultTriggerSwatch = screen.getByTestId(
        'palette-trigger-swatch-default',
      )
      expect(defaultTriggerSwatch).toHaveAttribute('data-palette', 'default')
      expect(defaultTriggerSwatch.style.backgroundColor).toBe('var(--accent)')

      // Open the palette Select dropdown to inspect swatch dots for all built-in and custom palettes
      await user.click(paletteTrigger)
      const mochaOption = await screen.findByRole('option', {
        name: 'Catppuccin Mocha',
      })

      const oceanSwatch = screen.getByTestId('palette-swatch-ocean')
      const forestSwatch = screen.getByTestId('palette-swatch-forest')
      const mochaSwatch = screen.getByTestId('palette-swatch-catppuccin-mocha')

      // Even while another palette is active on <html>, each swatch resolves its own --accent
      document.documentElement.setAttribute('data-palette', 'forest')
      expect(oceanSwatch).toHaveAttribute('data-palette', 'ocean')
      expect(oceanSwatch.style.backgroundColor).toBe('var(--accent)')
      expect(
        getComputedStyle(oceanSwatch).getPropertyValue('--accent').trim(),
      ).toBe('rgb(14, 116, 144)')
      expect(
        getComputedStyle(forestSwatch).getPropertyValue('--accent').trim(),
      ).not.toBe('rgb(14, 116, 144)')
      expect(mochaSwatch).toHaveAttribute('data-palette', 'catppuccin-mocha')
      const mochaLightAccent = getComputedStyle(mochaSwatch)
        .getPropertyValue('--accent')
        .trim()
      expect(mochaLightAccent).not.toBe('')

      // Dark mode resolves each swatch's dark --accent independently
      document.documentElement.classList.add('dark')
      expect(
        getComputedStyle(oceanSwatch).getPropertyValue('--accent').trim(),
      ).toBe('rgb(56, 189, 248)')
      expect(
        getComputedStyle(mochaSwatch).getPropertyValue('--accent').trim(),
      ).not.toBe(mochaLightAccent)

      for (const palette of appConfig.palettes) {
        const swatch = screen.getByTestId(`palette-swatch-${palette.id}`)
        expect(swatch).toHaveAttribute('data-palette', palette.id)
        expect(swatch.style.backgroundColor).toBe('var(--accent)')
      }

      // Select a Catppuccin palette via the Select dropdown
      await user.click(mochaOption)
      expect(services.theme.getSnapshot().palette).toBe('catppuccin-mocha')
      expect(
        screen.getByTestId('palette-trigger-swatch-catppuccin-mocha'),
      ).toHaveAttribute('data-palette', 'catppuccin-mocha')

      // Reopen and select the custom Ocean palette
      await user.click(paletteTrigger)
      await user.click(await screen.findByRole('option', { name: 'Ocean' }))
      expect(services.theme.getSnapshot().palette).toBe('ocean')
      expect(
        screen.getByTestId('palette-trigger-swatch-ocean'),
      ).toHaveAttribute('data-palette', 'ocean')
    } finally {
      document.documentElement.classList.remove('dark')
      document.documentElement.removeAttribute('data-palette')
      style.remove()
    }
  })

  test('renders custom Glass ambient gradient swatches in ThemePreviewBar and updates selection', async () => {
    const user = userEvent.setup()
    const services = createShowcaseServices()
    services.theme.setPalette('glass')

    render(
      <AppProviders services={services}>
        <ThemePreviewBar
          glassBackdrops={[
            { id: 'sand', label: 'Sand' },
            { id: 'sea-glass', label: 'Sea Glass' },
            { id: 'aurora', label: 'Aurora' },
          ]}
          defaultGlassBackdrop="sea-glass"
        />
      </AppProviders>,
    )

    expect(screen.getByTestId('preview-glass-backdrop-picker')).toBeVisible()
    const seaGlassBtn = screen.getByTestId('preview-glass-backdrop-sea-glass')
    const auroraBtn = screen.getByTestId('preview-glass-backdrop-aurora')

    expect(seaGlassBtn).toHaveAttribute('aria-pressed', 'true')
    const seaGlassSwatch = seaGlassBtn.querySelector<HTMLElement>(
      '[data-glass-backdrop="sea-glass"]',
    )
    expect(seaGlassSwatch?.style.backgroundImage).toBe('var(--glass-swatch)')

    await user.click(auroraBtn)
    expect(auroraBtn).toHaveAttribute('aria-pressed', 'true')
    expect(seaGlassBtn).toHaveAttribute('aria-pressed', 'false')
  })

  test('toggles closeGuard from the Simulate unsaved changes switch on the Components gallery', async () => {
    const user = userEvent.setup()
    const { services } = renderShowcaseRoute('/design-system/components')

    const unsavedSwitch = await screen.findByRole('switch', {
      name: 'Simulate unsaved changes',
    })
    expect(unsavedSwitch).toHaveAttribute('aria-checked', 'false')
    expect(services.closeGuard.hasActiveGuards()).toBe(false)

    await user.click(unsavedSwitch)
    expect(unsavedSwitch).toHaveAttribute('aria-checked', 'true')
    expect(services.closeGuard.hasActiveGuards()).toBe(true)

    await user.click(unsavedSwitch)
    expect(unsavedSwitch).toHaveAttribute('aria-checked', 'false')
    expect(services.closeGuard.hasActiveGuards()).toBe(false)
  })

  test('renders the new primitive preview cards on the Components Gallery', async () => {
    const user = userEvent.setup()
    renderShowcaseRoute('/design-system/components')

    const alertsCard = await screen.findByTestId('gallery-card-alerts')
    expect(alertsCard).toBeVisible()
    for (const [label, variant] of [
      ['Stable', 'default'],
      ['v2.4', 'secondary'],
      ['Verified', 'success'],
      ['Syncing', 'info'],
      ['Pending', 'warning'],
      ['Action Required', 'destructive'],
    ] as const) {
      expect(within(alertsCard).getByText(label)).toHaveAttribute(
        'data-variant',
        variant,
      )
    }
    expect(within(alertsCard).queryByText('CSP Strict')).not.toBeInTheDocument()
    expect(within(alertsCard).queryByText('Failed')).not.toBeInTheDocument()

    expect(within(alertsCard).getAllByRole('alert')).toHaveLength(5)
    for (const [title, variant] of [
      ['Template sync available', 'default'],
      ['Backup verified', 'success'],
      ['Offline mode supported', 'info'],
      ['Storage quota at 85%', 'warning'],
      ['Sync conflict detected', 'danger'],
    ] as const) {
      const alert = within(alertsCard)
        .getByText(title)
        .closest('[data-slot="alert"]')
      expect(alert).toHaveAttribute('data-variant', variant)
    }
    expect(
      within(alertsCard).queryByText('Checksum verification failed'),
    ).not.toBeInTheDocument()

    expect(screen.getByTestId('gallery-card-calendar')).toBeVisible()
    expect(screen.getByTestId('gallery-card-attachments')).toBeVisible()
    expect(screen.getByTestId('gallery-card-disclosure')).toBeVisible()
    expect(screen.getByTestId('gallery-card-form-controls')).toBeVisible()

    // Empty State card uses Empty primitive with accessible h2 heading and p description
    const emptyCard = screen.getByTestId('gallery-card-empty')
    expect(emptyCard.querySelector('[data-slot="empty"]')).not.toBeNull()
    expect(
      within(emptyCard).getByRole('heading', {
        level: 2,
        name: 'No workspace snapshots yet',
      }),
    ).toBeVisible()
    expect(
      emptyCard.querySelector('[data-slot="empty-description"]')?.tagName,
    ).toBe('P')

    // Swipe Drawer inside Empty State card exposes a named radiogroup and discards unconfirmed edits on Cancel
    const swipeDrawerTrigger = within(emptyCard).getByRole('button', {
      name: 'Swipe Drawer',
    })
    await user.click(swipeDrawerTrigger)
    let swipeDrawer = await screen.findByTestId('gallery-swipe-drawer')
    expect(swipeDrawer).toBeVisible()
    const radioGroup = within(swipeDrawer).getByRole('radiogroup', {
      name: 'Schedule snapshot sync',
    })
    expect(radioGroup).toBeVisible()

    // Confirm "Next idle slot"
    await user.click(
      within(radioGroup).getByRole('radio', { name: /Next idle slot/i }),
    )
    await user.click(
      within(swipeDrawer).getByRole('button', { name: 'Confirm Schedule' }),
    )
    await waitFor(() => {
      expect(
        screen.queryByTestId('gallery-swipe-drawer'),
      ).not.toBeInTheDocument()
    })

    // Reopen, pick "Nightly archive", then Cancel -> should discard draft edit
    await user.click(swipeDrawerTrigger)
    swipeDrawer = await screen.findByTestId('gallery-swipe-drawer')
    expect(
      within(swipeDrawer).getByRole('radio', { name: /Next idle slot/i }),
    ).toBeChecked()
    await user.click(
      within(swipeDrawer).getByRole('radio', { name: /Nightly archive/i }),
    )
    await user.click(
      within(swipeDrawer).getByRole('button', { name: 'Cancel' }),
    )
    await waitFor(() => {
      expect(
        screen.queryByTestId('gallery-swipe-drawer'),
      ).not.toBeInTheDocument()
    })

    // Reopen once more -> confirmed "Next idle slot" is still selected
    await user.click(swipeDrawerTrigger)
    swipeDrawer = await screen.findByTestId('gallery-swipe-drawer')
    expect(
      within(swipeDrawer).getByRole('radio', { name: /Next idle slot/i }),
    ).toBeChecked()
    await user.click(
      within(swipeDrawer).getByRole('button', { name: 'Cancel' }),
    )
    await waitFor(() => {
      expect(
        screen.queryByTestId('gallery-swipe-drawer'),
      ).not.toBeInTheDocument()
    })

    // Recent Activity card uses ItemGroup with listitem children
    const recentCard = screen.getByTestId('gallery-card-recent')
    expect(recentCard.querySelector('[data-slot="item-group"]')).not.toBeNull()
    expect(within(recentCard).getByRole('list')).toBeVisible()
    expect(within(recentCard).getAllByRole('listitem')).toHaveLength(3)

    // Switch Tabs inside Tabs & Accordion card
    const disclosureCard = screen.getByTestId('gallery-card-disclosure')
    await user.click(
      within(disclosureCard).getByRole('tab', { name: 'Security' }),
    )
    expect(within(disclosureCard).getByText(/freezePrototype/i)).toBeVisible()

    // Remove an attachment and append a sample attachment inside Attachments card
    const attachmentsCard = screen.getByTestId('gallery-card-attachments')
    await user.click(
      within(attachmentsCard).getByRole('button', {
        name: 'Remove schema-migration.sql',
      }),
    )
    expect(
      within(attachmentsCard).queryByText('schema-migration.sql'),
    ).not.toBeInTheDocument()
    await user.click(
      within(attachmentsCard).getByRole('button', {
        name: 'Add sample attachment',
      }),
    )
    expect(within(attachmentsCard).getByText('snapshot-3.json')).toBeVisible()

    // Pagination card updates active page and disables Previous on page 1
    const paginationCard = screen.getByTestId('gallery-card-pagination')
    expect(paginationCard).toBeVisible()
    const prevPageButton = within(paginationCard).getByRole('button', {
      name: 'Go to previous page',
    })
    expect(prevPageButton).toBeDisabled()
    expect(
      within(paginationCard).getByRole('button', { name: '1' }),
    ).toHaveAttribute('aria-current', 'page')

    await user.click(
      within(paginationCard).getByRole('button', { name: 'Go to next page' }),
    )
    expect(
      within(paginationCard).getByRole('button', { name: '2' }),
    ).toHaveAttribute('aria-current', 'page')
    expect(prevPageButton).toBeEnabled()

    // DataTable card supports variant switching, search filtering, and sorting
    const dataTableCard = screen.getByTestId('gallery-card-data-table')
    expect(dataTableCard).toBeVisible()
    expect(
      dataTableCard.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'card')

    await user.click(
      within(dataTableCard).getByRole('button', { name: 'Bordered' }),
    )
    expect(
      dataTableCard.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'bordered')

    await user.click(
      within(dataTableCard).getByRole('button', { name: 'Simple' }),
    )
    expect(
      dataTableCard.querySelector('[data-slot="table-container"]'),
    ).toHaveAttribute('data-variant', 'simple')

    const filterInput =
      within(dataTableCard).getByPlaceholderText('Filter releases...')
    await user.type(filterInput, 'v2.4.0')
    expect(within(dataTableCard).getByText('v2.4.0')).toBeVisible()
  })
})
