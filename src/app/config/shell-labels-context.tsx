import {
  createContext,
  type PropsWithChildren,
  useContext,
  useMemo,
} from 'react'

import { appConfig } from '@/app.config'
import {
  resolveShellLabels,
  type ShellLabels,
  type ShellLabelsOverride,
} from './shell-labels'

export const ShellLabelsContext = createContext<ShellLabels | null>(null)

interface ShellLabelsProviderProps extends PropsWithChildren {
  readonly labels?: ShellLabelsOverride
}

export function ShellLabelsProvider({
  labels,
  children,
}: ShellLabelsProviderProps) {
  const resolved = useMemo(() => resolveShellLabels(labels), [labels])

  return (
    <ShellLabelsContext.Provider value={resolved}>
      {children}
    </ShellLabelsContext.Provider>
  )
}

export function useShellLabels(): ShellLabels {
  const contextLabels = useContext(ShellLabelsContext)
  return contextLabels ?? resolveShellLabels(appConfig.labels)
}
