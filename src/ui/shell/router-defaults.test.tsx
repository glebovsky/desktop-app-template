import { ShellLabelsProvider } from '@app/config/shell-labels-context'
import { defineAppConfig } from '@app/config/template-defaults'
import type { AppConfig } from '@app/modules/define-module'
import { AppProviders } from '@app/providers'
import { createActivityService } from '@app/services/activity-service'
import type { AppServices } from '@app/services/app-services'
import { createClipboardService } from '@app/services/clipboard-service'
import { createNoopCloseGuardService } from '@app/services/close-guard-service'
import { createCommandService } from '@app/services/command-service'
import { createNoopConnectivityService } from '@app/services/connectivity-service'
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
import { createNoopUpdateService } from '@app/services/update-service'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'

import { appConfig } from '@/app.config'
import { createNativeBrowserHotkeySource } from '@/platform/browser/native-browser-hotkey-source'
import { router as appRouter } from '@/router'
import { APP_SHELL_MAIN_SCROLL_RESTORATION_ID, AppShell } from './app-shell'
import { ErrorBoundary } from './error-boundary'
import { INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID } from './inner-sidebar-layout'
import { NotFoundPage } from './not-found-page'
import { RouteErrorPage } from './route-error-page'
import { RoutePendingPage } from './route-pending-page'

function createTestServices(
  log: LogService = createNoopLogService(),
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
    preferences: createPreferencesService(storage, 'test.router-defaults'),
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
    log,
    closeGuard: createNoopCloseGuardService(),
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

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('router defaults', () => {
  test('configures preload, scroll restoration, pending, error, and not-found defaults on app router', () => {
    expect(appRouter.options.defaultPreload).toBe('intent')
    expect(appRouter.options.defaultPreloadDelay).toBe(50)
    expect(appRouter.options.defaultPreloadStaleTime).toBe(30_000)
    expect(appRouter.options.scrollRestoration).toBe(true)
    expect(appRouter.options.scrollToTopSelectors).toEqual([
      `[data-scroll-restoration-id="${APP_SHELL_MAIN_SCROLL_RESTORATION_ID}"]`,
      `[data-scroll-restoration-id="${INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID}"]`,
    ])
    expect(appRouter.options.defaultPendingComponent).toBe(RoutePendingPage)
    expect(appRouter.options.defaultPendingMs).toBe(250)
    expect(appRouter.options.defaultPendingMinMs).toBe(200)
    expect(appRouter.options.defaultErrorComponent).toBe(RouteErrorPage)
    expect(appRouter.options.defaultNotFoundComponent).toBe(NotFoundPage)
  })
})

describe('RoutePendingPage', () => {
  test('renders Page layout with Skeleton placeholders and accessible status semantics', () => {
    render(<RoutePendingPage />)

    const pending = screen.getByTestId('route-pending')
    expect(pending).toHaveAttribute('role', 'status')
    expect(pending).toHaveAttribute('aria-busy', 'true')
    expect(pending).toHaveAttribute('aria-label', 'Loading page')
    expect(
      pending.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(3)
  })

  test('renders localized loading label from ShellLabelsProvider', () => {
    render(
      <ShellLabelsProvider
        labels={{ appShell: { loadingPageAriaLabel: 'Загрузка страницы' } }}
      >
        <RoutePendingPage />
      </ShellLabelsProvider>,
    )

    const pending = screen.getByTestId('route-pending')
    expect(pending).toHaveAttribute('aria-label', 'Загрузка страницы')
    expect(screen.getByText('Загрузка страницы')).toBeInTheDocument()
  })

  test('shows pending UI for slow routes without flashing it for fast routes', async () => {
    const slowDeferred = createDeferred<string>()

    const rootRoute = createRootRoute({
      component: function Root() {
        const pathname = useRouterState({
          select: (state) => state.location.pathname,
        })
        return (
          <AppShell
            pathname={pathname}
            onNavigate={(path) => void router.navigate({ to: path })}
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

    const fastRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/settings',
      loader: async () => 'fast',
      component: () => <h1>Fast Settings</h1>,
    })

    const slowRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/design-system',
      loader: () => slowDeferred.promise,
      component: () => <h1>Slow Foundations</h1>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([homeRoute, fastRoute, slowRoute]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
      defaultPendingComponent: RoutePendingPage,
      defaultPendingMs: 40,
      defaultPendingMinMs: 0,
      defaultErrorComponent: RouteErrorPage,
      defaultNotFoundComponent: NotFoundPage,
    })

    render(
      <AppProviders services={createTestServices()}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await screen.findByRole('heading', { name: 'Home View' })

    // Fast route never shows RoutePendingPage
    await router.navigate({ to: '/settings' })
    await screen.findByRole('heading', { name: 'Fast Settings' })
    expect(screen.queryByTestId('route-pending')).not.toBeInTheDocument()

    // Slow route displays RoutePendingPage after defaultPendingMs inside the shell
    const slowNav = router.navigate({ to: '/design-system' })
    expect(await screen.findByTestId('route-pending')).toBeVisible()
    expect(screen.getByTestId('app-shell')).toBeVisible()

    slowDeferred.resolve('loaded')
    await slowNav
    await screen.findByRole('heading', { name: 'Slow Foundations' })
    expect(screen.queryByTestId('route-pending')).not.toBeInTheDocument()
  })
})

describe('RouteErrorPage', () => {
  test('renders inside AppShell when a route throws, keeps sidebar working, retries via router.invalidate(), and logs once', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const user = userEvent.setup()
      const { log, entries } = createRecordingLogService()
      let shouldThrowRender = true
      let shouldThrowLoader = true

      const rootRoute = createRootRoute({
        component: function Root() {
          const pathname = useRouterState({
            select: (state) => state.location.pathname,
          })
          return (
            <ErrorBoundary>
              <AppShell
                pathname={pathname}
                onNavigate={(path) => void router.navigate({ to: path })}
              >
                <Outlet />
              </AppShell>
            </ErrorBoundary>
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
        component: function FlakySettings() {
          if (shouldThrowRender) {
            throw new Error('settings render exploded')
          }
          return <h1>Recovered Settings</h1>
        },
      })

      const designSystemRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/design-system',
        loader: async () => {
          if (shouldThrowLoader) {
            throw new Error('foundations loader failed')
          }
          return 'ok'
        },
        component: () => <h1>Recovered Foundations</h1>,
      })

      const router = createRouter({
        routeTree: rootRoute.addChildren([
          homeRoute,
          settingsRoute,
          designSystemRoute,
        ]),
        history: createMemoryHistory({ initialEntries: ['/settings'] }),
        defaultErrorComponent: RouteErrorPage,
        defaultNotFoundComponent: NotFoundPage,
      })
      const invalidateSpy = vi.spyOn(router, 'invalidate')

      render(
        <AppProviders services={createTestServices(log)}>
          <RouterProvider
            router={router}
            defaultOnCatch={createBoundaryErrorReporter(
              log,
              'route-error-boundary',
            )}
          />
        </AppProviders>,
      )

      // Route error renders inside AppShell (not root ErrorBoundary)
      expect(await screen.findByTestId('route-error-page')).toBeVisible()
      expect(screen.queryByTestId('error-boundary')).not.toBeInTheDocument()
      expect(screen.getByTestId('app-shell')).toBeVisible()
      expect(screen.getByText('Something went wrong')).toBeVisible()
      expect(screen.getByText('settings render exploded')).toBeVisible()
      expect(entries).toHaveLength(1)
      expect(entries[0]).toMatchObject({
        level: 'error',
        message: 'settings render exploded',
        context: { source: 'route-error-boundary' },
      })

      // Sidebar still navigates cleanly while the error card is displayed
      await user.click(screen.getByRole('link', { name: 'Home' }))
      await screen.findByRole('heading', { name: 'Home View' })
      expect(screen.queryByTestId('route-error-page')).not.toBeInTheDocument()

      // Navigate back to broken render route and recover via Try again
      await user.click(screen.getByRole('link', { name: 'Settings' }))
      expect(await screen.findByTestId('route-error-page')).toBeVisible()
      shouldThrowRender = false
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      expect(invalidateSpy).toHaveBeenCalled()
      await screen.findByRole('heading', { name: 'Recovered Settings' })
      expect(screen.queryByTestId('route-error-page')).not.toBeInTheDocument()

      // Loader errors also render RouteErrorPage inside the shell and recover via Try again
      await user.click(screen.getByRole('link', { name: 'Foundations' }))
      expect(await screen.findByTestId('route-error-page')).toBeVisible()
      expect(screen.getByText('foundations loader failed')).toBeVisible()
      shouldThrowLoader = false
      await user.click(screen.getByRole('button', { name: 'Try again' }))
      await screen.findByRole('heading', { name: 'Recovered Foundations' })
    } finally {
      consoleError.mockRestore()
      consoleWarn.mockRestore()
    }
  })

  test('reuses localized errorBoundary strings and unknownError fallback when error has no message', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const localizedConfig: AppConfig = defineAppConfig({
        name: 'База',
        tagline: 'Разделы',
        storagePrefix: 'localized-error-test',
        labels: {
          errorBoundary: {
            title: 'Ошибка раздела',
            description: 'Не удалось показать страницу.',
            unknownError: 'Неизвестная ошибка',
            retry: 'Повторить',
          },
        },
        modules: appConfig.modules,
      })

      const rootRoute = createRootRoute({
        component: () => (
          <AppShell pathname="/" config={localizedConfig}>
            <Outlet />
          </AppShell>
        ),
      })

      const emptyErrorRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/',
        component: () => {
          throw new Error('')
        },
      })

      const router = createRouter({
        routeTree: rootRoute.addChildren([emptyErrorRoute]),
        history: createMemoryHistory({ initialEntries: ['/'] }),
        defaultErrorComponent: RouteErrorPage,
      })

      render(
        <AppProviders services={createTestServices()}>
          <RouterProvider router={router} />
        </AppProviders>,
      )

      expect(await screen.findByTestId('route-error-page')).toBeVisible()
      expect(screen.getByText('Ошибка раздела')).toBeVisible()
      expect(screen.getByText('Не удалось показать страницу.')).toBeVisible()
      expect(screen.getByText('Неизвестная ошибка')).toBeVisible()
      expect(screen.getByRole('button', { name: 'Повторить' })).toBeVisible()
    } finally {
      consoleError.mockRestore()
      consoleWarn.mockRestore()
    }
  })
})

describe('AppShell navigation polish (focus, announcer, title, scroll restoration)', () => {
  test('updates document.title, focuses h1 or main, and announces route changes in a live region', async () => {
    const rootRoute = createRootRoute({
      component: function Root() {
        const pathname = useRouterState({
          select: (state) => state.location.pathname,
        })
        return (
          <AppShell
            pathname={pathname}
            onNavigate={(path) => void router.navigate({ to: path })}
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
      component: () => <h1>Settings View</h1>,
    })

    const componentsRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: '/design-system/components',
      component: () => <h1>Components View</h1>,
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([
        homeRoute,
        settingsRoute,
        componentsRoute,
      ]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
      scrollRestoration: true,
      scrollToTopSelectors: [
        `[data-scroll-restoration-id="${APP_SHELL_MAIN_SCROLL_RESTORATION_ID}"]`,
      ],
      defaultNotFoundComponent: NotFoundPage,
    })

    render(
      <AppProviders services={createTestServices()}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await screen.findByRole('heading', { name: 'Home View' })
    expect(document.title).toBe('Home — Desktop App')
    const announcer = screen.getByTestId('route-announcer')
    expect(announcer).toHaveAttribute('role', 'status')
    expect(announcer).toHaveAttribute('aria-live', 'polite')
    expect(announcer).toBeEmptyDOMElement()

    // Navigating to Settings focuses its h1, updates document.title, and announces it
    await router.navigate({ to: '/settings' })
    const settingsHeading = await screen.findByRole('heading', {
      name: 'Settings View',
    })
    await waitFor(() => {
      expect(settingsHeading).toHaveFocus()
    })
    expect(settingsHeading).toHaveAttribute('tabindex', '-1')
    expect(document.title).toBe('Settings — Desktop App')
    expect(announcer).toHaveTextContent('Navigated to Settings')

    // Nested module route includes module + child label in title and announcement
    await router.navigate({ to: '/design-system/components' })
    const componentsHeading = await screen.findByRole('heading', {
      name: 'Components View',
    })
    await waitFor(() => {
      expect(componentsHeading).toHaveFocus()
    })
    expect(document.title).toBe('Design System / Components — Desktop App')
    expect(announcer).toHaveTextContent(
      'Navigated to Design System / Components',
    )

    // Route without an h1 (NotFoundPage) falls back to focusing <main>
    await router.navigate({ href: '/unknown-route' })
    await screen.findByTestId('not-found-page')
    const main = screen.getByTestId('app-shell-main')
    await waitFor(() => {
      expect(main).toHaveFocus()
    })
    expect(document.title).toBe('Not Found — Desktop App')
    expect(announcer).toHaveTextContent('Navigated to Not Found')
  })

  test('restores <main> scroll position on back navigation and keeps hash target scrolling working', async () => {
    const scrollIntoViewSpy = vi.fn()

    const rootRoute = createRootRoute({
      component: function Root() {
        const pathname = useRouterState({
          select: (state) => state.location.pathname,
        })
        return (
          <AppShell
            pathname={pathname}
            onNavigate={(path) => void router.navigate({ to: path })}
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
      component: () => (
        <div>
          <h1>Settings View</h1>
          <section id="security-section">Security Section</section>
        </div>
      ),
    })

    const router = createRouter({
      routeTree: rootRoute.addChildren([homeRoute, settingsRoute]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
      scrollRestoration: true,
      scrollToTopSelectors: [
        `[data-scroll-restoration-id="${APP_SHELL_MAIN_SCROLL_RESTORATION_ID}"]`,
      ],
    })

    render(
      <AppProviders services={createTestServices()}>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await screen.findByRole('heading', { name: 'Home View' })
    const main = screen.getByTestId('app-shell-main')

    // Scroll <main> on Home and notify TanStack Router's capture scroll listener
    main.scrollTop = 320
    fireEvent.scroll(main)
    expect(main.scrollTop).toBe(320)

    // Forward navigation resets <main> to top
    await router.navigate({ to: '/settings' })
    await screen.findByRole('heading', { name: 'Settings View' })
    await waitFor(() => {
      expect(main.scrollTop).toBe(0)
    })

    // Back navigation restores <main> scrollTop to 320
    router.history.back()
    await screen.findByRole('heading', { name: 'Home View' })
    await waitFor(() => {
      expect(main.scrollTop).toBe(320)
    })

    // Hash link navigation scrolls the hash target into view
    const originalScrollIntoView = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoViewSpy
    try {
      await router.navigate({ to: '/settings', hash: 'security-section' })
      await screen.findByRole('heading', { name: 'Settings View' })
      await waitFor(() => {
        expect(scrollIntoViewSpy).toHaveBeenCalled()
      })
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView
    }
  })
})
