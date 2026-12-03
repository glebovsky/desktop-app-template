// Must stay first: it configures Zod before any schema module is evaluated.
import './app/config/zod-jitless'

import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { AppProviders } from './app/providers'
import { createDefaultAppServices } from './app/services/default-services'
import { createBoundaryErrorReporter } from './app/services/log-service'
import { router } from './router'
import './styles.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('The application root element is missing.')
}

const appServices = createDefaultAppServices()
// Started before the first render so a crash during it is still recorded.
appServices.log.start()
appServices.theme.start()

// Errors caught by a route `errorComponent` never reach `ErrorBoundary`, so
// the router reports them here.
const reportRouteError = createBoundaryErrorReporter(
  appServices.log,
  'route-error-boundary',
)

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders services={appServices}>
      <RouterProvider router={router} defaultOnCatch={reportRouteError} />
    </AppProviders>
  </StrictMode>,
)
