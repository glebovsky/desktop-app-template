import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from 'react'

import type { AppServices } from './services/app-services'
import { createDefaultAppServices } from './services/default-services'

const AppServicesContext = createContext<AppServices | null>(null)

interface AppProvidersProps extends PropsWithChildren {
  readonly services?: AppServices
}

export function AppProviders({ children, services }: AppProvidersProps) {
  const [defaultServices] = useState(createDefaultAppServices)
  const [queryClient] = useState(() => new QueryClient())
  const appServices = services ?? defaultServices

  useEffect(() => {
    appServices.theme.start()
  }, [appServices])

  return (
    <QueryClientProvider client={queryClient}>
      <AppServicesContext.Provider value={appServices}>
        {children}
      </AppServicesContext.Provider>
    </QueryClientProvider>
  )
}

export function useAppServices(): AppServices {
  const services = useContext(AppServicesContext)

  if (services === null) {
    throw new Error('useAppServices must be used within AppProviders')
  }

  return services
}
