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
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppShell } from '@ui/shell/app-shell'
import { describe, expect, test } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { ComponentsGalleryPage } from './pages/components-gallery-page'
import { FoundationsPage } from './pages/foundations-page'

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
      isFullscreen: async () => false,
      subscribeFullscreenChange: () => () => {},
      revealWindow: async () => {},
    },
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

  const routeTree = rootRoute.addChildren([
    homeRoute,
    foundationsRoute,
    componentsRoute,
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

    await user.click(screen.getByRole('button', { name: 'Forest' }))
    expect(services.theme.getSnapshot().palette).toBe('forest')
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
    await user.click(screen.getByRole('button', { name: 'Skeleton' }))
    expect(screen.getByTestId('gallery-skeleton-preview')).toBeVisible()

    // Open AlertDialog from Empty State card
    await user.click(screen.getByRole('button', { name: 'Create Snapshot' }))
    expect(await screen.findByText('Create local snapshot?')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // Trigger Command Palette and Shortcut Sheet directly from the preview bar
    const previewBar = screen.getByTestId('theme-preview-bar')
    await user.click(within(previewBar).getByRole('button', { name: /Palette/i }))
    expect(screen.getByTestId('command-palette')).toBeVisible()
    await user.keyboard('{Escape}')

    await user.click(within(previewBar).getByRole('button', { name: /Shortcuts/i }))
    expect(screen.getByTestId('shortcut-sheet')).toBeVisible()
  })
})
