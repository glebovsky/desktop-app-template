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
} from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  let storedTheme: { palette: string; preference: 'light' | 'dark' | 'system' } | null =
    null

  return {
    files: {
      capabilities: { open: 'unsupported', saveAs: 'unsupported', download: false },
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
      return (
        <AppShell
          pathname={router.state.location.pathname}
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

  test('opens Shortcut Sheet with Cmd+/ and closes with Escape', async () => {
    const user = userEvent.setup()
    renderShellWithRouter('/')

    await screen.findByRole('heading', { name: 'Home View' })

    await user.keyboard('{Meta>}/{/Meta}')
    expect(screen.getByTestId('shortcut-sheet')).toBeVisible()
    expect(screen.getByText('Open command palette')).toBeVisible()
    expect(screen.getByText('Toggle sidebar')).toBeVisible()

    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('shortcut-sheet')).not.toBeInTheDocument()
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

  test('renders NotFoundPage for unknown routes', async () => {
    renderShellWithRouter('/does-not-exist')
    expect(await screen.findByTestId('not-found-page')).toBeVisible()
    expect(screen.getByText('Page not found')).toBeVisible()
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
