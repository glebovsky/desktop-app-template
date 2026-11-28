import {
  createRootRoute,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { AppShell } from '@ui/shell/app-shell'
import { ErrorBoundary } from '@ui/shell/error-boundary'
import { useCallback } from 'react'

export const Route = createRootRoute({
  component: RootRoute,
})

function RootRoute() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const navigate = useNavigate()

  const handleNavigate = useCallback(
    (path: string) => {
      void navigate({ to: path })
    },
    [navigate],
  )

  return (
    <ErrorBoundary>
      <AppShell pathname={pathname} onNavigate={handleNavigate}>
        <Outlet />
      </AppShell>
    </ErrorBoundary>
  )
}
