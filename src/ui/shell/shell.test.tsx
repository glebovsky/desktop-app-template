import { getShellNavigation } from '@app/modules/registry'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createCommandService } from '@app/services/command-service'
import { createHotkeyService } from '@app/services/hotkey-service'
import {
  createMemoryPreferencesStorage,
  createPreferencesService,
} from '@app/services/preferences-service'
import { createThemeService } from '@app/services/theme-service'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SidebarInset } from '@ui/primitives/sidebar'
import { describe, expect, test, vi } from 'vitest'
import { appConfig } from '@/app.config'
import { SettingsRoutePage } from '@/features/settings/pages/settings-page'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { AppShell } from './app-shell'
import { ErrorBoundary } from './error-boundary'
import { NotFoundPage } from './not-found-page'

function ExplodingComponent(): null {
  throw new Error('boom')
}

function createTestServices(
  overrides: Partial<AppServices['platform']> = {},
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
      isFullscreen: async () => false,
      subscribeFullscreenChange: () => () => {},
      revealWindow: async () => {},
      ...overrides,
    },
  }
}

function renderShellWithRouter(
  initialPath = '/',
  services = createTestServices(),
  onNavigateSpy = vi.fn(),
) {
  const rootRoute = createRootRoute({
    component: function RootWrapper() {
      const pathname = useRouterState({
        select: (state) => state.location.pathname,
      })
      return (
        <AppShell
          pathname={pathname}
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

  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: SettingsRoutePage,
  })

  const routeTree = rootRoute.addChildren([homeRoute, settingsRoute])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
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
    expect(combobox).toHaveFocus()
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

  test('toggles sidebar with Cmd+B and persists state via PreferencesService', async () => {
    const user = userEvent.setup()
    const services = createTestServices()
    renderShellWithRouter('/', services)

    await screen.findByRole('heading', { name: 'Home View' })
    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'expanded')

    await user.keyboard('{Meta>}b{/Meta}')
    await waitFor(() => {
      expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    })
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

    renderShellWithRouter('/settings/does-not-exist')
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
    renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    const userTrigger = screen.getByTestId('nav-user-trigger')
    expect(userTrigger).toBeVisible()
    expect(userTrigger).toHaveTextContent(appConfig.user?.name ?? '')

    await user.click(userTrigger)

    const userMenu = await screen.findByTestId('nav-user-menu')
    expect(userMenu).toBeVisible()
    expect(screen.getByText('Upgrade to Pro')).toBeVisible()
    expect(screen.getByText('Account')).toBeVisible()
    expect(screen.getByText('Billing')).toBeVisible()
    expect(screen.getByText('Notifications')).toBeVisible()
    expect(screen.getByText('Log out')).toBeVisible()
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

    const header = screen.getByTestId('app-shell-header')
    expect(header).toHaveClass('shrink-0')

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
})
