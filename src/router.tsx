import { createRouter } from '@tanstack/react-router'
import { APP_SHELL_MAIN_SCROLL_RESTORATION_ID } from '@ui/shell/app-shell'
import { INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID } from '@ui/shell/inner-sidebar-layout'
import { NotFoundPage } from '@ui/shell/not-found-page'
import { RouteErrorPage } from '@ui/shell/route-error-page'
import { RoutePendingPage } from '@ui/shell/route-pending-page'

import { routeTree } from './routeTree.gen'

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultPreloadDelay: 50,
  defaultPreloadStaleTime: 30_000,
  scrollRestoration: true,
  scrollToTopSelectors: [
    `[data-scroll-restoration-id="${APP_SHELL_MAIN_SCROLL_RESTORATION_ID}"]`,
    `[data-scroll-restoration-id="${INNER_SIDEBAR_CONTENT_SCROLL_RESTORATION_ID}"]`,
  ],
  defaultPendingComponent: RoutePendingPage,
  defaultPendingMs: 250,
  defaultPendingMinMs: 200,
  defaultErrorComponent: RouteErrorPage,
  defaultNotFoundComponent: NotFoundPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
