import { createRouter } from '@tanstack/react-router'
import { NotFoundPage } from '@ui/shell/not-found-page'

import { routeTree } from './routeTree.gen'

export const router = createRouter({
  routeTree,
  defaultNotFoundComponent: NotFoundPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
