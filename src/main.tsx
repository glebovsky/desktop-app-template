// Must stay first: it configures Zod before any schema module is evaluated.
import './app/config/zod-jitless'

import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { AppProviders } from './app/providers'
import { createDefaultAppServices } from './app/services/default-services'
import { router } from './router'
import './styles.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('The application root element is missing.')
}

const appServices = createDefaultAppServices()
appServices.theme.start()

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders services={appServices}>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
)
