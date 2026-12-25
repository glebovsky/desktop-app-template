import { ShellLabelsProvider } from '@app/config/shell-labels-context'
import {
  defaultShellLabels,
  defineAppConfig,
  resolveShellLabels,
} from '@app/config/template-defaults'
import type { AppConfig } from '@app/modules/define-module'
import { getShellNavigation } from '@app/modules/registry'
import {
  headerChromePreference,
  resolveEffectiveHeaderChrome,
} from '@app/preferences/shell-preferences'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import {
  type CloseGuardService,
  createNoopCloseGuardService,
} from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import {
  type ConnectivityListener,
  type ConnectivityService,
  createConnectivityService,
  createNoopConnectivityService,
} from '@app/services/connectivity-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import {
  createBoundaryErrorReporter,
  createLogService,
  createNoopLogService,
  type LogEntry,
  type LogService,
} from '@app/services/log-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import {
  createNoopUpdateService,
  type UpdateListener,
  type UpdateService,
  type UpdateState,
} from '@app/services/update-service'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SidebarInset } from '@ui/primitives/sidebar'
import { PlusIcon, RocketIcon } from 'lucide-react'
import type { ComponentProps, ReactNode, SVGProps } from 'react'
import { toast } from 'sonner'
import { describe, expect, test, vi } from 'vitest'
import { appConfig } from '@/app.config'
import { SettingsRoutePage } from '@/features/settings/pages/settings-page'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { APP_SHELL_MAIN_SCROLL_RESTORATION_ID, AppShell } from './app-shell'
import { ErrorBoundary } from './error-boundary'
import { ExternalLink } from './external-link'
import { NotFoundPage } from './not-found-page'
import { RouteErrorPage } from './route-error-page'
import { RoutePendingPage } from './route-pending-page'

function ExplodingComponent({ message = 'boom' }: { message?: string }): null {
  throw new Error(message)
}

function CustomIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" data-testid="custom-icon" {...props} />
}

function CustomBrandImage(props: ComponentProps<'img'>) {
  return (
    <img src="/brand.png" alt="" data-testid="custom-brand-image" {...props} />
  )
}

function CustomBrandBadge({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div data-testid="custom-brand-badge" className={className} {...props}>
      <RocketIcon className="size-4" aria-hidden="true" />
    </div>
  )
}

function WrappedBareBrandLogo({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div data-testid="wrapped-bare-logo" className={className} {...props}>
      <svg
        viewBox="0 0 32 32"
        className="size-full"
        data-testid="wrapped-bare-svg"
        aria-hidden="true"
      />
    </div>
  )
}

function createBaselineShellConfig(
  overrides: Partial<Parameters<typeof defineAppConfig>[0]> = {},
): AppConfig {
  return defineAppConfig({
    name: 'Baseline App',
    tagline: 'Workspace',
    storagePrefix: 'baseline-app',
    modules: [
      {
        id: 'home',
        label: 'Home',
        path: '/',
        icon: 'home',
        navGroup: 'primary',
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: 'settings',
        navGroup: 'secondary',
      },
    ],
    ...overrides,
  })
}

function createTestServices(
  overrides: Partial<AppServices['platform']> = {},
  updates: UpdateService = createNoopUpdateService(),
  log: LogService = createNoopLogService(),
  connectivity: ConnectivityService = createNoopConnectivityService(),
  closeGuard: CloseGuardService = createNoopCloseGuardService(),
): AppServices {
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
    connectivity,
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
    preferences: createPreferencesService(storage, 'test.pref'),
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
      ...overrides,
    },
    updates,
    log,
    closeGuard,
  }
}

function createRecordingLogService(): {
  readonly log: LogService
  readonly entries: LogEntry[]
} {
  const entries: LogEntry[] = []
  const log = createLogService([(entry) => entries.push(entry)], {
    subscribe: () => () => {},
  })

  return { log, entries }
}

function renderShellWithRouter(
  initialPath = '/',
  services = createTestServices(),
  onNavigateSpy = vi.fn(),
  config: AppConfig = appConfig,
  sidebarSearchAction?: ReactNode,
) {
  const rootRoute = createRootRoute({
    component: function RootWrapper() {
      const pathname = useRouterState({
        select: (state) => state.location.pathname,
      })
      return (
        <AppShell
          pathname={pathname}
          config={config}
          sidebarSearchAction={sidebarSearchAction}
          onNavigate={(path) => {
            onNavigateSpy(path)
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
    component: () => <h1>Home View</h1>,
  })

  const designSystemRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/design-system',
    component: () => <h1>Foundations View</h1>,
  })

  const designSystemComponentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/design-system/components',
    component: () => <h1>Components View</h1>,
  })

  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: SettingsRoutePage,
  })

  const reportsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reports',
    component: () => <h1>Reports Overview</h1>,
  })

  const reportsDailyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reports/daily',
    component: () => <h1>Daily Reports</h1>,
  })

  const countriesUkraineRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/countries/ua',
    component: () => <h1>Ukraine View</h1>,
  })

  const countriesGermanyRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/countries/de',
    component: () => <h1>Germany View</h1>,
  })

  const routeTree = rootRoute.addChildren([
    homeRoute,
    designSystemRoute,
    designSystemComponentsRoute,
    settingsRoute,
    reportsRoute,
    reportsDailyRoute,
    countriesUkraineRoute,
    countriesGermanyRoute,
  ])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
    scrollRestoration: true,
    scrollToTopSelectors: [
      `[data-scroll-restoration-id="${APP_SHELL_MAIN_SCROLL_RESTORATION_ID}"]`,
    ],
    defaultPendingComponent: RoutePendingPage,
    defaultErrorComponent: RouteErrorPage,
    defaultNotFoundComponent: NotFoundPage,
  })

  const view = render(
    <AppProviders services={services}>
      <RouterProvider router={router} />
    </AppProviders>,
  )

  return { view, router, services, onNavigateSpy }
}

describe('AppShell, CommandPalette, and ShortcutSheet', () => {
  test('opens Command Palette with Cmd+K, filters, navigates via Arrow/Enter, and closes on Escape', async () => {
    const user = userEvent.setup()
    const { onNavigateSpy } = renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    // Open with Cmd+K
    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByTestId('command-palette')).toBeVisible()

    // Search and select Settings via keyboard
    const searchInput = screen.getByLabelText('Search commands')
    await user.type(searchInput, 'Settings')
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}')

    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    expect(onNavigateSpy).toHaveBeenCalledWith('/settings')
    await screen.findByRole('heading', { name: 'Settings' })

    // Reopen and dismiss with Escape
    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })

  test('Command Palette wires combobox aria-activedescendant across ArrowDown/ArrowUp and restores focus on Escape', async () => {
    const user = userEvent.setup()
    renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    const triggerButton = screen.getByRole('button', {
      name: 'Open command palette',
    })
    triggerButton.focus()
    expect(triggerButton).toHaveFocus()

    await user.click(triggerButton)

    const dialog = await screen.findByTestId('command-palette')
    expect(dialog).toBeVisible()

    const combobox = screen.getByRole('combobox', { name: 'Search commands' })
    const listbox = screen.getByRole('listbox', { name: 'Available commands' })
    await waitFor(() => {
      expect(combobox).toHaveFocus()
    })
    expect(combobox).toHaveAttribute('aria-controls', listbox.id)

    const options = screen.getAllByRole('option')
    expect(options.length).toBeGreaterThan(2)

    expect(combobox).toHaveAttribute('aria-activedescendant', options[0].id)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowDown}')
    expect(combobox).toHaveAttribute('aria-activedescendant', options[1].id)
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    expect(options[0]).toHaveAttribute('aria-selected', 'false')

    await user.keyboard('{ArrowUp}')
    expect(combobox).toHaveAttribute('aria-activedescendant', options[0].id)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(triggerButton).toHaveFocus()
    })
  })

  test('opens Shortcut Sheet with Cmd+/, focuses close button, closes with Escape, and restores focus', async () => {
    const user = userEvent.setup()
    renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    const opener = screen.getByRole('button', { name: 'Open command palette' })
    opener.focus()
    expect(opener).toHaveFocus()

    await user.keyboard('{Meta>}/{/Meta}')
    expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
    expect(screen.getByText('Open command palette')).toBeVisible()
    expect(screen.getByText('Toggle sidebar')).toBeVisible()

    const closeButton = screen.getByRole('button', {
      name: 'Close keyboard shortcuts',
    })
    await waitFor(() => {
      expect(closeButton).toHaveFocus()
    })

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('shortcut-sheet')).not.toBeInTheDocument()
    })
    await waitFor(() => {
      expect(opener).toHaveFocus()
    })
  })

  test('toggles sidebar with Cmd+B and persists state via PreferencesService across icon and offcanvas modes', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    const { view } = renderShellWithRouter('/', services)

    await screen.findByRole('heading', { name: 'Home View' })
    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-variant', 'inset')
    expect(sidebar).toHaveAttribute('data-state', 'expanded')
    expect(sidebar).toHaveAttribute('data-collapsible', '')

    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(sidebar).toHaveAttribute('data-state', 'collapsed')
      expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    })

    // Unmount and remount with the same PreferencesService and a different config
    view.unmount()
    const offcanvasConfig: AppConfig = {
      ...appConfig,
      sidebar: {
        variant: 'floating',
        collapsible: 'offcanvas',
      },
    }
    renderShellWithRouter('/', services, vi.fn(), offcanvasConfig)

    await screen.findByRole('heading', { name: 'Home View' })
    const remountedSidebar = document.querySelector('[data-slot="sidebar"]')
    expect(remountedSidebar).toHaveAttribute('data-variant', 'floating')
    expect(remountedSidebar).toHaveAttribute('data-state', 'collapsed')
    expect(remountedSidebar).toHaveAttribute('data-collapsible', 'offcanvas')

    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(remountedSidebar).toHaveAttribute('data-state', 'expanded')
    })
  })

  test('supports collapsible sub-navigation when expanded and flyout + tooltips when icon-collapsed', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    renderShellWithRouter('/', services)

    await screen.findByRole('heading', { name: 'Home View' })

    // Sub-destinations are expanded by default
    expect(screen.getByRole('link', { name: 'Foundations' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Components' })).toBeVisible()

    // Collapse and re-expand the sub-navigation group
    const groupToggle = screen.getByTestId('sidebar-group-toggle-design-system')
    await user.click(groupToggle)
    await waitFor(() => {
      expect(
        screen.queryByRole('link', { name: 'Foundations' }),
      ).not.toBeInTheDocument()
    })
    await user.click(groupToggle)
    expect(
      await screen.findByRole('link', { name: 'Foundations' }),
    ).toBeVisible()

    // Collapse the sidebar into icon-rail mode
    await user.keyboard('{Meta>}b{/Meta}')
    const flyoutTrigger = await screen.findByTestId(
      'sidebar-group-flyout-trigger-design-system',
    )
    expect(flyoutTrigger).toBeVisible()

    // Hovering a flat collapsed icon item shows its tooltip
    const settingsLink = screen.getByRole('link', { name: 'Settings' })
    await user.hover(settingsLink)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('Settings')
    })
    await user.unhover(settingsLink)

    // Clicking the collapsed group icon opens the flyout menu with sub-destinations
    await user.click(flyoutTrigger)
    const flyout = await screen.findByTestId(
      'sidebar-group-flyout-design-system',
    )
    expect(flyout).toBeVisible()

    const componentsItem = screen.getByRole('menuitem', { name: 'Components' })
    await user.click(componentsItem)
    expect(
      await screen.findByRole('heading', { name: 'Components View' }),
    ).toBeVisible()
  })

  test('renders macOS overlay titlebar chrome across variants, collapse modes, and fullscreen', async () => {
    const user = userEvent.setup()

    // Web platform does not render macOS window chrome or titlebar strip
    const webView = renderShellWithRouter('/')
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.queryByTestId('macos-titlebar')).not.toBeInTheDocument()
    expect(screen.getByTestId('app-shell')).not.toHaveAttribute(
      'data-macos-window-chrome',
    )
    webView.view.unmount()

    const cases: ReadonlyArray<{
      readonly variant: 'sidebar' | 'inset' | 'floating'
      readonly collapsible: 'icon' | 'offcanvas'
    }> = [
      { variant: 'sidebar', collapsible: 'icon' },
      { variant: 'inset', collapsible: 'icon' },
      { variant: 'floating', collapsible: 'icon' },
      { variant: 'inset', collapsible: 'offcanvas' },
      { variant: 'sidebar', collapsible: 'offcanvas' },
      { variant: 'floating', collapsible: 'offcanvas' },
    ]

    for (const testCase of cases) {
      const fullscreenControl: { emit?: (fullscreen: boolean) => void } = {}
      const services = createTestServices({
        kind: 'desktop',
        isMacOS: true,
        subscribeFullscreenChange: (listener) => {
          fullscreenControl.emit = listener
          return () => {}
        },
      })
      const customConfig: AppConfig = {
        ...appConfig,
        header: {
          showBreadcrumbs: true,
        },
        sidebar: {
          variant: testCase.variant,
          collapsible: testCase.collapsible,
        },
      }
      const { view } = renderShellWithRouter(
        '/',
        services,
        vi.fn(),
        customConfig,
      )
      await screen.findByRole('heading', { name: 'Home View' })

      const appShell = screen.getByTestId('app-shell')
      const titlebar = screen.getByTestId('macos-titlebar')
      const sidebarHeader = screen.getByTestId('app-sidebar-header')
      const shellHeader = screen.getByTestId('app-shell-header')
      expect(appShell).toHaveAttribute('data-macos-window-chrome')
      expect(appShell).not.toHaveAttribute('data-macos-fullscreen')
      expect(titlebar).toHaveAttribute('data-macos-titlebar')
      expect(titlebar).toHaveAttribute('data-tauri-drag-region')
      expect(sidebarHeader).toHaveAttribute('data-macos-window-chrome')
      expect(shellHeader).toHaveAttribute('data-tauri-drag-region')

      // Collapsing keeps the dedicated macOS titlebar chrome intact
      await user.keyboard('{Meta>}b{/Meta}')
      await waitFor(() => {
        expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
          'data-state',
          'collapsed',
        )
      })
      expect(titlebar).toHaveAttribute('data-macos-titlebar')
      expect(sidebarHeader).toHaveAttribute('data-macos-window-chrome')

      // Entering fullscreen marks the shell fullscreen and clears mobile header safe-area chrome
      fullscreenControl.emit?.(true)
      await waitFor(() => {
        expect(appShell).toHaveAttribute('data-macos-fullscreen')
        expect(sidebarHeader).not.toHaveAttribute('data-macos-window-chrome')
      })

      view.unmount()
    }
  })

  test('omits sidebar rail, borders inset content frame, and styles active submenu items bold', async () => {
    const user = userEvent.setup()
    const { view } = renderShellWithRouter('/design-system/components')
    await screen.findByRole('heading', { name: 'Components View' })

    // No sidebar rail is rendered anywhere in the shell
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toBeNull()
    expect(document.querySelector('[data-sidebar="rail"]')).toBeNull()

    // SidebarInset carries the semantic border classes for the inset variant
    const sidebarInset = document.querySelector('[data-slot="sidebar-inset"]')
    expect(sidebarInset).not.toBeNull()
    expect(sidebarInset).toHaveClass(
      'md:peer-data-[variant=inset]:border',
      'md:peer-data-[variant=inset]:border-border',
    )

    // Active submenu item has data-active and medium font weight while sibling submenu item is inactive
    const activeSubLink = screen.getByRole('link', { name: 'Components' })
    const inactiveSubLink = screen.getByRole('link', { name: 'Foundations' })
    expect(activeSubLink).toHaveAttribute('data-active')
    expect(activeSubLink).toHaveClass('data-active:font-medium')
    expect(inactiveSubLink).not.toHaveAttribute('data-active')

    // SidebarTrigger still toggles the sidebar without a rail
    const toggleButton = screen.getByRole('button', { name: 'Toggle Sidebar' })
    await user.click(toggleButton)
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toBeNull()

    // Collapsed flyout active submenu item also applies medium font weight
    await user.click(
      screen.getByTestId('sidebar-group-flyout-trigger-design-system'),
    )
    const flyout = await screen.findByTestId(
      'sidebar-group-flyout-design-system',
    )
    const activeFlyoutItem = within(flyout).getByRole('menuitem', {
      name: 'Components',
    })
    expect(activeFlyoutItem).toHaveClass('font-medium')

    view.unmount()
  })

  test('supports opt-in header switcher and footer slot configuration without placeholder data by default', async () => {
    const user = userEvent.setup()

    // Default config has no opt-in switcher or extra footer actions
    const { view } = renderShellWithRouter('/')
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.queryByTestId('sidebar-header-switcher-trigger'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('sidebar-footer-actions'),
    ).not.toBeInTheDocument()
    view.unmount()

    // Custom opt-in switcher + footer actions + hidden user menu
    const onSelectSpy = vi.fn()
    const customServices = createTestServices()
    const customConfig: AppConfig = {
      ...appConfig,
      sidebar: {
        variant: 'sidebar',
        collapsible: 'icon',
        headerSwitcher: {
          label: 'Workspaces',
          defaultActiveId: 'personal',
          onSelect: onSelectSpy,
          items: [
            {
              id: 'personal',
              name: 'Personal',
              subtitle: 'Local',
              icon: 'layers',
              path: '/',
            },
            {
              id: 'studio',
              name: 'Studio Team',
              subtitle: 'Shared',
              icon: 'sparkles',
              path: '/settings',
            },
            {
              id: 'shortcuts-ws',
              name: 'Command Workspace',
              subtitle: 'Quick actions',
              icon: 'command',
              commandId: 'shell.show-shortcuts',
            },
          ],
        },
        footer: {
          showUser: false,
          actions: [
            {
              id: 'shortcuts',
              label: 'Shortcuts',
              icon: 'command',
              commandId: 'shell.show-shortcuts',
            },
            {
              id: 'quick-settings',
              label: 'Quick Settings',
              icon: 'settings',
              path: '/settings',
            },
          ],
        },
      },
    }

    const onNavigateSpy = vi.fn()
    const { view: customView } = renderShellWithRouter(
      '/',
      customServices,
      onNavigateSpy,
      customConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const switcherTrigger = screen.getByTestId(
      'sidebar-header-switcher-trigger',
    )
    expect(switcherTrigger).toHaveTextContent('Personal')
    await user.click(switcherTrigger)
    expect(
      await screen.findByTestId('sidebar-header-switcher-menu'),
    ).toBeVisible()
    await user.click(screen.getByRole('menuitem', { name: /Studio Team/i }))
    await waitFor(() => {
      expect(switcherTrigger).toHaveTextContent('Studio Team')
    })
    expect(onNavigateSpy).toHaveBeenCalledWith('/settings')
    expect(onSelectSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'studio', name: 'Studio Team' }),
      expect.objectContaining({ navigate: expect.any(Function) }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Settings' }),
    ).toBeVisible()

    // Selecting an item with commandId executes the command
    await user.click(switcherTrigger)
    await user.click(
      await screen.findByRole('menuitem', { name: /Command Workspace/i }),
    )
    expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
    await user.keyboard('{Escape}')

    // Remounting with the same PreferencesService persists the active workspace
    customView.unmount()
    const { view: remountedView } = renderShellWithRouter(
      '/',
      customServices,
      vi.fn(),
      customConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.getByTestId('sidebar-header-switcher-trigger'),
    ).toHaveTextContent('Command Workspace')

    expect(screen.queryByTestId('nav-user-trigger')).not.toBeInTheDocument()
    expect(screen.getByTestId('sidebar-footer-actions')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Shortcuts' }))
    expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('link', { name: 'Quick Settings' }))
    expect(
      await screen.findByRole('heading', { name: 'Settings' }),
    ).toBeVisible()

    remountedView.unmount()

    // When showUser is false alone, footer stays visible with right-aligned Settings and sidebar toggle
    const { view: noUserView } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      {
        ...appConfig,
        sidebar: {
          footer: { showUser: false },
        },
      },
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const noUserFooter = screen.getByTestId('app-sidebar-footer')
    expect(noUserFooter).toBeVisible()
    expect(screen.queryByTestId('nav-user-trigger')).not.toBeInTheDocument()
    expect(
      within(noUserFooter).getByTestId('sidebar-footer-settings'),
    ).toBeVisible()
    expect(
      within(noUserFooter).getByTestId('sidebar-footer-toggle'),
    ).toBeVisible()
    expect(screen.getByTestId('sidebar-footer-controls')).toHaveClass(
      'flex-row',
      'justify-end',
    )
    noUserView.unmount()

    // Footer completely omitted when user, settings, sidebar toggle, and actions are all disabled
    renderShellWithRouter('/', createTestServices(), vi.fn(), {
      ...appConfig,
      sidebar: {
        footer: {
          showUser: false,
          showSettings: false,
          showSidebarToggle: false,
        },
      },
    })
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.queryByTestId('app-sidebar-footer')).not.toBeInTheDocument()
    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    expect(screen.getByTestId('floating-sidebar-trigger')).toBeVisible()
    expect(
      screen.getByRole('button', {
        name: 'Toggle Sidebar',
      }),
    ).toBeVisible()
    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(
      within(sidebarContent as HTMLElement).getByRole('link', {
        name: 'Settings',
      }),
    ).toBeVisible()
  })

  test('renders lucide, custom SVG, and built-in icons in every configurable slot, expanded and icon-collapsed', async () => {
    const user = userEvent.setup()
    const lucide = '.lucide-rocket'
    const custom = '[data-testid="custom-icon"]'
    const builtIn = '.lucide-users'

    const expectIcon = (
      slot: HTMLElement,
      selector: string,
      className?: string,
    ) => {
      const icon = slot.querySelector(selector)
      expect(icon).toBeInTheDocument()
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      if (className) expect(icon).toHaveClass(className)
    }

    renderShellWithRouter('/', createTestServices(), vi.fn(), {
      ...appConfig,
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'users',
          navGroup: 'primary',
        },
        {
          id: 'flat-lucide',
          label: 'Flat Lucide',
          path: '/countries/ua',
          icon: RocketIcon,
          navGroup: 'primary',
        },
        {
          id: 'flat-custom',
          label: 'Flat Custom',
          path: '/countries/de',
          icon: CustomIcon,
          navGroup: 'primary',
        },
        {
          id: 'link-group',
          label: 'Link Group',
          path: '/reports',
          icon: RocketIcon,
          navGroup: 'primary',
          children: [{ id: 'daily', label: 'Daily', path: '/reports/daily' }],
        },
        {
          id: 'toggle-group',
          label: 'Toggle Group',
          path: '/design-system',
          icon: CustomIcon,
          navGroup: 'primary',
          submenuBehavior: 'toggle',
          children: [
            {
              id: 'components',
              label: 'Components',
              path: '/design-system/components',
            },
          ],
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: RocketIcon,
          navGroup: 'secondary',
        },
      ],
      sidebar: {
        variant: 'sidebar',
        collapsible: 'icon',
        headerSwitcher: {
          items: [
            { id: 'lucide-ws', name: 'Lucide Workspace', icon: RocketIcon },
            { id: 'custom-ws', name: 'Custom Workspace', icon: CustomIcon },
          ],
        },
        footer: {
          actions: [
            {
              id: 'link-action',
              label: 'Link Action',
              icon: RocketIcon,
              path: '/reports',
            },
            {
              id: 'command-action',
              label: 'Command Action',
              icon: CustomIcon,
              commandId: 'shell.show-shortcuts',
            },
          ],
        },
      },
      user: {
        name: 'Jane Doe',
        email: 'jane@example.com',
        menuItems: [
          {
            id: 'lucide-item',
            label: 'Lucide Item',
            icon: RocketIcon,
            onSelect: () => {},
          },
          {
            id: 'custom-item',
            label: 'Custom Item',
            icon: CustomIcon,
            onSelect: () => {},
          },
        ],
      },
    })
    await screen.findByRole('heading', { name: 'Home View' })

    const expectSharedSlots = () => {
      const sidebar = document.querySelector('[data-slot="sidebar"]')
      const link = (name: string) =>
        within(sidebar as HTMLElement).getByRole('link', { name })
      expectIcon(link('Home'), builtIn)
      expectIcon(link('Flat Lucide'), lucide)
      expectIcon(link('Flat Custom'), custom)
      expectIcon(link('Link Action'), lucide)
      expectIcon(screen.getByRole('button', { name: 'Command Action' }), custom)
      expectIcon(screen.getByTestId('sidebar-footer-settings'), lucide)
      expectIcon(
        screen.getByTestId('sidebar-header-switcher-trigger'),
        lucide,
        'size-4',
      )
    }

    // Expanded sidebar
    expectSharedSlots()
    expectIcon(screen.getByRole('link', { name: 'Link Group' }), lucide)
    expectIcon(screen.getByTestId('sidebar-group-toggle-toggle-group'), custom)

    // Header switcher menu
    await user.click(screen.getByTestId('sidebar-header-switcher-trigger'))
    expectIcon(
      await screen.findByRole('menuitem', { name: 'Lucide Workspace' }),
      lucide,
      'size-3.5',
    )
    expectIcon(
      screen.getByRole('menuitem', { name: 'Custom Workspace' }),
      custom,
      'size-3.5',
    )
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(
        screen.queryByTestId('sidebar-header-switcher-menu'),
      ).not.toBeInTheDocument()
    })

    // User menu
    await user.click(screen.getByTestId('nav-user-trigger'))
    expectIcon(
      await screen.findByRole('menuitem', { name: 'Lucide Item' }),
      lucide,
    )
    expectIcon(screen.getByRole('menuitem', { name: 'Custom Item' }), custom)
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
    })

    // Icon-collapsed sidebar: groups render through a separate flyout trigger
    await user.keyboard('{Meta>}b{/Meta}')
    expectIcon(
      await screen.findByTestId('sidebar-group-flyout-trigger-link-group'),
      lucide,
    )
    expectIcon(
      screen.getByTestId('sidebar-group-flyout-trigger-toggle-group'),
      custom,
    )
    expectSharedSlots()
  })

  test('keeps distinct parent module paths reachable in both expanded and icon-collapsed modes', async () => {
    const user = userEvent.setup()
    const reportsConfig: AppConfig = {
      ...appConfig,
      modules: [
        ...appConfig.modules,
        {
          id: 'reports',
          label: 'Reports',
          path: '/reports',
          icon: 'file-text',
          navGroup: 'primary',
          children: [
            {
              id: 'reports-daily',
              label: 'Daily',
              path: '/reports/daily',
            },
          ],
        },
      ],
    }

    renderShellWithRouter('/', createTestServices(), vi.fn(), reportsConfig)
    await screen.findByRole('heading', { name: 'Home View' })

    // Expanded mode: parent link navigates to /reports while toggle button controls submenu
    const toggleButton = screen.getByTestId('sidebar-group-toggle-reports')
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true')
    expect(toggleButton).toHaveAttribute('aria-controls')

    await user.click(screen.getByRole('link', { name: 'Reports' }))
    expect(
      await screen.findByRole('heading', { name: 'Reports Overview' }),
    ).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'Daily' }))
    expect(
      await screen.findByRole('heading', { name: 'Daily Reports' }),
    ).toBeVisible()

    // Icon-collapsed mode: flyout includes parent Reports item above Daily
    await user.keyboard('{Meta>}b{/Meta}')
    const flyoutTrigger = await screen.findByTestId(
      'sidebar-group-flyout-trigger-reports',
    )
    await user.click(flyoutTrigger)
    const flyout = await screen.findByTestId('sidebar-group-flyout-reports')
    expect(flyout).toBeVisible()

    await user.click(screen.getByRole('menuitem', { name: 'Reports' }))
    expect(
      await screen.findByRole('heading', { name: 'Reports Overview' }),
    ).toBeVisible()
  })

  test('lets users change and reset sidebar style and collapse mode in Settings -> UI and honors new app.config.ts defaults', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    const { view } = renderShellWithRouter('/settings', services)

    await screen.findByRole('heading', { name: 'Settings' })
    expect(screen.getByRole('heading', { name: 'UI' })).toBeVisible()
    expect(
      screen.queryByTestId('settings-reset-sidebar-style'),
    ).not.toBeInTheDocument()

    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-variant', 'inset')

    // Change Sidebar style to Floating
    await user.click(screen.getByRole('combobox', { name: 'Sidebar style' }))
    await user.click(await screen.findByRole('option', { name: 'Floating' }))
    expect(sidebar).toHaveAttribute('data-variant', 'floating')

    // Change Sidebar collapse to Offcanvas
    await user.click(screen.getByRole('combobox', { name: 'Sidebar collapse' }))
    await user.click(await screen.findByRole('option', { name: 'Offcanvas' }))
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(sidebar).toHaveAttribute('data-state', 'collapsed')
      expect(sidebar).toHaveAttribute('data-collapsible', 'offcanvas')
    })

    // Persists across remount when appConfig defaults are unchanged
    view.unmount()
    const { view: remounted } = renderShellWithRouter('/settings', services)
    await screen.findByRole('heading', { name: 'Settings' })
    const remountedSidebar = document.querySelector('[data-slot="sidebar"]')
    expect(remountedSidebar).toHaveAttribute('data-variant', 'floating')
    expect(remountedSidebar).toHaveAttribute('data-collapsible', 'offcanvas')

    // If a downstream app later changes app.config.ts defaults, stale overrides are invalidated
    remounted.unmount()
    const updatedDefaultsConfig: AppConfig = {
      ...appConfig,
      sidebar: {
        variant: 'sidebar',
        collapsible: 'offcanvas',
      },
    }
    const { view: updatedDefaultsView } = renderShellWithRouter(
      '/settings',
      services,
      vi.fn(),
      updatedDefaultsConfig,
    )
    await screen.findByRole('heading', { name: 'Settings' })
    expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
      'data-variant',
      'sidebar',
    )
    updatedDefaultsView.unmount()

    // Reset to default restores appConfig defaults and hides the reset button
    renderShellWithRouter('/settings', services)
    await screen.findByRole('heading', { name: 'Settings' })
    const resetButton = screen.getByTestId('settings-reset-sidebar-style')
    expect(resetButton).toBeVisible()
    await user.click(resetButton)

    await waitFor(() => {
      const resetSidebar = document.querySelector('[data-slot="sidebar"]')
      expect(resetSidebar).toHaveAttribute('data-variant', 'inset')
      expect(resetSidebar).toHaveAttribute('data-collapsible', 'icon')
    })
    expect(
      screen.queryByTestId('settings-reset-sidebar-style'),
    ).not.toBeInTheDocument()
  })

  test('returns unmatched navigation state for top-level and nested unknown routes and highlights no sidebar item', async () => {
    for (const unknownPath of ['/does-not-exist', '/settings/does-not-exist']) {
      const navigation = getShellNavigation(unknownPath, appConfig)
      expect(navigation).toEqual({
        activeModuleId: null,
        activePath: unknownPath,
        activeModule: null,
        breadcrumb: [appConfig.name, 'Not Found'],
      })
    }

    renderShellWithRouter(
      '/settings/does-not-exist',
      createTestServices(),
      vi.fn(),
      {
        ...appConfig,
        header: {
          showBreadcrumbs: true,
        },
      },
    )
    expect(await screen.findByTestId('not-found-page')).toBeVisible()
    expect(screen.getByText('Page not found')).toBeVisible()

    const header = screen.getByTestId('app-shell-header')
    const breadcrumbPage = header.querySelector('[data-slot="breadcrumb-page"]')
    expect(breadcrumbPage).toHaveTextContent('Not Found')

    const activeSidebarItems = document.querySelectorAll(
      '[data-sidebar="menu-button"][data-active], [data-sidebar="menu-sub-button"][data-active]',
    )
    expect(activeSidebarItems).toHaveLength(0)
  })

  test('renders NavUser account dropdown in sidebar footer when configured', async () => {
    const user = userEvent.setup()
    const navUserLabels = resolveShellLabels(appConfig.labels).navUser
    renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    const userTrigger = screen.getByTestId('nav-user-trigger')
    expect(userTrigger).toBeVisible()
    expect(userTrigger).toHaveTextContent(appConfig.user?.name ?? '')
    expect(userTrigger).not.toHaveTextContent(appConfig.user?.email ?? '')
    expect(userTrigger.querySelector('svg')).toBeNull()

    await user.click(userTrigger)

    const userMenu = await screen.findByTestId('nav-user-menu')
    expect(userMenu).toBeVisible()
    expect(userMenu).toHaveAttribute('data-side', 'top')
    expect(userMenu).toHaveAttribute('data-align', 'start')
    expect(userMenu).toHaveClass('w-auto', 'min-w-(--anchor-width)')
    expect(userMenu).not.toHaveClass('w-(--anchor-width)')
    expect(within(userMenu).getByText(appConfig.user?.name ?? '')).toBeVisible()
    expect(
      within(userMenu).getByText(appConfig.user?.email ?? ''),
    ).toBeVisible()
    expect(screen.getByText(navUserLabels.upgradeToPro)).toBeVisible()
    expect(screen.getByText(navUserLabels.account)).toBeVisible()
    expect(screen.getByText(navUserLabels.billing)).toBeVisible()
    expect(screen.getByText(navUserLabels.notifications)).toBeVisible()
    expect(screen.getByText(navUserLabels.logOut)).toBeVisible()

    // Close menu and collapse sidebar into icon rail mode
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
    })
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    // Icon-collapsed NavUser menu opens to the right with a readable min-width
    await user.click(screen.getByTestId('nav-user-trigger'))
    const collapsedUserMenu = await screen.findByTestId('nav-user-menu')
    expect(collapsedUserMenu).toBeVisible()
    expect(collapsedUserMenu).toHaveAttribute('data-side', 'right')
    expect(collapsedUserMenu).toHaveAttribute('data-align', 'end')
    expect(collapsedUserMenu).toHaveClass('w-auto', 'min-w-56')
    expect(collapsedUserMenu).not.toHaveClass('w-(--anchor-width)')
  })

  test('derives punctuation-safe initials for NavUser avatars', async () => {
    const cases = [
      { name: 'Админ (dev)', expected: 'А' },
      { name: 'Иван Петров', expected: 'ИП' },
      { name: 'Jane (Admin) Doe', expected: 'JD' },
      { name: '(dev)', expected: 'D' },
    ] as const

    for (const { name, expected } of cases) {
      const { view } = renderShellWithRouter(
        '/',
        createTestServices(),
        vi.fn(),
        {
          ...appConfig,
          user: {
            name,
            email: 'user@example.com',
          },
        },
      )

      await screen.findByRole('heading', { name: 'Home View' })

      const userTrigger = screen.getByTestId('nav-user-trigger')
      const avatarFallback = userTrigger.querySelector(
        '[data-slot="avatar-fallback"]',
      )
      expect(avatarFallback).toHaveTextContent(expected)

      view.unmount()
    }
  })

  test('hides placeholder items without duplicate separators when NavUser menuItems is empty', async () => {
    const user = userEvent.setup()
    const navUserLabels = resolveShellLabels(appConfig.labels).navUser
    renderShellWithRouter('/', createTestServices(), vi.fn(), {
      ...appConfig,
      user: {
        name: 'Админ (dev)',
        email: 'admin@example.com',
        menuItems: [],
      },
    })

    await screen.findByRole('heading', { name: 'Home View' })

    await user.click(screen.getByTestId('nav-user-trigger'))
    const userMenu = await screen.findByTestId('nav-user-menu')

    expect(
      within(userMenu).queryByText(navUserLabels.upgradeToPro),
    ).not.toBeInTheDocument()
    expect(
      within(userMenu).queryByText(navUserLabels.account),
    ).not.toBeInTheDocument()
    expect(
      within(userMenu).queryByText(navUserLabels.billing),
    ).not.toBeInTheDocument()
    expect(
      within(userMenu).queryByText(navUserLabels.notifications),
    ).not.toBeInTheDocument()
    expect(within(userMenu).getByText(navUserLabels.logOut)).toBeVisible()
    expect(
      userMenu.querySelectorAll('[data-slot="dropdown-menu-separator"]'),
    ).toHaveLength(1)
  })

  test('renders custom NavUser menuItems and invokes onSelect and onLogout without placeholder toast', async () => {
    const user = userEvent.setup()
    const navUserLabels = resolveShellLabels(appConfig.labels).navUser
    const onSelectProfile = vi.fn()
    const onLogout = vi.fn()
    const toastInfoSpy = vi.spyOn(toast, 'info')

    try {
      renderShellWithRouter('/', createTestServices(), vi.fn(), {
        ...appConfig,
        user: {
          name: 'Jane (Admin) Doe',
          email: 'jane@example.com',
          menuItems: [
            {
              id: 'profile',
              label: 'Workspace Profile',
              icon: 'settings',
              onSelect: onSelectProfile,
            },
          ],
          onLogout,
        },
      })

      await screen.findByRole('heading', { name: 'Home View' })

      const trigger = screen.getByTestId('nav-user-trigger')
      await user.click(trigger)
      const userMenu = await screen.findByTestId('nav-user-menu')

      expect(
        within(userMenu).queryByText(navUserLabels.upgradeToPro),
      ).not.toBeInTheDocument()
      expect(
        within(userMenu).queryByText(navUserLabels.account),
      ).not.toBeInTheDocument()
      expect(
        within(userMenu).queryByText(navUserLabels.billing),
      ).not.toBeInTheDocument()
      expect(
        within(userMenu).queryByText(navUserLabels.notifications),
      ).not.toBeInTheDocument()
      expect(
        userMenu.querySelectorAll('[data-slot="dropdown-menu-separator"]'),
      ).toHaveLength(2)

      const customAction = within(userMenu).getByRole('menuitem', {
        name: 'Workspace Profile',
      })
      expect(customAction).toBeVisible()
      await user.click(customAction)

      expect(onSelectProfile).toHaveBeenCalledTimes(1)
      await waitFor(() => {
        expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
      })

      await user.click(trigger)
      const reopenedMenu = await screen.findByTestId('nav-user-menu')
      await user.click(
        within(reopenedMenu).getByRole('menuitem', {
          name: navUserLabels.logOut,
        }),
      )

      expect(onLogout).toHaveBeenCalledTimes(1)
      expect(toastInfoSpy).not.toHaveBeenCalled()
      await waitFor(() => {
        expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
      })
    } finally {
      toastInfoSpy.mockRestore()
    }
  })

  test('catches rejected custom NavUser onSelect and onLogout callbacks without unhandled rejections', async () => {
    const user = userEvent.setup()
    const navUserLabels = resolveShellLabels(appConfig.labels).navUser
    const { log, entries } = createRecordingLogService()
    const services = createTestServices({}, createNoopUpdateService(), log)
    const onSelectProfile = vi.fn(() =>
      Promise.reject(new Error('profile failed')),
    )
    const onLogout = vi.fn(() => Promise.reject(new Error('logout failed')))
    const unhandledRejectionSpy = vi.fn()
    process.on('unhandledRejection', unhandledRejectionSpy)

    try {
      renderShellWithRouter('/', services, vi.fn(), {
        ...appConfig,
        user: {
          name: 'Jane Doe',
          email: 'jane@example.com',
          menuItems: [
            {
              id: 'profile',
              label: 'Workspace Profile',
              icon: 'settings',
              onSelect: onSelectProfile,
            },
          ],
          onLogout,
        },
      })

      await screen.findByRole('heading', { name: 'Home View' })

      const trigger = screen.getByTestId('nav-user-trigger')
      await user.click(trigger)
      const userMenu = await screen.findByTestId('nav-user-menu')
      await user.click(
        within(userMenu).getByRole('menuitem', { name: 'Workspace Profile' }),
      )

      expect(onSelectProfile).toHaveBeenCalledTimes(1)
      await waitFor(() => {
        expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
      })

      await user.click(trigger)
      const reopenedMenu = await screen.findByTestId('nav-user-menu')
      await user.click(
        within(reopenedMenu).getByRole('menuitem', {
          name: navUserLabels.logOut,
        }),
      )

      expect(onLogout).toHaveBeenCalledTimes(1)
      await waitFor(() => {
        expect(screen.queryByTestId('nav-user-menu')).not.toBeInTheDocument()
      })

      // Flush a macrotask turn so any unhandled rejection would have surfaced
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(unhandledRejectionSpy).not.toHaveBeenCalled()
      expect(entries).toHaveLength(2)
      expect(entries[0]).toMatchObject({
        level: 'error',
        message: 'profile failed',
        context: { source: 'nav-user', action: 'profile' },
      })
      expect(entries[1]).toMatchObject({
        level: 'error',
        message: 'logout failed',
        context: { source: 'nav-user', action: 'logout' },
      })
    } finally {
      process.off('unhandledRejection', unhandledRejectionSpy)
    }
  })

  test('locks the outer shell to viewport height with a single scrolling main landmark and resets scroll on route change', async () => {
    const { router } = renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    const shell = screen.getByTestId('app-shell')
    expect(shell).toHaveClass('h-svh', 'overflow-hidden')

    const inset = document.querySelector('[data-slot="sidebar-inset"]')
    expect(inset).not.toBeNull()
    expect(inset?.tagName).toBe('DIV')
    expect(inset).toHaveClass('min-h-0', 'min-w-0', 'overflow-hidden')

    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()

    const mains = screen.getAllByRole('main')
    expect(mains).toHaveLength(1)
    const main = screen.getByTestId('app-shell-main')
    expect(mains[0]).toBe(main)
    expect(main).toHaveClass(
      'page-content',
      'flex-1',
      'min-h-0',
      'overflow-y-auto',
      'overscroll-none',
    )

    main.scrollTop = 240
    expect(main.scrollTop).toBe(240)

    await router.navigate({ to: '/settings' })
    await screen.findByRole('heading', { name: 'Settings' })
    await waitFor(() => {
      expect(main.scrollTop).toBe(0)
    })
  })

  test('SidebarInset defaults to a main element when used standalone', () => {
    render(<SidebarInset>Standalone content</SidebarInset>)

    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('data-slot', 'sidebar-inset')
    expect(main).toHaveClass('min-h-0', 'min-w-0')
  })

  test('renders ErrorBoundary fallback when a child throws', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(
        <ErrorBoundary>
          <ExplodingComponent />
        </ErrorBoundary>,
      )

      expect(screen.getByTestId('error-boundary')).toBeVisible()
      expect(screen.getByText('Something went wrong')).toBeVisible()
      expect(screen.getByText('boom')).toBeVisible()
    } finally {
      consoleError.mockRestore()
    }
  })

  test('ErrorBoundary reports the caught error and component stack to the log service once', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { log, entries } = createRecordingLogService()

      render(
        <AppProviders services={createTestServices({}, undefined, log)}>
          <ErrorBoundary>
            <ExplodingComponent message="render crashed" />
          </ErrorBoundary>
        </AppProviders>,
      )

      expect(screen.getByTestId('error-boundary')).toBeVisible()
      expect(screen.getByText('render crashed')).toBeVisible()
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({
        level: 'error',
        message: 'render crashed',
        context: { source: 'error-boundary' },
        error: { name: 'Error', message: 'render crashed' },
      })
      expect(entries[0].error?.stack).toContain('render crashed')
      expect(entries[0].context?.componentStack).toEqual(
        expect.stringContaining('ExplodingComponent'),
      )
    } finally {
      consoleError.mockRestore()
    }
  })

  test('logs a route render error once, from ErrorBoundary or from the route errorComponent boundary', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const { log, entries } = createRecordingLogService()
      const rootRoute = createRootRoute({
        component: () => (
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        ),
      })
      const plainRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/plain',
        component: () => <ExplodingComponent message="plain route crashed" />,
      })
      const guardedRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/guarded',
        component: () => <ExplodingComponent message="guarded route crashed" />,
        errorComponent: () => <p>Route fallback</p>,
      })
      const renderAt = (path: string) => {
        const router = createRouter({
          routeTree: rootRoute.addChildren([plainRoute, guardedRoute]),
          history: createMemoryHistory({ initialEntries: [path] }),
        })

        return render(
          <AppProviders services={createTestServices({}, undefined, log)}>
            <RouterProvider
              router={router}
              defaultOnCatch={createBoundaryErrorReporter(
                log,
                'route-error-boundary',
              )}
            />
          </AppProviders>,
        )
      }

      const plain = renderAt('/plain')
      expect(await screen.findByTestId('error-boundary')).toBeVisible()
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({
        level: 'error',
        message: 'plain route crashed',
        context: { source: 'error-boundary' },
      })
      plain.unmount()

      renderAt('/guarded')
      expect(await screen.findByText('Route fallback')).toBeVisible()
      expect(screen.queryByTestId('error-boundary')).not.toBeInTheDocument()
      expect(entries).toHaveLength(2)
      expect(entries[1]).toMatchObject({
        level: 'error',
        message: 'guarded route crashed',
        context: { source: 'route-error-boundary' },
        error: { name: 'Error', message: 'guarded route crashed' },
      })
    } finally {
      consoleError.mockRestore()
      consoleWarn.mockRestore()
    }
  })

  test('renders localized Russian shell labels across shell components while preserving English defaults for omitted keys', async () => {
    const user = userEvent.setup()
    const localizedConfig = defineAppConfig({
      name: 'Рабочий стол',
      tagline: 'Разделы',
      storagePrefix: 'ru-shell-test',
      header: {
        showBreadcrumbs: true,
      },
      sidebar: {
        headerSwitcher: {
          // Omit explicit switcher.label so sidebarHeaderSwitcher.menuLabel is used
          items: [
            { id: 'main', name: 'Основное', path: '/' },
            { id: 'extra', name: 'Архив', path: '/settings' },
          ],
        },
      },
      labels: {
        appShell: {
          breadcrumbAriaLabel: 'навигационная цепочка',
          notFoundBreadcrumb: 'Не найдено',
          toggleSidebarAriaLabel: 'Переключить боковую панель',
          commandsButton: 'Команды',
          openCommandPaletteAriaLabel: 'Открыть палитру команд',
        },
        sidebar: {
          toggleSubmenuAriaLabel: 'Переключить подменю «{label}»',
        },
        commandPalette: {
          title: 'Палитра команд',
          description: 'Поиск и запуск доступных команд приложения.',
          searchPlaceholder: 'Введите команду или поиск...',
          searchAriaLabel: 'Поиск команд',
          closeAriaLabel: 'Закрыть палитру команд',
          closeKeyHint: 'ESC',
          listAriaLabel: 'Доступные команды',
          empty: 'Подходящих команд нет.',
          groups: {
            shell: 'Оболочка',
            appearance: 'Оформление',
          },
          commands: {
            toggleSidebar: 'Переключить панель',
            themePalette: 'Палитра: {label}',
          },
        },
        shortcutSheet: {
          title: 'Горячие клавиши',
          description: 'Справочник горячих клавиш приложения.',
          closeAriaLabel: 'Закрыть горячие клавиши',
          defaultGroup: 'Общие',
          groups: {
            shell: 'Оболочка',
          },
          shortcuts: {
            commandPalette: 'Открыть палитру команд',
          },
        },
        notFound: {
          title: 'Страница не найдена',
          description: 'Запрошенная страница не существует.',
          backHome: 'На главную',
        },
        navUser: {
          account: 'Профиль',
          logOut: 'Выйти',
          // Omit upgradeToPro, billing, notifications to verify English fallback
        },
        sidebarHeaderSwitcher: {
          menuLabel: 'Выбор пространства',
        },
      },
      modules: [
        ...appConfig.modules,
        {
          id: 'reports',
          label: 'Отчёты',
          path: '/reports',
          icon: 'file-text',
          navGroup: 'primary',
          shortcuts: [
            {
              id: 'shortcut.ungrouped',
              label: 'Быстрый отчёт',
              hotkey: { key: 'r', modifiers: ['primary'] },
            },
          ],
        },
      ],
      user: appConfig.user,
    })

    const { view } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      localizedConfig,
    )

    await screen.findByRole('heading', { name: 'Home View' })

    // Header: SidebarTrigger, Breadcrumb, and Commands button
    expect(
      screen.getByRole('button', { name: 'Переключить боковую панель' }),
    ).toBeVisible()
    expect(
      screen.getByRole('navigation', { name: 'навигационная цепочка' }),
    ).toBeVisible()
    const commandButton = screen.getByRole('button', {
      name: 'Открыть палитру команд',
    })
    expect(commandButton).toHaveTextContent('Команды')

    // Sidebar: formatted submenu aria-label and no sidebar rail
    const submenuToggle = screen.getByTestId(
      'sidebar-group-toggle-design-system',
    )
    expect(submenuToggle).toHaveAttribute(
      'aria-label',
      'Переключить подменю «Design System»',
    )
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toBeNull()

    // SidebarHeaderSwitcher default menuLabel
    await user.click(screen.getByTestId('sidebar-header-switcher-trigger'))
    expect(await screen.findByText('Выбор пространства')).toBeVisible()
    await user.keyboard('{Escape}')

    // NavUser: Russian overrides + English fallback for omitted keys
    await user.click(screen.getByTestId('nav-user-trigger'))
    expect(await screen.findByText('Профиль')).toBeVisible()
    expect(screen.getByText('Выйти')).toBeVisible()
    expect(screen.getByText(defaultShellLabels.navUser.billing)).toBeVisible()
    await user.keyboard('{Escape}')

    // CommandPalette: dialog copy, formatted palette command, fallback command, and empty state
    await user.click(commandButton)
    expect(await screen.findByTestId('command-palette')).toBeVisible()
    const searchInput = screen.getByRole('combobox', { name: 'Поиск команд' })
    expect(searchInput).toHaveAttribute(
      'placeholder',
      'Введите команду или поиск...',
    )
    expect(
      screen.getByRole('listbox', { name: 'Доступные команды' }),
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Закрыть палитру команд' }),
    ).toBeVisible()
    expect(screen.getByText('Оболочка')).toBeVisible()
    expect(screen.getByText('Оформление')).toBeVisible()
    expect(screen.getByText('Переключить панель')).toBeVisible()
    expect(screen.getByText('Палитра: Forest')).toBeVisible()
    // Omitted command label falls back to English
    expect(
      screen.getByText(
        defaultShellLabels.commandPalette.commands.openCommandPalette,
      ),
    ).toBeVisible()

    await user.type(searchInput, 'нет-такой-команды')
    expect(screen.getByText('Подходящих команд нет.')).toBeVisible()
    await user.keyboard('{Escape}')

    // ShortcutSheet: Russian title/close/defaultGroup + English fallback for omitted shortcut
    await user.keyboard('{Meta>}/{/Meta}')
    expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
    expect(screen.getByText('Горячие клавиши')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Закрыть горячие клавиши' }),
    ).toBeVisible()
    expect(screen.getByText('Открыть палитру команд')).toBeVisible()
    expect(screen.getByText('Общие')).toBeVisible()
    expect(
      screen.getByText(
        defaultShellLabels.shortcutSheet.shortcuts.toggleSidebar,
      ),
    ).toBeVisible()
    await user.keyboard('{Escape}')

    // NotFoundPage + unmatched breadcrumb
    view.unmount()
    renderShellWithRouter(
      '/unknown-localized-route',
      createTestServices(),
      vi.fn(),
      localizedConfig,
    )
    expect(await screen.findByTestId('not-found-page')).toBeVisible()
    expect(screen.getByText('Страница не найдена')).toBeVisible()
    expect(
      screen.getByText('Запрошенная страница не существует.'),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'На главную' })).toBeVisible()
    expect(
      screen
        .getByTestId('app-shell-header')
        .querySelector('[data-slot="breadcrumb-page"]'),
    ).toHaveTextContent('Не найдено')
  })

  test('renders localized ErrorBoundary labels from ShellLabelsProvider and prop overrides', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { unmount } = render(
        <ShellLabelsProvider
          labels={{
            errorBoundary: {
              title: 'Произошла ошибка',
              unknownError: 'Неизвестная ошибка',
              retry: 'Попробовать снова',
            },
          }}
        >
          <ErrorBoundary>
            <ExplodingComponent message="" />
          </ErrorBoundary>
        </ShellLabelsProvider>,
      )

      expect(screen.getByText('Произошла ошибка')).toBeVisible()
      expect(
        screen.getByText(defaultShellLabels.errorBoundary.description),
      ).toBeVisible()
      expect(screen.getByText('Неизвестная ошибка')).toBeVisible()
      expect(
        screen.getByRole('button', { name: 'Попробовать снова' }),
      ).toBeVisible()
      unmount()

      // Direct prop override layers over defaults too
      render(
        <ErrorBoundary labels={{ title: 'Сбой интерфейса' }}>
          <ExplodingComponent message="fatal" />
        </ErrorBoundary>,
      )

      expect(screen.getByText('Сбой интерфейса')).toBeVisible()
      expect(screen.getByText('fatal')).toBeVisible()
      expect(
        screen.getByRole('button', {
          name: defaultShellLabels.errorBoundary.retry,
        }),
      ).toBeVisible()
    } finally {
      consoleError.mockRestore()
    }
  })

  test('never shows Settings Updates row or Command Palette Check for updates in browser mode', async () => {
    const user = userEvent.setup()
    renderShellWithRouter('/settings', createTestServices({ kind: 'browser' }))

    await screen.findByRole('heading', { name: 'Settings' })
    expect(screen.getByText('Runtime')).toBeVisible()
    expect(screen.queryByText('Updates')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('settings-updates-action'),
    ).not.toBeInTheDocument()

    await user.keyboard('{Meta>}k{/Meta}')
    expect(await screen.findByTestId('command-palette')).toBeVisible()
    await user.type(
      screen.getByLabelText('Search commands'),
      'Check for updates',
    )
    expect(screen.getByText('No matching commands.')).toBeVisible()
  })

  test('exposes desktop manual check triggers in Settings, Command Palette, and macOS menu event', async () => {
    const user = userEvent.setup()
    let currentState: UpdateState = {
      status: 'idle',
      currentVersion: '1.0.0',
    }
    const listeners = new Set<UpdateListener>()
    const checkForUpdatesSpy = vi.fn(async () => {})
    const applyUpdateSpy = vi.fn(async () => {})
    const setUpdateState = (next: UpdateState) => {
      currentState = next
      for (const listener of listeners) listener()
    }
    const desktopUpdates: UpdateService = {
      capabilities: { canCheckManually: true },
      getState: () => currentState,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      start: () => () => {},
      checkForUpdates: checkForUpdatesSpy,
      applyUpdate: applyUpdateSpy,
      dismiss: () => {},
    }

    const menuTrigger: { emit?: () => void } = {}
    const services = createTestServices(
      {
        kind: 'desktop',
        isMacOS: true,
        subscribeCheckForUpdates: (listener) => {
          menuTrigger.emit = listener
          return () => {}
        },
      },
      desktopUpdates,
    )

    renderShellWithRouter('/settings', services)
    await screen.findByRole('heading', { name: 'Settings' })

    // Settings -> Environment shows Updates row with Check for updates button
    expect(screen.getByText('Updates')).toBeVisible()
    expect(screen.getByText(/Version 1\.0\.0/)).toBeVisible()
    const checkButton = screen.getByTestId('settings-updates-action')
    expect(checkButton).toHaveTextContent('Check for updates')
    expect(checkButton).toBeEnabled()
    await user.click(checkButton)
    expect(checkForUpdatesSpy).toHaveBeenCalledWith({ manual: true })

    // macOS app menu event invokes manual check
    menuTrigger.emit?.()
    expect(checkForUpdatesSpy).toHaveBeenCalledTimes(2)
    expect(checkForUpdatesSpy).toHaveBeenLastCalledWith({ manual: true })

    // Command Palette registers Check for updates when configured
    await user.keyboard('{Meta>}k{/Meta}')
    expect(await screen.findByTestId('command-palette')).toBeVisible()
    await user.type(
      screen.getByLabelText('Search commands'),
      'Check for updates',
    )
    const updateCommand = screen.getByRole('option', {
      name: /Check for updates/i,
    })
    expect(updateCommand).toBeVisible()
    await user.click(updateCommand)
    expect(checkForUpdatesSpy).toHaveBeenCalledTimes(3)

    // Busy states disable the Settings button
    act(() => {
      setUpdateState({
        status: 'checking',
        manual: true,
        currentVersion: '1.0.0',
      })
    })
    expect(screen.getByTestId('settings-updates-action')).toBeDisabled()

    act(() => {
      setUpdateState({
        status: 'downloading',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
        progress: { downloadedBytes: 400, totalBytes: 1000 },
      })
    })
    expect(screen.getByTestId('settings-updates-action')).toBeDisabled()
    expect(screen.getByTestId('settings-updates-action')).toHaveTextContent(
      'Downloading update (40%)...',
    )

    act(() => {
      setUpdateState({
        status: 'installing',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
      })
    })
    expect(screen.getByTestId('settings-updates-action')).toBeDisabled()
    expect(screen.getByTestId('settings-updates-action')).toHaveTextContent(
      'Installing update...',
    )

    // Available state shows Update button and invokes applyUpdate()
    act(() => {
      setUpdateState({
        status: 'available',
        actionKind: 'install',
        currentVersion: '1.0.0',
        nextVersion: '2.0.0',
      })
    })
    const installButton = screen.getByTestId('settings-updates-action')
    expect(installButton).toBeEnabled()
    expect(installButton).toHaveTextContent('Update')
    await user.click(installButton)
    expect(applyUpdateSpy).toHaveBeenCalledTimes(1)

    // Unconfigured state shows muted badge in Settings and hides Command Palette command
    act(() => {
      setUpdateState({
        status: 'unconfigured',
        currentVersion: '1.0.0',
      })
    })
    expect(
      screen.getByTestId('settings-updates-unconfigured'),
    ).toHaveTextContent('Not configured')
    expect(
      screen.queryByTestId('settings-updates-action'),
    ).not.toBeInTheDocument()

    await user.keyboard('{Meta>}k{/Meta}')
    expect(await screen.findByTestId('command-palette')).toBeVisible()
    await user.type(
      screen.getByLabelText('Search commands'),
      'Check for updates',
    )
    expect(screen.getByText('No matching commands.')).toBeVisible()
  })

  test('exposes Catppuccin palettes in Command Palette and renders swatch dots in Settings Color theme Select', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    renderShellWithRouter('/settings', services)

    await screen.findByRole('heading', { name: 'Settings' })

    // Trigger swatch reflects active palette
    const triggerSwatch = screen.getByTestId(
      'settings-palette-trigger-swatch-default',
    )
    expect(triggerSwatch).toHaveAttribute('data-palette', 'default')
    expect(triggerSwatch.style.backgroundColor).toBe('var(--accent)')

    // Open Settings Color theme Select and verify option swatches
    const colorThemeTrigger = screen.getByRole('combobox', {
      name: 'Color theme',
    })
    await user.click(colorThemeTrigger)
    const frappeOption = await screen.findByRole('option', {
      name: 'Catppuccin Frappé',
    })
    for (const palette of appConfig.palettes) {
      const optionSwatch = screen.getByTestId(
        `settings-palette-swatch-${palette.id}`,
      )
      expect(optionSwatch).toHaveAttribute('data-palette', palette.id)
      expect(optionSwatch.style.backgroundColor).toBe('var(--accent)')
    }

    await user.click(frappeOption)
    expect(services.theme.getSnapshot().palette).toBe('catppuccin-frappe')
    expect(
      screen.getByTestId('settings-palette-trigger-swatch-catppuccin-frappe'),
    ).toHaveAttribute('data-palette', 'catppuccin-frappe')

    // Command Palette lists all Catppuccin palettes via config.palettes and switches palette on select
    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByTestId('command-palette')).toBeVisible()
    const searchInput = screen.getByLabelText('Search commands')
    await user.type(searchInput, 'Catppuccin')

    expect(
      screen.getByRole('option', { name: 'Palette: Catppuccin Mocha' }),
    ).toBeVisible()
    expect(
      screen.getByRole('option', { name: 'Palette: Catppuccin Macchiato' }),
    ).toBeVisible()
    expect(
      screen.getByRole('option', { name: 'Palette: Catppuccin Frappé' }),
    ).toBeVisible()

    await user.click(
      screen.getByRole('option', { name: 'Palette: Catppuccin Macchiato' }),
    )
    expect(services.theme.getSnapshot().palette).toBe('catppuccin-macchiato')
  })

  test('shows Ambient gradient picker in Settings when Glass palette is active and syncs data-glass-backdrop', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    const { view } = renderShellWithRouter('/settings', services)

    await screen.findByRole('heading', { name: 'Settings' })
    expect(
      screen.queryByTestId('settings-glass-backdrop-picker'),
    ).not.toBeInTheDocument()
    expect(document.documentElement.dataset.glassBackdrop).toBe('sand')

    await user.click(screen.getByRole('combobox', { name: 'Color theme' }))
    await user.click(await screen.findByRole('option', { name: 'Glass' }))

    expect(services.theme.getSnapshot().palette).toBe('glass')
    const picker = screen.getByTestId('settings-glass-backdrop-picker')
    expect(picker).toBeVisible()
    const ambientRow = picker.closest('[data-slot="item"]')
    expect(ambientRow).toHaveClass('flex-col', 'items-stretch', 'sm:gap-3')
    expect(ambientRow).not.toHaveClass('sm:flex-row', 'sm:items-center')
    expect(screen.getByTestId('settings-glass-backdrop-sand')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByTestId('settings-glass-backdrop-sea-glass'))
    expect(
      screen.getByTestId('settings-glass-backdrop-sea-glass'),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.dataset.glassBackdrop).toBe('sea-glass')

    await user.click(screen.getByRole('combobox', { name: 'Color theme' }))
    await user.click(await screen.findByRole('option', { name: 'Default' }))
    expect(
      screen.queryByTestId('settings-glass-backdrop-picker'),
    ).not.toBeInTheDocument()

    view.unmount()
    expect(document.documentElement.dataset.glassBackdrop).toBeUndefined()
  })
})

describe('ExternalLink', () => {
  function renderExternalLink(
    kind: 'browser' | 'desktop',
    link: (openExternal: ReturnType<typeof vi.fn>) => React.ReactNode,
  ) {
    const openExternal = vi.fn(async () => true)
    const defaultPrevented: boolean[] = []
    const services = createTestServices({ kind, openExternal })

    render(
      <AppProviders services={services}>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: records whether the click was cancelled */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: test-only listener */}
        <div
          onClick={(event) => {
            defaultPrevented.push(event.defaultPrevented)
            // jsdom does not implement navigation; keep it out of the test log.
            event.preventDefault()
          }}
        >
          {link(openExternal)}
        </div>
      </AppProviders>,
    )

    return { openExternal, defaultPrevented }
  }

  test('renders a real new-tab anchor and leaves the click to the browser on web', async () => {
    const user = userEvent.setup()
    const { openExternal, defaultPrevented } = renderExternalLink(
      'browser',
      () => (
        <ExternalLink href="HTTPS://Example.com/docs" className="underline">
          Docs
        </ExternalLink>
      ),
    )

    const link = screen.getByRole('link', { name: 'Docs' })
    expect(link).toHaveAttribute('href', 'https://example.com/docs')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveClass('underline')

    await user.click(link)

    expect(defaultPrevented).toEqual([false])
    expect(openExternal).not.toHaveBeenCalled()
  })

  test('renders the same anchor on desktop, cancels the navigation, and calls openExternal', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { openExternal, defaultPrevented } = renderExternalLink(
      'desktop',
      () => (
        <ExternalLink href="https://example.com/docs" onClick={onClick}>
          Docs
        </ExternalLink>
      ),
    )

    const link = screen.getByRole('link', { name: 'Docs' })
    expect(link).toHaveAttribute('href', 'https://example.com/docs')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    await user.click(link)

    expect(onClick).toHaveBeenCalledTimes(1)
    expect(defaultPrevented).toEqual([true])
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(
      'https://example.com/docs',
    )

    link.focus()
    await user.keyboard('{Enter}')
    expect(openExternal).toHaveBeenCalledTimes(2)
  })

  test('opens on a desktop middle click and keeps the caller auxclick handler', async () => {
    const user = userEvent.setup()
    const onAuxClick = vi.fn()
    const { openExternal } = renderExternalLink('desktop', () => (
      <ExternalLink href="https://example.com/docs" onAuxClick={onAuxClick}>
        Docs
      </ExternalLink>
    ))
    const link = screen.getByRole('link', { name: 'Docs' })
    const middleClick = new MouseEvent('auxclick', {
      bubbles: true,
      cancelable: true,
      button: 1,
    })

    await user.pointer({ keys: '[MouseMiddle]', target: link })

    expect(onAuxClick).toHaveBeenCalledTimes(1)
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(
      'https://example.com/docs',
    )

    // The webview must not also act on the event.
    act(() => {
      link.dispatchEvent(middleClick)
    })
    expect(middleClick.defaultPrevented).toBe(true)
    expect(openExternal).toHaveBeenCalledTimes(2)
  })

  test('does not open on a desktop right click, or on a middle click the caller cancels', async () => {
    const user = userEvent.setup()
    const { openExternal } = renderExternalLink('desktop', () => (
      <>
        <ExternalLink href="https://example.com/docs">Docs</ExternalLink>
        <ExternalLink
          href="https://example.com/cancelled"
          onAuxClick={(event) => event.preventDefault()}
        >
          Cancelled
        </ExternalLink>
      </>
    ))

    await user.pointer({
      keys: '[MouseRight]',
      target: screen.getByRole('link', { name: 'Docs' }),
    })
    await user.pointer({
      keys: '[MouseMiddle]',
      target: screen.getByRole('link', { name: 'Cancelled' }),
    })

    expect(openExternal).not.toHaveBeenCalled()
  })

  test('leaves a middle click to the browser on web', async () => {
    const user = userEvent.setup()
    const { openExternal } = renderExternalLink('browser', () => (
      <ExternalLink href="https://example.com/docs">Docs</ExternalLink>
    ))
    const link = screen.getByRole('link', { name: 'Docs' })
    const middleClick = new MouseEvent('auxclick', {
      bubbles: true,
      cancelable: true,
      button: 1,
    })

    await user.pointer({ keys: '[MouseMiddle]', target: link })
    act(() => {
      link.dispatchEvent(middleClick)
    })

    expect(middleClick.defaultPrevented).toBe(false)
    expect(openExternal).not.toHaveBeenCalled()
  })

  test('opens mailto links through openExternal on desktop', async () => {
    const user = userEvent.setup()
    const { openExternal } = renderExternalLink('desktop', () => (
      <ExternalLink href="mailto:hello@example.com">Email us</ExternalLink>
    ))

    await user.click(screen.getByRole('link', { name: 'Email us' }))

    expect(openExternal).toHaveBeenCalledExactlyOnceWith(
      'mailto:hello@example.com',
    )
  })

  test('does not open on desktop when the caller cancels the click', async () => {
    const user = userEvent.setup()
    const { openExternal } = renderExternalLink('desktop', () => (
      <ExternalLink
        href="https://example.com"
        onClick={(event) => event.preventDefault()}
      >
        Docs
      </ExternalLink>
    ))

    await user.click(screen.getByRole('link', { name: 'Docs' }))

    expect(openExternal).not.toHaveBeenCalled()
  })

  test.each([
    ['browser', 'http://example.com'],
    ['browser', 'javascript:alert(1)'],
    ['desktop', 'http://example.com'],
    ['desktop', 'file:///etc/passwd'],
    ['desktop', 'not a url'],
    ['desktop', `https://example.com/${'a'.repeat(2048)}`],
  ] as const)(
    'renders plain text on %s for the rejected URL %s',
    async (kind, href) => {
      const user = userEvent.setup()
      const { openExternal, defaultPrevented } = renderExternalLink(
        kind,
        () => (
          <ExternalLink href={href} data-testid="rejected">
            Docs
          </ExternalLink>
        ),
      )

      const anchor = screen.getByTestId('rejected')
      expect(anchor).toHaveTextContent('Docs')
      expect(anchor).not.toHaveAttribute('href')
      expect(anchor).not.toHaveAttribute('target')
      expect(screen.queryByRole('link')).toBeNull()

      await user.click(anchor)

      expect(defaultPrevented).toEqual([false])
      expect(openExternal).not.toHaveBeenCalled()
    },
  )
})

describe('AppShell offline indicator and revealWindow startup', () => {
  test('shows an accessible header offline badge when offline, clears it when online, and respects localized labels', async () => {
    let online = true
    const listeners = new Set<ConnectivityListener>()
    const connectivity = createConnectivityService({
      isOnline: () => online,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    })
    const setOnline = (next: boolean) => {
      act(() => {
        online = next
        for (const listener of listeners) listener(next)
      })
    }

    const localizedConfig = defineAppConfig({
      ...appConfig,
      labels: {
        appShell: {
          offlineBadge: 'Нет сети',
          offlineBadgeAriaLabel: 'Отсутствует подключение к сети',
        },
      },
    })

    const services = createTestServices({}, undefined, undefined, connectivity)
    renderShellWithRouter('/', services, vi.fn(), localizedConfig)
    await screen.findByRole('heading', { name: 'Home View' })

    expect(screen.queryByTestId('offline-indicator')).not.toBeInTheDocument()

    setOnline(false)
    const badge = await screen.findByTestId('offline-indicator')
    expect(badge).toBeVisible()
    expect(badge).toHaveAttribute('role', 'status')
    expect(badge).toHaveAttribute(
      'aria-label',
      'Отсутствует подключение к сети',
    )
    expect(badge).toHaveTextContent('Нет сети')

    setOnline(true)
    await waitFor(() => {
      expect(screen.queryByTestId('offline-indicator')).not.toBeInTheDocument()
    })
  })

  test('calls platform.revealWindow even when requestAnimationFrame never fires (hidden macOS WKWebView)', async () => {
    vi.useFakeTimers()
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42)
    const cancelRafSpy = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => {})
    const revealWindow = vi.fn(async () => {})

    try {
      const services = createTestServices({
        kind: 'desktop',
        isMacOS: true,
        revealWindow,
      })
      const { view, router } = renderShellWithRouter('/', services)
      await act(async () => {
        await router.load()
      })

      expect(rafSpy).toHaveBeenCalled()
      expect(revealWindow).not.toHaveBeenCalled()

      // Even though rAF never invokes its callback, the timer fallback reveals the window once.
      act(() => {
        vi.advanceTimersByTime(0)
      })
      expect(revealWindow).toHaveBeenCalledTimes(1)
      expect(cancelRafSpy).toHaveBeenCalledWith(42)

      view.unmount()
    } finally {
      rafSpy.mockRestore()
      cancelRafSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  test('calls platform.revealWindow only once when requestAnimationFrame fires first and cancels on early unmount', async () => {
    vi.useFakeTimers()
    const rafCallbacks: FrameRequestCallback[] = []
    let nextFrameId = 1
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb) => {
        rafCallbacks.push(cb)
        const id = nextFrameId
        nextFrameId += 1
        return id
      })
    const cancelRafSpy = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => {})
    const revealWindow = vi.fn(async () => {})

    try {
      const services = createTestServices({
        kind: 'desktop',
        isMacOS: true,
        revealWindow,
      })
      const { view, router } = renderShellWithRouter('/', services)
      await act(async () => {
        await router.load()
      })

      act(() => {
        while (rafCallbacks.length > 0) {
          rafCallbacks.shift()?.(16)
        }
      })
      expect(revealWindow).toHaveBeenCalledTimes(1)

      // Advancing timers after rAF already fired must not call revealWindow again.
      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(revealWindow).toHaveBeenCalledTimes(1)
      view.unmount()

      // Early unmount before rAF or timer fires cancels the frame and timer without revealing.
      revealWindow.mockClear()
      cancelRafSpy.mockClear()
      const early = renderShellWithRouter('/', services)
      await act(async () => {
        await early.router.load()
      })
      early.view.unmount()
      expect(cancelRafSpy).toHaveBeenCalled()

      act(() => {
        vi.advanceTimersByTime(100)
      })
      expect(revealWindow).not.toHaveBeenCalled()
    } finally {
      rafSpy.mockRestore()
      cancelRafSpy.mockRestore()
      vi.useRealTimers()
    }
  })
})

describe('AppSidebar navigation groups and AppShell header chrome', () => {
  test('renders multiple declared sidebar groups, omits empty groups and blank labels, falls back ungrouped modules, and keeps secondary at bottom', async () => {
    const groupedConfig = defineAppConfig({
      name: 'Grouped App',
      tagline: 'Fallback Tagline',
      storagePrefix: 'grouped-app',
      sidebar: {
        groups: [
          { id: 'main' },
          { id: 'reports', label: 'Analytics' },
          { id: 'admin', label: 'Administration' },
        ],
      },
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
          group: 'main',
        },
        {
          id: 'ungrouped',
          label: 'Design System',
          path: '/design-system',
          icon: 'palette',
          navGroup: 'primary',
        },
        {
          id: 'unknown-group',
          label: 'Unknown Bucket',
          path: '/reports/daily',
          icon: 'layers',
          navGroup: 'primary',
          group: 'does-not-exist',
        },
        {
          id: 'reports',
          label: 'Reports',
          path: '/reports',
          icon: 'file-text',
          navGroup: 'primary',
          group: 'reports',
        },
        {
          id: 'help',
          label: 'Help Center',
          path: '/reports/daily',
          icon: 'sparkles',
          navGroup: 'secondary',
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
        },
      ],
    })

    renderShellWithRouter('/', createTestServices(), vi.fn(), groupedConfig)
    await screen.findByRole('heading', { name: 'Home View' })

    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(sidebarContent).not.toBeNull()

    const groups = sidebarContent?.querySelectorAll(
      '[data-slot="sidebar-group"]',
    )
    // 2 non-empty primary groups ('main' and 'reports') + 1 secondary group (non-settings secondary modules); empty 'admin' is omitted
    expect(groups).toHaveLength(3)

    const mainGroup = sidebarContent?.querySelector(
      '[data-sidebar-group="main"]',
    )
    expect(mainGroup).not.toBeNull()
    expect(
      mainGroup?.querySelector('[data-slot="sidebar-group-label"]'),
    ).toBeNull()
    expect(
      within(mainGroup as HTMLElement).getByRole('link', { name: 'Home' }),
    ).toBeVisible()
    expect(
      within(mainGroup as HTMLElement).getByRole('link', {
        name: 'Design System',
      }),
    ).toBeVisible()
    expect(
      within(mainGroup as HTMLElement).getByRole('link', {
        name: 'Unknown Bucket',
      }),
    ).toBeVisible()

    const reportsGroup = sidebarContent?.querySelector(
      '[data-sidebar-group="reports"]',
    )
    expect(reportsGroup).not.toBeNull()
    expect(
      reportsGroup?.querySelector('[data-slot="sidebar-group-label"]'),
    ).toHaveTextContent('Analytics')
    expect(
      within(reportsGroup as HTMLElement).getByRole('link', {
        name: 'Reports',
      }),
    ).toBeVisible()

    // Empty 'admin' group is omitted completely
    expect(
      sidebarContent?.querySelector('[data-sidebar-group="admin"]'),
    ).toBeNull()
    expect(screen.queryByText('Administration')).not.toBeInTheDocument()

    // Non-settings secondary modules remain pinned at bottom with mt-auto while Settings lives in the footer
    const secondaryGroup = groups?.[2]
    expect(secondaryGroup).toHaveClass('mt-auto')
    expect(
      within(secondaryGroup as HTMLElement).getByRole('link', {
        name: 'Help Center',
      }),
    ).toBeVisible()
    expect(
      within(sidebarContent as HTMLElement).queryByRole('link', {
        name: 'Settings',
      }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByTestId('app-sidebar-footer')).getByRole('link', {
        name: 'Settings',
      }),
    ).toBeVisible()
  })

  test('falls back to a single tagline-labeled primary group when sidebar.groups is omitted or empty', async () => {
    const emptyGroupsConfig = defineAppConfig({
      ...appConfig,
      tagline: 'Workspace Nav',
      sidebar: {
        ...appConfig.sidebar,
        groups: [],
      },
    })

    renderShellWithRouter('/', createTestServices(), vi.fn(), emptyGroupsConfig)
    await screen.findByRole('heading', { name: 'Home View' })

    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    const labels = sidebarContent?.querySelectorAll(
      '[data-slot="sidebar-group-label"]',
    )
    expect(labels).toHaveLength(1)
    expect(labels?.[0]).toHaveTextContent('Workspace Nav')
    expect(
      sidebarContent?.querySelectorAll('[data-sidebar-group-separator]'),
    ).toHaveLength(0)
  })

  test('collapses multiple labeled primary sidebar groups without overlapping negative margins and separates them in icon mode', async () => {
    const user = userEvent.setup()
    const groupedConfig = defineAppConfig({
      name: 'Grouped App',
      tagline: 'Workspace',
      storagePrefix: 'grouped-collapse-app',
      sidebar: {
        collapsible: 'icon',
        groups: [
          { id: 'main', label: 'Workspace' },
          { id: 'reports', label: 'Analytics' },
        ],
      },
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
          group: 'main',
        },
        {
          id: 'design-system',
          label: 'Design System',
          path: '/design-system',
          icon: 'palette',
          navGroup: 'primary',
          group: 'main',
        },
        {
          id: 'reports',
          label: 'Reports',
          path: '/reports',
          icon: 'file-text',
          navGroup: 'primary',
          group: 'reports',
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
        },
      ],
    })

    renderShellWithRouter('/', createTestServices(), vi.fn(), groupedConfig)
    await screen.findByRole('heading', { name: 'Home View' })

    const sidebar = document.querySelector('[data-slot="sidebar"]')
    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(sidebar).toHaveAttribute('data-state', 'expanded')

    const labels = sidebarContent?.querySelectorAll(
      '[data-slot="sidebar-group-label"]',
    )
    expect(labels).toHaveLength(2)
    expect(labels?.[0]).toHaveTextContent('Workspace')
    expect(labels?.[1]).toHaveTextContent('Analytics')

    for (const label of labels ?? []) {
      expect(label).toHaveClass(
        'overflow-hidden',
        'group-data-[collapsible=icon]:pointer-events-none',
        'group-data-[collapsible=icon]:invisible',
        'group-data-[collapsible=icon]:h-0',
        'group-data-[collapsible=icon]:py-0',
        'group-data-[collapsible=icon]:opacity-0',
      )
      expect(label).not.toHaveClass('group-data-[collapsible=icon]:-mt-8')
      expect(label).not.toHaveAttribute('aria-hidden')
      expect(label).not.toHaveAttribute('inert')
    }

    const separators = sidebarContent?.querySelectorAll(
      '[data-sidebar-group-separator]',
    )
    expect(separators).toHaveLength(1)
    expect(separators?.[0]).toHaveClass(
      'hidden',
      'group-data-[collapsible=icon]:block',
      'data-horizontal:w-auto',
    )
    expect(separators?.[0]).not.toHaveClass('data-horizontal:w-full')

    // Collapse to icon mode and confirm labels become inert while items in both groups remain interactive
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(sidebar).toHaveAttribute('data-state', 'collapsed')
      expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    })

    for (const label of labels ?? []) {
      expect(label).toHaveAttribute('aria-hidden', 'true')
      expect(label).toHaveAttribute('inert')
      expect(label).toHaveAttribute('tabindex', '-1')
    }

    await user.click(screen.getByRole('link', { name: 'Design System' }))
    expect(
      await screen.findByRole('heading', { name: 'Foundations View' }),
    ).toBeVisible()

    await user.click(screen.getByRole('link', { name: 'Reports' }))
    expect(
      await screen.findByRole('heading', { name: 'Reports Overview' }),
    ).toBeVisible()
  })

  test('omits empty top bar by default while updating document.title and route announcer, and renders breadcrumbs when header.showBreadcrumbs is true', async () => {
    const user = userEvent.setup()

    const { view: defaultView } = renderShellWithRouter('/')
    await screen.findByRole('heading', { name: 'Home View' })

    // Default config has showBreadcrumbs: false and commandPalettePlacement: 'sidebar', so <header> is omitted
    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    expect(screen.getByTestId('sidebar-command-palette-button')).toBeVisible()
    expect(document.title).toBe(`Home — ${appConfig.name}`)

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    await screen.findByRole('heading', { name: 'Settings' })

    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    expect(document.title).toBe(`Settings — ${appConfig.name}`)
    expect(screen.getByTestId('route-announcer')).toHaveTextContent(
      'Navigated to Settings',
    )
    defaultView.unmount()

    // Opting in with showBreadcrumbs: true renders <header> with breadcrumbs
    const breadcrumbsConfig = defineAppConfig({
      ...appConfig,
      header: {
        showBreadcrumbs: true,
      },
    })
    const { view: breadcrumbsView } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      breadcrumbsConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const breadcrumbsHeader = screen.getByTestId('app-shell-header')
    expect(
      breadcrumbsHeader.querySelector('[data-slot="breadcrumb-page"]'),
    ).toHaveTextContent('Home')
    breadcrumbsView.unmount()

    // When commandPalettePlacement is 'header' with showBreadcrumbs: false, <header> renders without breadcrumbs
    const headerSearchOnlyConfig = defineAppConfig({
      ...appConfig,
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: 'header',
      },
    })

    renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      headerSearchOnlyConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const header = screen.getByTestId('app-shell-header')
    expect(header.querySelector('[data-slot="breadcrumb"]')).toBeNull()
    expect(
      within(header).queryByRole('navigation', { name: 'Breadcrumb' }),
    ).not.toBeInTheDocument()
    expect(
      within(header).getByTestId('header-command-palette-button'),
    ).toBeVisible()
    expect(
      screen.queryByTestId('sidebar-command-palette-button'),
    ).not.toBeInTheDocument()
  })

  test('renders command palette button in sidebar by default between branding and nav, and collapses to icon button with tooltip', async () => {
    const user = userEvent.setup()
    renderShellWithRouter('/')
    await screen.findByRole('heading', { name: 'Home View' })

    const sidebarInner = document.querySelector('[data-slot="sidebar-inner"]')
    expect(sidebarInner).not.toBeNull()
    const sidebarHeader = screen.getByTestId('app-sidebar-header')
    const sidebarSearchContainer = screen.getByTestId('sidebar-command-palette')
    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(sidebarContent).not.toBeNull()

    // Placed strictly after SidebarHeader and before SidebarContent
    expect(
      sidebarHeader.compareDocumentPosition(sidebarSearchContainer) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      sidebarSearchContainer.compareDocumentPosition(sidebarContent as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    const sidebarSearchButton = screen.getByTestId(
      'sidebar-command-palette-button',
    )
    expect(sidebarSearchButton).toBeVisible()
    expect(sidebarSearchButton).toHaveAccessibleName('Open command palette')
    expect(sidebarSearchButton).toHaveTextContent('Search')
    const sidebarKbd = sidebarSearchButton.querySelector('kbd')
    expect(sidebarKbd).toHaveTextContent('⌘K')
    expect(sidebarKbd?.querySelector('svg.lucide-command')).not.toBeNull()
    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()

    // Clicking opens CommandPalette and renders Command icon on macOS shortcuts
    await user.click(sidebarSearchButton)
    const palette = screen.getByTestId('command-palette')
    expect(palette).toBeVisible()
    expect(palette.querySelector('kbd svg.lucide-command')).not.toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()

    // Collapsing into icon rail keeps icon-only button and shows right-side tooltip with label and shortcut
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    const collapsedSearchButton = screen.getByTestId(
      'sidebar-command-palette-button',
    )
    await user.hover(collapsedSearchButton)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('Search')
      expect(tooltip).toHaveTextContent('⌘K')
      expect(tooltip?.querySelector('kbd svg.lucide-command')).not.toBeNull()
    })
  })

  test('renders Ctrl + K instead of the Command icon in the command palette button on non-macOS platforms', async () => {
    const user = userEvent.setup()
    const { view } = renderShellWithRouter(
      '/',
      createTestServices({ isMacOS: false }),
      vi.fn(),
      appConfig,
    )

    const sidebarSearchButton = await screen.findByTestId(
      'sidebar-command-palette-button',
    )
    const sidebarKbd = sidebarSearchButton.querySelector('kbd')
    expect(sidebarKbd).toHaveTextContent('Ctrl + K')
    expect(sidebarKbd?.querySelector('svg.lucide-command')).toBeNull()

    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    await user.hover(screen.getByTestId('sidebar-command-palette-button'))
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('Ctrl + K')
      expect(tooltip?.querySelector('kbd svg.lucide-command')).toBeNull()
    })

    view.unmount()

    renderShellWithRouter(
      '/',
      createTestServices({ isMacOS: false }),
      vi.fn(),
      {
        ...appConfig,
        header: {
          ...appConfig.header,
          commandPalettePlacement: 'header',
        },
      },
    )
    const headerSearchButton = await screen.findByTestId(
      'header-command-palette-button',
    )
    const headerKbd = headerSearchButton.querySelector('kbd')
    expect(headerKbd).toHaveTextContent('Ctrl + K')
    expect(headerKbd?.querySelector('svg.lucide-command')).toBeNull()
  })

  test('renders floating top-left SidebarTrigger, floating top-right offline badge, main top clearance, and intact macOS titlebar when header is omitted', async () => {
    const user = userEvent.setup()
    let online = true
    const connectivityListeners = new Set<ConnectivityListener>()
    const connectivity = createConnectivityService({
      isOnline: () => online,
      subscribe: (listener) => {
        connectivityListeners.add(listener)
        return () => {
          connectivityListeners.delete(listener)
        }
      },
    })
    const setOnline = (next: boolean) => {
      act(() => {
        online = next
        for (const listener of connectivityListeners) listener(next)
      })
    }
    const fullscreenControl: { emit?: (fullscreen: boolean) => void } = {}
    const noHeaderOffcanvasConfig = defineAppConfig({
      ...appConfig,
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: 'sidebar',
      },
      sidebar: {
        variant: 'inset',
        collapsible: 'offcanvas',
      },
    })

    const desktopServices = createTestServices(
      {
        kind: 'desktop',
        isMacOS: true,
        subscribeFullscreenChange: (listener) => {
          fullscreenControl.emit = listener
          return () => {
            fullscreenControl.emit = undefined
          }
        },
      },
      undefined,
      undefined,
      connectivity,
    )

    const { view: desktopView } = renderShellWithRouter(
      '/',
      desktopServices,
      vi.fn(),
      noHeaderOffcanvasConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    // No <header> rendered; macOS titlebar drag region remains active
    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    const titlebar = screen.getByTestId('macos-titlebar')
    expect(titlebar).toHaveAttribute('data-macos-titlebar')
    expect(titlebar).toHaveAttribute('data-tauri-drag-region')

    // Expanded desktop sidebar: no floating trigger and no extra top padding on main inner wrapper
    expect(
      screen.queryByTestId('floating-sidebar-trigger'),
    ).not.toBeInTheDocument()
    const mainInner = screen.getByTestId('app-shell-main')
      .firstElementChild as HTMLElement
    expect(mainInner).not.toHaveClass('pt-14')

    // Collapse offcanvas via keyboard on footer toggle -> floating top-left trigger appears and receives focus
    const footerToggle = screen.getByTestId('sidebar-footer-toggle')
    footerToggle.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    const floatingTrigger = screen.getByTestId('floating-sidebar-trigger')
    expect(floatingTrigger).toBeVisible()
    expect(floatingTrigger).toHaveAccessibleName('Toggle Sidebar')
    expect(floatingTrigger).toHaveClass('absolute', 'top-3', 'left-3')
    expect(floatingTrigger).toHaveFocus()
    expect(mainInner).toHaveClass('pt-14')

    // Going offline renders floating top-right offline indicator pill
    setOnline(false)
    const offlinePill = await screen.findByTestId('offline-indicator')
    expect(offlinePill).toBeVisible()
    expect(offlinePill).toHaveAttribute('role', 'status')
    expect(offlinePill).toHaveAttribute('aria-live', 'polite')
    expect(offlinePill).toHaveClass('absolute', 'top-3', 'right-3')

    // Keyboard expand via floating trigger returns focus to footer toggle;
    // top clearance stays active while the floating offline badge is still visible
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'expanded',
      )
    })
    expect(
      screen.queryByTestId('floating-sidebar-trigger'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('sidebar-footer-toggle')).toHaveFocus()
    expect(screen.getByTestId('offline-indicator')).toBeVisible()
    expect(mainInner).toHaveClass('pt-14')

    // Coming back online removes the floating offline badge and clears extra top padding
    setOnline(true)
    await waitFor(() => {
      expect(screen.queryByTestId('offline-indicator')).not.toBeInTheDocument()
    })
    expect(mainInner).not.toHaveClass('pt-14')

    // Cmd+B while focus is on the sidebar search button transfers focus to the floating trigger
    const sidebarSearchButton = screen.getByTestId(
      'sidebar-command-palette-button',
    )
    sidebarSearchButton.focus()
    expect(sidebarSearchButton).toHaveFocus()
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(screen.getByTestId('floating-sidebar-trigger')).toHaveFocus()
    })

    // Fullscreen toggle still updates data-macos-fullscreen without a header
    fullscreenControl.emit?.(true)
    await waitFor(() => {
      expect(screen.getByTestId('app-shell')).toHaveAttribute(
        'data-macos-fullscreen',
      )
    })
    desktopView.unmount()

    // Footer sidebar toggle disabled with no header -> floating trigger stays visible with top clearance
    const noFooterToggleConfig = defineAppConfig({
      ...appConfig,
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: 'hidden',
      },
      sidebar: {
        footer: {
          showSidebarToggle: false,
        },
      },
    })
    const { view: noFooterToggleView } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      noFooterToggleConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    expect(screen.getByTestId('floating-sidebar-trigger')).toBeVisible()
    expect(screen.getByTestId('app-shell-main').firstElementChild).toHaveClass(
      'pt-14',
    )
    noFooterToggleView.unmount()

    // Mobile viewport without desktop breadcrumbs/header search: solid mobile top bar replaces floating trigger; sidebar search closes sheet and opens CommandPalette
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    })
    try {
      const { view: mobileView } = renderShellWithRouter(
        '/',
        createTestServices(),
        vi.fn(),
        noHeaderOffcanvasConfig,
      )
      await screen.findByRole('heading', { name: 'Home View' })
      const mobileHeader = screen.getByTestId('app-shell-header')
      expect(mobileHeader).toBeVisible()
      expect(
        screen.queryByTestId('floating-sidebar-trigger'),
      ).not.toBeInTheDocument()
      expect(
        within(mobileHeader).getByTestId('mobile-header-title'),
      ).toHaveTextContent('Home')

      const mobileHeaderTrigger = within(mobileHeader).getByTestId(
        'header-sidebar-trigger',
      )
      expect(mobileHeaderTrigger).toBeVisible()
      expect(mobileHeaderTrigger).toHaveClass('size-11')
      expect(
        screen.getByTestId('app-shell-main').firstElementChild,
      ).not.toHaveClass('pt-14')

      await user.click(mobileHeaderTrigger)
      const mobileSheet = await waitFor(() => {
        const sheet = document.querySelector('[data-mobile="true"]')
        expect(sheet).not.toBeNull()
        return sheet as HTMLElement
      })

      await user.click(
        within(mobileSheet).getByTestId('sidebar-command-palette-button'),
      )
      expect(await screen.findByTestId('command-palette')).toBeVisible()
      await waitFor(() => {
        expect(document.querySelector('[data-mobile="true"]')).toBeNull()
      })
      mobileView.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
    }
  })

  test('hides header command palette button when header.showCommandPaletteButton is false while Cmd+K still opens CommandPalette', async () => {
    const user = userEvent.setup()
    const hiddenButtonConfig = defineAppConfig({
      ...appConfig,
      header: {
        showCommandPaletteButton: false,
      },
    })

    renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      hiddenButtonConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    expect(
      screen.queryByRole('button', { name: 'Open command palette' }),
    ).not.toBeInTheDocument()

    // Cmd+K shortcut still opens CommandPalette
    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
  })

  test('lets users switch and reset command palette button placement in Settings -> UI with persistence, v1 migration, and baseline invalidation', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    const { view } = renderShellWithRouter('/settings', services)

    await screen.findByRole('heading', { name: 'Settings' })

    const placementSelect = screen.getByRole('combobox', {
      name: 'Command palette button',
    })
    expect(placementSelect).toHaveTextContent('Sidebar')
    expect(screen.getByTestId('sidebar-command-palette-button')).toBeVisible()
    expect(
      screen.queryByTestId('header-command-palette-button'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('settings-reset-sidebar-style'),
    ).not.toBeInTheDocument()

    // Switch to Top bar -> button moves from sidebar to header, reset button appears
    await user.click(placementSelect)
    await user.click(await screen.findByRole('option', { name: 'Top bar' }))
    expect(
      screen.queryByTestId('sidebar-command-palette-button'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('header-command-palette-button')).toBeVisible()
    expect(screen.getByTestId('settings-reset-sidebar-style')).toBeVisible()

    // Switch to Hidden -> button disappears from both sidebar and header, Cmd+K still works
    await user.click(
      screen.getByRole('combobox', { name: 'Command palette button' }),
    )
    await user.click(await screen.findByRole('option', { name: 'Hidden' }))
    expect(
      screen.queryByRole('button', { name: 'Open command palette' }),
    ).not.toBeInTheDocument()

    await user.keyboard('{Meta>}k{/Meta}')
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()

    // Persists across remount when appConfig defaults are unchanged
    view.unmount()
    const { view: remounted } = renderShellWithRouter('/settings', services)
    await screen.findByRole('heading', { name: 'Settings' })
    expect(
      screen.queryByRole('button', { name: 'Open command palette' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'Command palette button' }),
    ).toHaveTextContent('Hidden')

    // Changing app.config.ts default invalidates stale override stored against previous default
    remounted.unmount()
    const flippedDefaultConfig = defineAppConfig({
      ...appConfig,
      header: {
        commandPalettePlacement: 'hidden',
      },
    })
    const flippedServices = createTestServices()
    const { view: flippedView } = renderShellWithRouter(
      '/',
      flippedServices,
      vi.fn(),
      flippedDefaultConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.queryByRole('button', { name: 'Open command palette' }),
    ).not.toBeInTheDocument()
    flippedView.unmount()

    // Simulate a user who overrode placement to 'header' when default was 'hidden'
    flippedServices.preferences.set(headerChromePreference, {
      commandPalettePlacement: 'header',
      baseCommandPalettePlacement: 'hidden',
    })
    const { view: honoredOverrideView } = renderShellWithRouter(
      '/',
      flippedServices,
      vi.fn(),
      flippedDefaultConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.getByTestId('header-command-palette-button')).toBeVisible()
    honoredOverrideView.unmount()

    // Baseline invalidation: a stored override against an old default is ignored when the app default changes
    expect(
      resolveEffectiveHeaderChrome(
        {
          commandPalettePlacement: 'hidden',
          baseCommandPalettePlacement: 'sidebar',
        },
        {
          showBreadcrumbs: true,
          commandPalettePlacement: 'header',
        },
      ),
    ).toEqual({
      showBreadcrumbs: true,
      commandPalettePlacement: 'header',
      isCommandPalettePlacementOverridden: false,
    })
    expect(
      resolveEffectiveHeaderChrome(
        {
          commandPalettePlacement: 'header',
          baseCommandPalettePlacement: 'hidden',
        },
        {
          showBreadcrumbs: true,
          commandPalettePlacement: 'sidebar',
        },
      ),
    ).toEqual({
      showBreadcrumbs: true,
      commandPalettePlacement: 'sidebar',
      isCommandPalettePlacementOverridden: false,
    })

    // Legacy v1 preference migration maps showCommandPaletteButton: false -> 'hidden'
    expect(
      headerChromePreference.migrate?.(1, {
        showCommandPaletteButton: false,
        baseShowCommandPaletteButton: true,
      }),
    ).toEqual({
      commandPalettePlacement: 'hidden',
      baseCommandPalettePlacement: 'sidebar',
    })

    // Also verify live UI ignores stale 'hidden' override (stored against 'sidebar') when app default changes to 'header'
    const headerDefaultConfig = defineAppConfig({
      ...appConfig,
      header: {
        commandPalettePlacement: 'header',
      },
    })
    const { view: invalidatedView } = renderShellWithRouter(
      '/',
      services,
      vi.fn(),
      headerDefaultConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.getByTestId('header-command-palette-button')).toBeVisible()
    invalidatedView.unmount()

    // Reset to default restores sidebar placement and hides the reset button
    renderShellWithRouter('/settings', services)
    await screen.findByRole('heading', { name: 'Settings' })
    const resetButton = screen.getByTestId('settings-reset-sidebar-style')
    await user.click(resetButton)

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-command-palette-button')).toBeVisible()
    })
    expect(
      screen.getByRole('combobox', { name: 'Command palette button' }),
    ).toHaveTextContent('Sidebar')
    expect(
      screen.queryByTestId('settings-reset-sidebar-style'),
    ).not.toBeInTheDocument()
  })

  test('supports toggle-only collapsible module groups that stay closed outside active child routes', async () => {
    const user = userEvent.setup()
    const toggleGroupConfig = defineAppConfig({
      name: 'Toggle Group App',
      tagline: 'Workspace',
      storagePrefix: 'toggle-group-app',
      sidebar: {
        collapsible: 'icon',
      },
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
        },
        {
          id: 'countries',
          label: 'Countries',
          path: '/countries',
          icon: 'folder',
          navGroup: 'primary',
          submenuBehavior: 'toggle',
          children: [
            {
              id: 'country-ua',
              label: 'Ukraine',
              path: '/countries/ua',
            },
            {
              id: 'country-de',
              label: 'Germany',
              path: '/countries/de',
            },
          ],
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
        },
      ],
    })

    const onNavigateSpy = vi.fn()
    const { view } = renderShellWithRouter(
      '/',
      createTestServices(),
      onNavigateSpy,
      toggleGroupConfig,
    )

    await screen.findByRole('heading', { name: 'Home View' })

    // Closed by default on '/', renders a button toggle without a parent navigation link or separate menu action
    const groupToggle = screen.getByTestId('sidebar-group-toggle-countries')
    expect(groupToggle.tagName).toBe('BUTTON')
    expect(groupToggle).toHaveAttribute('type', 'button')
    expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
    expect(groupToggle).toHaveAttribute('aria-controls')
    expect(groupToggle).toHaveTextContent('Countries')
    expect(groupToggle).not.toHaveAttribute('data-active')
    expect(
      screen.queryByRole('link', { name: 'Countries' }),
    ).not.toBeInTheDocument()
    expect(
      groupToggle.parentElement?.querySelector('[data-sidebar="menu-action"]'),
    ).toBeNull()
    expect(
      screen.queryByRole('link', { name: 'Ukraine' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Germany' }),
    ).not.toBeInTheDocument()

    // Clicking the whole parent row toggles the submenu open without navigating away from '/'
    await user.click(groupToggle)
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('link', { name: 'Ukraine' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Germany' })).toBeVisible()
    expect(onNavigateSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Home View' })).toBeVisible()

    // Keyboard Enter/Space toggles the button cleanly
    groupToggle.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
      expect(
        screen.queryByRole('link', { name: 'Ukraine' }),
      ).not.toBeInTheDocument()
    })
    await user.keyboard(' ')
    expect(await screen.findByRole('link', { name: 'Ukraine' })).toBeVisible()
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true')

    // Navigating to a route outside the group after manually opening on '/' auto-collapses it
    await user.click(screen.getByRole('link', { name: 'Settings' }))
    await screen.findByRole('heading', { name: 'Settings' })
    await waitFor(() => {
      expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
      expect(
        screen.queryByRole('link', { name: 'Ukraine' }),
      ).not.toBeInTheDocument()
    })

    // Open again, navigate into a child route, and confirm it stays open across sibling child routes
    await user.click(groupToggle)
    await user.click(await screen.findByRole('link', { name: 'Ukraine' }))
    expect(
      await screen.findByRole('heading', { name: 'Ukraine View' }),
    ).toBeVisible()
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true')
    expect(groupToggle).not.toHaveAttribute('data-active')

    await user.click(screen.getByRole('link', { name: 'Germany' }))
    expect(
      await screen.findByRole('heading', { name: 'Germany View' }),
    ).toBeVisible()
    expect(groupToggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Germany' })).toHaveAttribute(
      'data-active',
    )

    // Manually collapsing while on a child marks the parent toggle button active
    await user.click(groupToggle)
    await waitFor(() => {
      expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
      expect(groupToggle).toHaveAttribute('data-active')
    })

    // Re-open, then navigate away to '/' -> collapses and clears active state
    await user.click(groupToggle)
    expect(await screen.findByRole('link', { name: 'Germany' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Home' }))
    await screen.findByRole('heading', { name: 'Home View' })
    await waitFor(() => {
      expect(groupToggle).toHaveAttribute('aria-expanded', 'false')
      expect(groupToggle).not.toHaveAttribute('data-active')
      expect(
        screen.queryByRole('link', { name: 'Ukraine' }),
      ).not.toBeInTheDocument()
    })

    // Icon-collapsed flyout renders only the group label + children, without a duplicate parent link
    await user.keyboard('{Meta>}b{/Meta}')
    const flyoutTrigger = await screen.findByTestId(
      'sidebar-group-flyout-trigger-countries',
    )
    await user.click(flyoutTrigger)
    const flyout = await screen.findByTestId('sidebar-group-flyout-countries')
    expect(flyout).toBeVisible()
    expect(within(flyout).getByText('Countries')).toBeVisible()
    expect(
      within(flyout).queryByRole('menuitem', { name: 'Countries' }),
    ).not.toBeInTheDocument()
    const menuItems = within(flyout).getAllByRole('menuitem')
    expect(menuItems).toHaveLength(2)
    expect(menuItems[0]).toHaveTextContent('Ukraine')
    expect(menuItems[1]).toHaveTextContent('Germany')

    await user.click(menuItems[0])
    expect(
      await screen.findByRole('heading', { name: 'Ukraine View' }),
    ).toBeVisible()

    view.unmount()

    // Landing directly on a child route starts with the toggle group expanded
    renderShellWithRouter(
      '/countries/ua',
      createTestServices(),
      vi.fn(),
      toggleGroupConfig,
    )
    await screen.findByRole('heading', { name: 'Ukraine View' })
    const initialToggle = screen.getByTestId('sidebar-group-toggle-countries')
    expect(initialToggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Ukraine' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Germany' })).toBeVisible()
  })

  test('keeps manually closed legacy link groups closed across sibling child routes while collapsing toggle groups across outside routes', async () => {
    const user = userEvent.setup()
    const mixedGroupsConfig = defineAppConfig({
      name: 'Mixed Groups App',
      tagline: 'Workspace',
      storagePrefix: 'mixed-groups-app',
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
        },
        {
          id: 'design-system',
          label: 'Design System',
          path: '/design-system',
          icon: 'palette',
          navGroup: 'primary',
          children: [
            {
              id: 'foundations',
              label: 'Foundations',
              path: '/design-system',
            },
            {
              id: 'components',
              label: 'Components',
              path: '/design-system/components',
            },
          ],
        },
        {
          id: 'countries',
          label: 'Countries',
          path: '/countries',
          icon: 'folder',
          navGroup: 'primary',
          submenuBehavior: 'toggle',
          children: [
            {
              id: 'country-ua',
              label: 'Ukraine',
              path: '/countries/ua',
            },
            {
              id: 'country-de',
              label: 'Germany',
              path: '/countries/de',
            },
          ],
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
        },
      ],
    })

    const { router } = renderShellWithRouter(
      '/design-system',
      createTestServices(),
      vi.fn(),
      mixedGroupsConfig,
    )
    await screen.findByRole('heading', { name: 'Foundations View' })

    // Manually close the active legacy link-style group
    const linkGroupToggle = screen.getByTestId(
      'sidebar-group-toggle-design-system',
    )
    expect(linkGroupToggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(linkGroupToggle)
    await waitFor(() => {
      expect(linkGroupToggle).toHaveAttribute('aria-expanded', 'false')
      expect(
        screen.queryByRole('link', { name: 'Components' }),
      ).not.toBeInTheDocument()
    })

    // Navigating between sibling child routes keeps the legacy link group closed
    const componentsPath: string = '/design-system/components'
    await act(async () => {
      await router.navigate({ to: componentsPath })
    })
    expect(
      await screen.findByRole('heading', { name: 'Components View' }),
    ).toBeVisible()
    expect(linkGroupToggle).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('link', { name: 'Components' }),
    ).not.toBeInTheDocument()

    // Toggle-style group manually opened on one non-group route collapses on navigating to another non-group route
    await user.click(screen.getByRole('link', { name: 'Home' }))
    await screen.findByRole('heading', { name: 'Home View' })

    const toggleGroupButton = screen.getByTestId(
      'sidebar-group-toggle-countries',
    )
    expect(toggleGroupButton).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggleGroupButton)
    expect(await screen.findByRole('link', { name: 'Ukraine' })).toBeVisible()
    expect(toggleGroupButton).toHaveAttribute('aria-expanded', 'true')

    await user.click(screen.getByRole('link', { name: 'Settings' }))
    await screen.findByRole('heading', { name: 'Settings' })
    await waitFor(() => {
      expect(toggleGroupButton).toHaveAttribute('aria-expanded', 'false')
      expect(
        screen.queryByRole('link', { name: 'Ukraine' }),
      ).not.toBeInTheDocument()
    })
  })

  test('renders compact sidebar footer row when expanded, vertical stack when icon-collapsed, and conditional header SidebarTrigger across desktop offcanvas and mobile', async () => {
    const user = userEvent.setup()

    const getControlOrder = () => {
      const controls = screen.getByTestId('sidebar-footer-controls')
      return Array.from(controls.querySelectorAll('[data-testid]')).map((el) =>
        el.getAttribute('data-testid'),
      )
    }

    // 1. Desktop expanded + icon-collapsed behavior
    const { view: desktopView } = renderShellWithRouter('/')
    await screen.findByRole('heading', { name: 'Home View' })

    expect(screen.queryByTestId('app-shell-header')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('floating-sidebar-trigger'),
    ).not.toBeInTheDocument()

    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(
      within(sidebarContent as HTMLElement).queryByRole('link', {
        name: 'Settings',
      }),
    ).not.toBeInTheDocument()

    const expandedControls = screen.getByTestId('sidebar-footer-controls')
    expect(expandedControls).toHaveClass('flex-row', 'items-center')
    expect(getControlOrder()).toEqual([
      'nav-user-trigger',
      'sidebar-footer-settings',
      'sidebar-footer-toggle',
    ])

    const userItem = screen
      .getByTestId('nav-user-trigger')
      .closest('[data-slot="sidebar-menu-item"]')
    expect(userItem).toHaveClass('flex-1', 'min-w-0')

    // Navigating via footer Settings button marks it active
    const settingsButton = screen.getByTestId('sidebar-footer-settings')
    expect(settingsButton).not.toHaveAttribute('data-active')
    await user.click(settingsButton)
    await screen.findByRole('heading', { name: 'Settings' })
    expect(screen.getByTestId('sidebar-footer-settings')).toHaveAttribute(
      'data-active',
    )

    // Collapsing via footer toggle switches to vertical stack: Settings -> Toggle -> Profile
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    // Fallback trigger stays hidden in icon-collapsed mode
    expect(
      screen.queryByTestId('floating-sidebar-trigger'),
    ).not.toBeInTheDocument()

    expect(screen.getByTestId('sidebar-footer-controls')).toHaveClass(
      'flex-col',
      'gap-2',
    )
    expect(getControlOrder()).toEqual([
      'sidebar-footer-settings',
      'sidebar-footer-toggle',
      'nav-user-trigger',
    ])

    // Hovering collapsed footer buttons shows right-side tooltips
    const collapsedToggle = screen.getByTestId('sidebar-footer-toggle')
    await user.unhover(collapsedToggle)
    await user.hover(collapsedToggle)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('Toggle Sidebar')
    })
    await user.unhover(collapsedToggle)

    const collapsedProfile = screen.getByTestId('nav-user-trigger')
    await user.hover(collapsedProfile)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent(appConfig.user?.name ?? '')
    })
    await user.click(collapsedProfile)
    expect(await screen.findByTestId('nav-user-menu')).toBeVisible()
    await user.keyboard('{Escape}')

    // Clicking footer toggle again expands and restores horizontal row order
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'expanded',
      )
    })
    expect(getControlOrder()).toEqual([
      'nav-user-trigger',
      'sidebar-footer-settings',
      'sidebar-footer-toggle',
    ])
    desktopView.unmount()

    // 2. Desktop offcanvas mode (with opt-in breadcrumb header): header trigger appears only when collapsed offscreen
    //    and keyboard activation transfers focus cleanly between footer and header toggles
    const offcanvasServices = createTestServices()
    const offcanvasConfig: AppConfig = {
      ...appConfig,
      header: {
        showBreadcrumbs: true,
      },
      sidebar: {
        variant: 'inset',
        collapsible: 'offcanvas',
      },
    }
    const { view: offcanvasView } = renderShellWithRouter(
      '/',
      offcanvasServices,
      vi.fn(),
      offcanvasConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const offcanvasHeader = screen.getByTestId('app-shell-header')
    expect(
      within(offcanvasHeader).queryByRole('button', { name: 'Toggle Sidebar' }),
    ).not.toBeInTheDocument()

    // Keyboard collapse via footer toggle transfers focus to header fallback trigger
    const offcanvasFooterToggle = screen.getByTestId('sidebar-footer-toggle')
    offcanvasFooterToggle.focus()
    expect(offcanvasFooterToggle).toHaveFocus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })

    const headerReopenTrigger = within(offcanvasHeader).getByRole('button', {
      name: 'Toggle Sidebar',
    })
    expect(headerReopenTrigger).toBeVisible()
    expect(headerReopenTrigger).toHaveFocus()
    const offcanvasContainer = document.querySelector(
      '[data-slot="sidebar-container"]',
    )
    expect(offcanvasContainer).toHaveAttribute('inert')
    expect(offcanvasContainer).toHaveAttribute('aria-hidden', 'true')
    expect(offcanvasContainer).toHaveClass(
      'group-data-[collapsible=offcanvas]:invisible',
      'group-data-[collapsible=offcanvas]:pointer-events-none',
    )

    // Keyboard expand via header fallback trigger returns focus to footer toggle instead of body
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'expanded',
      )
    })
    expect(
      within(offcanvasHeader).queryByRole('button', { name: 'Toggle Sidebar' }),
    ).not.toBeInTheDocument()
    expect(offcanvasContainer).not.toHaveAttribute('inert')
    expect(offcanvasContainer).not.toHaveAttribute('aria-hidden')
    expect(screen.getByTestId('sidebar-footer-toggle')).toHaveFocus()

    // Cmd+B while focus is outside the sidebar does not steal focus
    const breadcrumbLink = within(offcanvasHeader).getByRole('link', {
      name: appConfig.name,
    })
    breadcrumbLink.focus()
    expect(breadcrumbLink).toHaveFocus()
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(breadcrumbLink).toHaveFocus()

    // Initial mount when already collapsed in offcanvas mode does not steal focus onto header trigger
    offcanvasView.unmount()
    const { view: remountedOffcanvasView } = renderShellWithRouter(
      '/',
      offcanvasServices,
      vi.fn(),
      offcanvasConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const remountedHeaderTrigger = within(
      screen.getByTestId('app-shell-header'),
    ).getByRole('button', { name: 'Toggle Sidebar' })
    expect(remountedHeaderTrigger).toBeVisible()
    expect(remountedHeaderTrigger).not.toHaveFocus()
    remountedOffcanvasView.unmount()

    // 3. Config without user or settings module renders clean footer without empty slots
    const minimalConfig = defineAppConfig({
      name: 'Minimal App',
      tagline: 'Workspace',
      storagePrefix: 'minimal-app',
      modules: appConfig.modules.filter((module) => module.id !== 'settings'),
    })
    const { view: minimalView } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      minimalConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(screen.queryByTestId('nav-user-trigger')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('sidebar-footer-settings'),
    ).not.toBeInTheDocument()
    expect(getControlOrder()).toEqual(['sidebar-footer-toggle'])
    expect(screen.getByTestId('sidebar-footer-controls')).toHaveClass(
      'flex-row',
      'justify-end',
    )
    minimalView.unmount()

    // 4. Mobile viewport: mobile top bar trigger stays visible and mobile sheet renders horizontal footer row
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    })
    try {
      const { view: mobileView } = renderShellWithRouter('/')
      await screen.findByRole('heading', { name: 'Home View' })

      expect(
        screen.queryByTestId('floating-sidebar-trigger'),
      ).not.toBeInTheDocument()
      const mobileHeader = screen.getByTestId('app-shell-header')
      const mobileTrigger = within(mobileHeader).getByTestId(
        'header-sidebar-trigger',
      )
      expect(mobileTrigger).toBeVisible()
      expect(mobileTrigger).toHaveAccessibleName('Toggle Sidebar')
      expect(mobileTrigger).toHaveClass('size-11')

      await user.click(mobileTrigger)
      const mobileSheet = await waitFor(() => {
        const sheet = document.querySelector('[data-mobile="true"]')
        expect(sheet).not.toBeNull()
        return sheet as HTMLElement
      })

      const mobileControls = within(mobileSheet).getByTestId(
        'sidebar-footer-controls',
      )
      expect(mobileControls).toHaveClass('flex-row', 'items-center')
      expect(
        Array.from(mobileControls.querySelectorAll('[data-testid]')).map((el) =>
          el.getAttribute('data-testid'),
        ),
      ).toEqual([
        'nav-user-trigger',
        'sidebar-footer-settings',
        'sidebar-footer-toggle',
      ])
      expect(
        within(mobileSheet).getByTestId('sidebar-footer-settings'),
      ).toHaveClass('size-10')
      expect(
        within(mobileSheet).getByTestId('sidebar-footer-toggle'),
      ).toHaveClass('size-10')

      await user.click(within(mobileSheet).getByTestId('sidebar-footer-toggle'))
      await waitFor(() => {
        expect(document.querySelector('[data-mobile="true"]')).toBeNull()
      })
      mobileView.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
    }
  })

  test('renders disabled submenu items as non-links and shows active indicator dot in expanded sidebar and collapsed flyout', async () => {
    const user = userEvent.setup()
    const configWithSubStates = defineAppConfig({
      ...appConfig,
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
        },
        {
          id: 'countries',
          label: 'Countries',
          path: '/countries',
          icon: 'layout-grid',
          navGroup: 'primary',
          submenuBehavior: 'toggle',
          children: [
            {
              id: 'countries-ua',
              label: 'Ukraine',
              path: '/countries/ua',
              indicator: 'active',
              indicatorLabel: 'active',
            },
            {
              id: 'countries-de',
              label: 'Germany',
              path: '/countries/de',
              disabled: true,
            },
          ],
        },
      ],
    })

    renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      configWithSubStates,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const toggle = screen.getByTestId('sidebar-group-toggle-countries')
    await user.click(toggle)

    const uaLink = await screen.findByRole('link', {
      name: /Ukraine/,
    })
    expect(uaLink).toBeVisible()
    expect(
      screen.getByTestId('sidebar-sub-indicator-countries-ua'),
    ).toHaveAttribute('data-indicator', 'active')

    const subMenu = uaLink.closest('[data-slot="sidebar-menu-sub"]')
    expect(subMenu).not.toBeNull()
    expect(subMenu).toHaveClass('ml-3.75', 'pl-2.5')
    expect(subMenu).not.toHaveClass('mx-3.5', 'px-2.5', 'translate-x-px')

    const deItem = screen.getByTestId('sidebar-sub-item-countries-de')
    expect(deItem.tagName).toBe('SPAN')
    expect(deItem).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('link', { name: 'Germany' })).toBeNull()

    for (const subButton of [uaLink, deItem]) {
      expect(subButton).toHaveClass('w-full', 'min-w-0')
      expect(subButton).not.toHaveClass('-translate-x-px')
    }

    // Collapse sidebar to icon rail and verify flyout preserves disabled item and indicator
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    const flyoutTrigger = await screen.findByTestId(
      'sidebar-group-flyout-trigger-countries',
    )
    await user.click(flyoutTrigger)
    const flyout = await screen.findByTestId('sidebar-group-flyout-countries')

    expect(
      within(flyout).getByTestId('sidebar-sub-indicator-countries-ua'),
    ).toHaveAttribute('data-indicator', 'active')
    const disabledFlyoutItem = within(flyout).getByTestId(
      'sidebar-sub-item-countries-de',
    )
    expect(disabledFlyoutItem).toHaveAttribute('aria-disabled', 'true')
  })

  test('closes mobile sidebar drawer on navigation links, same-route clicks, submenu links, footer actions, switcher, nav-user actions, and programmatic router transitions, with mobile touch targets', async () => {
    const user = userEvent.setup()
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    })

    const onProfileSelect = vi.fn()
    const onSwitcherSelect = vi.fn()

    const mobileConfig = defineAppConfig({
      ...appConfig,
      header: {
        showBreadcrumbs: false,
        commandPalettePlacement: 'sidebar',
      },
      user: {
        name: 'Alex Morgan',
        email: 'alex@example.com',
        menuItems: [
          {
            id: 'profile',
            label: 'Profile',
            onSelect: onProfileSelect,
          },
        ],
      },
      modules: [
        {
          id: 'home',
          label: 'Home',
          path: '/',
          icon: 'home',
          navGroup: 'primary',
        },
        {
          id: 'design-system',
          label: 'Design System',
          path: '/design-system',
          icon: 'palette',
          navGroup: 'primary',
          children: [
            {
              id: 'foundations',
              label: 'Foundations',
              path: '/design-system',
            },
            {
              id: 'components',
              label: 'Components',
              path: '/design-system/components',
            },
          ],
        },
        {
          id: 'reports',
          label: 'Reports',
          path: '/reports',
          icon: 'layout-grid',
          navGroup: 'primary',
          submenuBehavior: 'toggle',
          children: [
            {
              id: 'reports-daily',
              label: 'Daily',
              path: '/reports/daily',
            },
          ],
        },
        {
          id: 'settings',
          label: 'Settings',
          path: '/settings',
          icon: 'settings',
          navGroup: 'secondary',
        },
      ],
      sidebar: {
        footer: {
          actions: [
            {
              id: 'footer-reports',
              label: 'All Reports',
              icon: 'layout-grid',
              path: '/reports',
            },
            {
              id: 'footer-shortcuts',
              label: 'Shortcuts',
              icon: 'layers',
              commandId: 'shell.show-shortcuts',
            },
          ],
        },
      },
    })

    const openMobileDrawer = async () => {
      const trigger = within(
        screen.getByTestId('app-shell-header'),
      ).getByTestId('header-sidebar-trigger')
      await user.click(trigger)
      return waitFor(() => {
        const sheet = document.querySelector('[data-mobile="true"]')
        expect(sheet).not.toBeNull()
        return sheet as HTMLElement
      })
    }

    const expectMobileDrawerClosed = async () => {
      await waitFor(() => {
        expect(document.querySelector('[data-mobile="true"]')).toBeNull()
      })
    }

    try {
      const { view, router } = renderShellWithRouter(
        '/',
        createTestServices(),
        vi.fn(),
        mobileConfig,
      )
      await screen.findByRole('heading', { name: 'Home View' })

      // Mobile top bar renders instead of floating trigger and shows current page title
      const mobileHeader = screen.getByTestId('app-shell-header')
      expect(mobileHeader).toBeVisible()
      expect(
        screen.queryByTestId('floating-sidebar-trigger'),
      ).not.toBeInTheDocument()
      expect(
        within(mobileHeader).getByTestId('mobile-header-title'),
      ).toHaveTextContent('Home')
      expect(
        within(mobileHeader).getByTestId('header-sidebar-trigger'),
      ).toHaveClass('size-11')

      // 1. Clicking brand link to current route closes drawer; menu buttons carry mobile min-h-10 class
      let sheet = await openMobileDrawer()
      const homeLink = within(sheet).getByRole('link', { name: 'Home' })
      expect(homeLink).toHaveClass('in-data-[mobile=true]:min-h-10')
      const componentsSubLink = within(sheet).getByTestId(
        'sidebar-sub-item-components',
      )
      expect(componentsSubLink).toHaveClass('in-data-[mobile=true]:min-h-10')

      await user.click(
        within(sheet).getByRole('link', {
          name: new RegExp(mobileConfig.name),
        }),
      )
      await expectMobileDrawerClosed()

      // 2. Clicking a leaf link to the already-active route closes the drawer
      sheet = await openMobileDrawer()
      await user.click(within(sheet).getByRole('link', { name: 'Home' }))
      await expectMobileDrawerClosed()

      // 3. Clicking a parent module link navigates, updates mobile title, and closes the drawer
      sheet = await openMobileDrawer()
      await user.click(
        within(sheet).getByRole('link', { name: 'Design System' }),
      )
      await screen.findByRole('heading', { name: 'Foundations View' })
      await expectMobileDrawerClosed()
      expect(
        within(screen.getByTestId('app-shell-header')).getByTestId(
          'mobile-header-title',
        ),
      ).toHaveTextContent('Design System / Foundations')

      // 4. Toggling a submenu group keeps the drawer open; clicking a submenu link navigates and closes it
      sheet = await openMobileDrawer()
      await user.click(
        within(sheet).getByTestId('sidebar-group-toggle-reports'),
      )
      const dailyLink = await within(sheet).findByTestId(
        'sidebar-sub-item-reports-daily',
      )
      expect(document.querySelector('[data-mobile="true"]')).not.toBeNull()
      await user.click(dailyLink)
      await screen.findByRole('heading', { name: 'Daily Reports' })
      await expectMobileDrawerClosed()
      expect(
        within(screen.getByTestId('app-shell-header')).getByTestId(
          'mobile-header-title',
        ),
      ).toHaveTextContent('Reports / Daily')

      // 5. Clicking a footer command action closes the drawer and runs the command
      sheet = await openMobileDrawer()
      await user.click(within(sheet).getByRole('button', { name: 'Shortcuts' }))
      await expectMobileDrawerClosed()
      expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
      await user.keyboard('{Escape}')
      await waitFor(() => {
        expect(screen.queryByTestId('shortcut-sheet')).not.toBeInTheDocument()
      })

      // 6. Clicking a footer path link navigates and closes the drawer
      sheet = await openMobileDrawer()
      await user.click(within(sheet).getByRole('link', { name: 'All Reports' }))
      await screen.findByRole('heading', { name: 'Reports Overview' })
      await expectMobileDrawerClosed()

      // 7. Clicking footer Settings navigates and closes the drawer
      sheet = await openMobileDrawer()
      await user.click(within(sheet).getByTestId('sidebar-footer-settings'))
      await screen.findByRole('heading', { name: 'Settings' })
      await expectMobileDrawerClosed()

      // 8. Clicking a NavUser menu action closes the drawer and invokes the handler
      sheet = await openMobileDrawer()
      await user.click(within(sheet).getByTestId('nav-user-trigger'))
      const profileItem = await screen.findByRole('menuitem', {
        name: 'Profile',
      })
      await user.click(profileItem)
      await expectMobileDrawerClosed()
      expect(onProfileSelect).toHaveBeenCalledTimes(1)

      // 9. Programmatic router transition closes the drawer via onRendered
      await openMobileDrawer()
      await router.navigate({ to: '/' })
      await screen.findByRole('heading', { name: 'Home View' })
      await expectMobileDrawerClosed()

      view.unmount()

      // 10. Clicking a SidebarHeaderSwitcher item closes the mobile drawer
      const switcherConfig = defineAppConfig({
        ...mobileConfig,
        sidebar: {
          ...mobileConfig.sidebar,
          headerSwitcher: {
            label: 'Workspaces',
            items: [
              { id: 'ws-a', name: 'Workspace A', path: '/' },
              { id: 'ws-b', name: 'Workspace B', path: '/reports' },
            ],
            onSelect: onSwitcherSelect,
          },
        },
      })
      const { view: switcherView } = renderShellWithRouter(
        '/',
        createTestServices(),
        vi.fn(),
        switcherConfig,
      )
      await screen.findByRole('heading', { name: 'Home View' })

      sheet = await openMobileDrawer()
      await user.click(
        within(sheet).getByTestId('sidebar-header-switcher-trigger'),
      )
      const wsBItem = await screen.findByRole('menuitem', {
        name: /Workspace B/,
      })
      await user.click(wsBItem)
      await screen.findByRole('heading', { name: 'Reports Overview' })
      await expectMobileDrawerClosed()
      expect(onSwitcherSelect).toHaveBeenCalledTimes(1)

      switcherView.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
    }
  })

  test('renders offline indicator inside the mobile top bar without floating clearance', async () => {
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    })

    let online = false
    const connectivityListeners = new Set<ConnectivityListener>()
    const connectivity = createConnectivityService({
      isOnline: () => online,
      subscribe: (listener) => {
        connectivityListeners.add(listener)
        return () => {
          connectivityListeners.delete(listener)
        }
      },
    })
    const setOnline = (next: boolean) => {
      act(() => {
        online = next
        for (const listener of connectivityListeners) listener(next)
      })
    }
    const services = createTestServices(
      undefined,
      undefined,
      undefined,
      connectivity,
    )

    try {
      const { view } = renderShellWithRouter('/', services)
      await screen.findByRole('heading', { name: 'Home View' })

      const mobileHeader = screen.getByTestId('app-shell-header')
      expect(mobileHeader).toBeVisible()
      expect(
        within(mobileHeader).getByTestId('offline-indicator'),
      ).toBeVisible()
      expect(
        screen.queryByTestId('floating-sidebar-trigger'),
      ).not.toBeInTheDocument()
      expect(
        screen.getByTestId('app-shell-main').firstElementChild,
      ).not.toHaveClass('pt-14')

      setOnline(true)
      await waitFor(() => {
        expect(
          screen.queryByTestId('offline-indicator'),
        ).not.toBeInTheDocument()
      })
      view.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
    }
  })

  test('renders default LayersIcon brand badge and supports custom AppConfig.icon in badge and bare modes', async () => {
    const user = userEvent.setup()

    // 1. Default fallback: LayersIcon inside bg-sidebar-primary badge (using explicit baseline fixture)
    const defaultView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig(),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const defaultBrand = screen.getByTestId('sidebar-brand-icon')
    expect(defaultBrand).toHaveAttribute('data-icon-variant', 'badge')
    expect(defaultBrand).toHaveClass(
      'size-8',
      'rounded-lg',
      'bg-sidebar-primary',
      'text-sidebar-primary-foreground',
    )
    const defaultSvg = defaultBrand.querySelector('svg')
    expect(defaultSvg).not.toBeNull()
    expect(defaultSvg).toHaveClass('lucide-layers', 'size-4')
    expect(defaultSvg).toHaveAttribute('aria-hidden', 'true')
    const defaultBrandLink = defaultBrand.closest(
      '[data-slot="sidebar-menu-button"]',
    )
    expect(defaultBrandLink).toHaveClass('rounded-md')
    expect(defaultBrandLink).not.toHaveClass(
      'group-data-[collapsible=icon]:rounded-none',
    )
    defaultView.view.unmount()

    // 2. Built-in AppIconId in default badge mode
    const builtInView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({ icon: 'sparkles' }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const builtInBrand = screen.getByTestId('sidebar-brand-icon')
    expect(builtInBrand).toHaveAttribute('data-icon-variant', 'badge')
    expect(builtInBrand).toHaveClass('bg-sidebar-primary')
    expect(builtInBrand.querySelector('svg')).toHaveClass(
      'lucide-sparkles',
      'size-4',
    )
    builtInView.view.unmount()

    // 3. Lucide component in default badge mode
    const lucideView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({ icon: RocketIcon }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const lucideBrand = screen.getByTestId('sidebar-brand-icon')
    expect(lucideBrand).toHaveAttribute('data-icon-variant', 'badge')
    expect(lucideBrand).toHaveClass('bg-sidebar-primary')
    expect(lucideBrand.querySelector('svg')).toHaveClass(
      'lucide-rocket',
      'size-4',
    )
    lucideView.view.unmount()

    // 4. Custom SVG in default badge mode
    const customBadgeView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({ icon: CustomIcon }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const customBadgeBrand = screen.getByTestId('sidebar-brand-icon')
    expect(customBadgeBrand).toHaveAttribute('data-icon-variant', 'badge')
    expect(customBadgeBrand).toHaveClass('bg-sidebar-primary')
    const badgeCustomSvg = within(customBadgeBrand).getByTestId('custom-icon')
    expect(badgeCustomSvg).toHaveClass('size-4')
    customBadgeView.view.unmount()

    // 5. Bare mode without config.icon falls back cleanly to default badge with LayersIcon
    const bareFallbackView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({ iconVariant: 'bare' }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const bareFallbackBrand = screen.getByTestId('sidebar-brand-icon')
    expect(bareFallbackBrand).toHaveAttribute('data-icon-variant', 'badge')
    expect(bareFallbackBrand).toHaveClass('bg-sidebar-primary')
    expect(bareFallbackBrand.querySelector('svg')).toHaveClass('lucide-layers')
    bareFallbackView.view.unmount()

    // 6. Bare mode with custom SVG: removes badge background, excludes bare SVGs from SidebarMenuButton size-4,
    //    preserves collapsed icon-rail tooltip, focus across collapse, navigation to '/', and macOS titlebar clearance
    const bareConfig = createBaselineShellConfig({
      name: 'Acme Health',
      icon: CustomIcon,
      iconVariant: 'bare',
    })
    const bareServices = createTestServices({ kind: 'desktop', isMacOS: true })
    const bareSvgView = renderShellWithRouter(
      '/settings',
      bareServices,
      vi.fn(),
      bareConfig,
    )
    await screen.findByRole('heading', { name: 'Settings' })

    const sidebarHeader = screen.getByTestId('app-sidebar-header')
    expect(sidebarHeader).toHaveAttribute('data-macos-window-chrome')

    const brandLink = within(sidebarHeader).getByRole('link', {
      name: /Acme Health/,
    })
    expect(brandLink).toHaveClass(
      'rounded-md',
      'group-data-[collapsible=icon]:rounded-none',
      "[&_svg:not([data-icon-variant='bare']_svg)]:size-4",
    )
    expect(brandLink).not.toHaveClass('[&_svg]:size-4')

    const bareBrand = screen.getByTestId('sidebar-brand-icon')
    expect(bareBrand).toHaveAttribute('data-icon-variant', 'bare')
    expect(bareBrand).not.toHaveClass('bg-sidebar-primary')
    expect(bareBrand).not.toHaveClass('text-sidebar-primary-foreground')
    expect(bareBrand).toHaveClass(
      'aspect-square',
      'size-8',
      'shrink-0',
      '[&>svg]:size-full',
    )
    const bareSvg = within(bareBrand).getByTestId('custom-icon')
    expect(bareSvg).toHaveClass('aspect-square', 'size-8', 'shrink-0')
    expect(bareSvg).toHaveAttribute('aria-hidden', 'true')

    // Clicking bare brand navigates to '/'
    await user.click(brandLink)
    await screen.findByRole('heading', { name: 'Home View' })

    // Collapsing keeps the same brand link mounted and preserves tooltip with config.name
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(brandLink).toBeInTheDocument()
    await user.hover(brandLink)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('Acme Health')
    })
    await user.unhover(brandLink)
    bareSvgView.view.unmount()

    // 7. Bare mode with wrapped SVG, <img> wrapper, and custom <div> badge with inner icon
    const wrappedBareView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({
        icon: WrappedBareBrandLogo,
        iconVariant: 'bare',
      }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const wrappedContainer = screen.getByTestId('wrapped-bare-logo')
    const wrappedSvg = screen.getByTestId('wrapped-bare-svg')
    expect(wrappedContainer).toHaveClass('aspect-square', 'size-8', 'shrink-0')
    expect(wrappedSvg).toHaveClass('size-full')
    expect(
      wrappedContainer.closest('[data-slot="sidebar-menu-button"]'),
    ).toHaveClass("[&_svg:not([data-icon-variant='bare']_svg)]:size-4")
    wrappedBareView.view.unmount()

    const bareImgView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({
        icon: CustomBrandImage,
        iconVariant: 'bare',
      }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const bareImg = screen.getByTestId('custom-brand-image')
    expect(bareImg).toHaveClass('aspect-square', 'size-8', 'shrink-0')
    expect(bareImg).toHaveAttribute('aria-hidden', 'true')
    bareImgView.view.unmount()

    const bareDivView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig({
        icon: CustomBrandBadge,
        iconVariant: 'bare',
      }),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const bareDiv = screen.getByTestId('custom-brand-badge')
    expect(bareDiv).toHaveClass('aspect-square', 'size-8', 'shrink-0')
    expect(bareDiv.querySelector('svg')).toHaveClass('lucide-rocket', 'size-4')
    bareDivView.view.unmount()
  })

  test('keeps default sidebar Search row unchanged when unset and supports declarative sidebar.quickAction across expanded, collapsed, mobile, and hidden-search modes', async () => {
    const user = userEvent.setup()

    // 1. Default config leaves Search row untouched (explicit baseline fixture without quickAction)
    const defaultView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      createBaselineShellConfig(),
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const defaultSearchContainer = screen.getByTestId('sidebar-command-palette')
    expect(
      within(defaultSearchContainer).queryByTestId('sidebar-quick-action-slot'),
    ).not.toBeInTheDocument()
    const defaultMenu = defaultSearchContainer.querySelector(
      '[data-slot="sidebar-menu"]',
    )
    expect(defaultMenu).not.toHaveClass('flex-row')
    defaultView.view.unmount()

    // 2. Declarative sidebar.quickAction with path, commandId, onSelect, shortcut, and ariaLabel
    const onSelectSpy = vi.fn()
    const onNavigateSpy = vi.fn()
    const quickActionConfig = createBaselineShellConfig({
      sidebar: {
        quickAction: {
          label: 'New Report',
          ariaLabel: 'Create new report',
          icon: PlusIcon,
          path: '/reports',
          commandId: 'shell.show-shortcuts',
          onSelect: onSelectSpy,
          shortcut: { key: 'n', modifiers: ['primary'] },
        },
      },
    })

    const desktopView = renderShellWithRouter(
      '/',
      createTestServices(),
      onNavigateSpy,
      quickActionConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const searchContainer = screen.getByTestId('sidebar-command-palette')
    const searchMenu = searchContainer.querySelector(
      '[data-slot="sidebar-menu"]',
    )
    expect(searchMenu).toHaveClass('flex-row', 'items-center', 'gap-1.5')

    const searchItem = screen
      .getByTestId('sidebar-command-palette-button')
      .closest('[data-slot="sidebar-menu-item"]')
    expect(searchItem).toHaveClass('min-w-0', 'flex-1')

    const quickActionSlot = screen.getByTestId('sidebar-quick-action-slot')
    expect(quickActionSlot).toHaveClass('shrink-0')

    const quickActionButton = screen.getByTestId('sidebar-quick-action-button')
    expect(quickActionButton).toBeVisible()
    expect(quickActionButton).toHaveAccessibleName('Create new report')
    expect(quickActionButton).toHaveClass(
      'size-8',
      'shrink-0',
      'justify-center',
      'p-2',
    )
    expect(quickActionButton.querySelector('svg')).toHaveClass('lucide-plus')

    // Hovering in expanded desktop state shows tooltip with label and macOS shortcut
    await user.hover(quickActionButton)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('New Report')
      expect(tooltip).toHaveTextContent('⌘N')
    })
    await user.unhover(quickActionButton)

    // Clicking navigates, executes commandId, and invokes onSelect({ navigate })
    await user.click(quickActionButton)
    expect(onNavigateSpy).toHaveBeenCalledWith('/reports')
    expect(onSelectSpy).toHaveBeenCalledWith(
      expect.objectContaining({ navigate: expect.any(Function) }),
    )
    expect(await screen.findByTestId('shortcut-sheet')).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('shortcut-sheet')).not.toBeInTheDocument()
    })
    await screen.findByRole('heading', { name: 'Reports Overview' })

    // Collapsing to icon rail stacks Search and quick-action vertically with right-side tooltips,
    // keeps Search focused across Cmd+B collapse, and allows vertical scrolling in collapsed SidebarContent
    const searchButton = screen.getByTestId('sidebar-command-palette-button')
    searchButton.focus()
    expect(searchButton).toHaveFocus()
    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(searchButton).toBeInTheDocument()
    expect(searchButton).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument()
    })

    const sidebarContent = document.querySelector(
      '[data-slot="sidebar-content"]',
    )
    expect(sidebarContent).toHaveClass(
      'group-data-[collapsible=icon]:overflow-x-hidden',
      'group-data-[collapsible=icon]:overflow-y-auto',
    )
    expect(sidebarContent).not.toHaveClass(
      'group-data-[collapsible=icon]:overflow-hidden',
    )

    expect(searchMenu).toHaveClass('flex-col', 'gap-2')
    expect(searchMenu).not.toHaveClass('flex-row')

    const collapsedQuickAction = screen.getByTestId(
      'sidebar-quick-action-button',
    )
    collapsedQuickAction.focus()
    expect(collapsedQuickAction).toHaveFocus()
    await user.hover(collapsedQuickAction)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('New Report')
      expect(tooltip).toHaveTextContent('⌘N')
    })
    await user.unhover(collapsedQuickAction)
    desktopView.view.unmount()

    // 3. onSelect({ navigate }) can drive navigation when path is omitted and label is default aria-label
    const navOnlyConfig = createBaselineShellConfig({
      sidebar: {
        quickAction: {
          label: 'Quick Settings',
          icon: 'settings',
          onSelect: ({ navigate }) => navigate('/settings'),
        },
      },
    })
    const onSelectNavView = renderShellWithRouter(
      '/',
      createTestServices({ isMacOS: false }),
      vi.fn(),
      navOnlyConfig,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    const navQuickBtn = screen.getByRole('button', { name: 'Quick Settings' })
    await user.click(navQuickBtn)
    await screen.findByRole('heading', { name: 'Settings' })
    onSelectNavView.view.unmount()

    // 4. When commandPalettePlacement is 'header' or 'hidden', standalone quickAction renders cleanly
    //    and preserves keyboard focus across icon-rail collapse/expand (Enter still activates it)
    const headerSearchWithAction = createBaselineShellConfig({
      header: { commandPalettePlacement: 'header' },
      sidebar: {
        quickAction: {
          label: 'New Entry',
          icon: PlusIcon,
          shortcut: { key: 'n', modifiers: ['primary'] },
          path: '/reports',
        },
      },
    })
    const standaloneView = renderShellWithRouter(
      '/',
      createTestServices({ isMacOS: false }),
      vi.fn(),
      headerSearchWithAction,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.queryByTestId('sidebar-command-palette-button'),
    ).not.toBeInTheDocument()
    const soloQuickAction = screen.getByTestId('sidebar-quick-action-button')
    expect(soloQuickAction).toBeVisible()
    expect(soloQuickAction).toHaveTextContent('New Entry')
    expect(soloQuickAction.querySelector('kbd')).toHaveTextContent('Ctrl + N')

    // Focus the standalone quick action, collapse via Ctrl+B, verify focus stays on the same element, and activate via Enter
    soloQuickAction.focus()
    expect(soloQuickAction).toHaveFocus()
    await user.keyboard('{Control>}b{/Control}')
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(soloQuickAction).toBeInTheDocument()
    expect(soloQuickAction).toHaveFocus()

    await user.hover(soloQuickAction)
    await waitFor(() => {
      const tooltip = document.querySelector('[data-slot="tooltip-content"]')
      expect(tooltip).not.toBeNull()
      expect(tooltip).toHaveTextContent('New Entry')
      expect(tooltip).toHaveTextContent('Ctrl + N')
    })
    await user.unhover(soloQuickAction)

    await user.keyboard('{Enter}')
    await screen.findByRole('heading', { name: 'Reports Overview' })
    standaloneView.view.unmount()

    const hiddenSearchNoAction = createBaselineShellConfig({
      header: { commandPalettePlacement: 'hidden' },
    })
    const emptySearchView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      hiddenSearchNoAction,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.queryByTestId('sidebar-command-palette'),
    ).not.toBeInTheDocument()
    emptySearchView.view.unmount()

    // 5. Mobile drawer renders touch-friendly size-10 quick-action beside Search and closes on click
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    })
    try {
      const mobileView = renderShellWithRouter(
        '/',
        createTestServices(),
        vi.fn(),
        createBaselineShellConfig({
          sidebar: {
            quickAction: {
              label: 'New Report',
              icon: PlusIcon,
              path: '/reports',
            },
          },
        }),
      )
      await screen.findByRole('heading', { name: 'Home View' })
      await user.click(screen.getByTestId('header-sidebar-trigger'))
      const mobileSheet = await waitFor(() => {
        const sheet = document.querySelector('[data-mobile="true"]')
        expect(sheet).not.toBeNull()
        return sheet as HTMLElement
      })

      const mobileQuickBtn = within(mobileSheet).getByTestId(
        'sidebar-quick-action-button',
      )
      expect(mobileQuickBtn).toHaveClass('size-10')

      // Pressing Escape once closes the mobile sidebar sheet (hidden Tooltip on autofocused brand link must not swallow Escape)
      await user.keyboard('{Escape}')
      await waitFor(() => {
        expect(document.querySelector('[data-mobile="true"]')).toBeNull()
      })

      // Reopen and click quick-action button to navigate and close drawer
      await user.click(screen.getByTestId('header-sidebar-trigger'))
      const reopenedMobileSheet = await waitFor(() => {
        const sheet = document.querySelector('[data-mobile="true"]')
        expect(sheet).not.toBeNull()
        return sheet as HTMLElement
      })
      await user.click(
        within(reopenedMobileSheet).getByTestId('sidebar-quick-action-button'),
      )
      await screen.findByRole('heading', { name: 'Reports Overview' })
      await waitFor(() => {
        expect(document.querySelector('[data-mobile="true"]')).toBeNull()
      })
      mobileView.view.unmount()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
    }
  })

  test('renders AppShell sidebarSearchAction escape-hatch prop beside Search, in collapsed rail, and taking precedence over config.sidebar.quickAction', async () => {
    const user = userEvent.setup()
    const customClick = vi.fn()
    const configWithQuickAction = createBaselineShellConfig({
      sidebar: {
        quickAction: {
          label: 'Config Action',
          icon: 'sparkles',
          path: '/settings',
        },
      },
    })

    const { view } = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      configWithQuickAction,
      <button
        type="button"
        data-testid="custom-search-action"
        aria-label="Custom quick menu"
        onClick={customClick}
      >
        +
      </button>,
    )
    await screen.findByRole('heading', { name: 'Home View' })

    const searchContainer = screen.getByTestId('sidebar-command-palette')
    const searchMenu = searchContainer.querySelector(
      '[data-slot="sidebar-menu"]',
    )
    expect(searchMenu).toHaveClass('flex-row', 'items-center', 'gap-1.5')

    // Custom prop takes precedence over declarative config.sidebar.quickAction
    expect(
      screen.queryByTestId('sidebar-quick-action-button'),
    ).not.toBeInTheDocument()
    const customAction = screen.getByTestId('custom-search-action')
    expect(customAction).toBeVisible()

    await user.click(customAction)
    expect(customClick).toHaveBeenCalledTimes(1)

    // Collapsing stacks Search and custom slot vertically
    await user.click(screen.getByTestId('sidebar-footer-toggle'))
    await waitFor(() => {
      expect(document.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-state',
        'collapsed',
      )
    })
    expect(searchMenu).toHaveClass('flex-col', 'gap-2')
    expect(screen.getByTestId('custom-search-action')).toBeVisible()
    view.unmount()

    // Renders cleanly when Search button is hidden
    const hiddenSearchConfig = createBaselineShellConfig({
      header: { commandPalettePlacement: 'hidden' },
    })
    const hiddenView = renderShellWithRouter(
      '/',
      createTestServices(),
      vi.fn(),
      hiddenSearchConfig,
      <button type="button" data-testid="custom-solo-action">
        Create
      </button>,
    )
    await screen.findByRole('heading', { name: 'Home View' })
    expect(
      screen.queryByTestId('sidebar-command-palette-button'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('custom-solo-action')).toBeVisible()
    hiddenView.view.unmount()
  })
})
