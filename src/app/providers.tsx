import type { ShellLabelsOverride } from '@app/config/shell-labels'
import { ShellLabelsProvider } from '@app/config/shell-labels-context'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from 'react'

import { appConfig } from '@/app.config'
import type { AppServices } from './services/app-services'
import { createDefaultAppServices } from './services/default-services'

const AppServicesContext = createContext<AppServices | null>(null)

interface AppProvidersProps extends PropsWithChildren {
  readonly services?: AppServices
  readonly labels?: ShellLabelsOverride
}

export function AppProviders({
  children,
  services,
  labels,
}: AppProvidersProps) {
  const [defaultServices] = useState(createDefaultAppServices)
  const [queryClient] = useState(() => new QueryClient())
  const appServices = services ?? defaultServices

  useEffect(() => {
    appServices.theme.start()
  }, [appServices])

  useEffect(() => appServices.updates.start(), [appServices])

  useEffect(() => appServices.log.start(), [appServices])

  return (
    <QueryClientProvider client={queryClient}>
      <AppServicesContext.Provider value={appServices}>
        <ShellLabelsProvider labels={labels ?? appConfig.labels}>
          {children}
        </ShellLabelsProvider>
      </AppServicesContext.Provider>
    </QueryClientProvider>
  )
}

/**
 * Like `useAppServices`, but returns `null` outside `AppProviders`. Meant for
 * last-resort UI such as `ErrorBoundary`, which must render without providers.
 */
export function useOptionalAppServices(): AppServices | null {
  return useContext(AppServicesContext)
}

export function useAppServices(): AppServices {
  const services = useContext(AppServicesContext)

  if (services === null) {
    throw new Error('useAppServices must be used within AppProviders')
  }

  return services
}
