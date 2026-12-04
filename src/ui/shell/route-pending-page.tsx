import { useShellLabels } from '@app/config/shell-labels-context'
import { Skeleton } from '@ui/primitives/skeleton'

import { Page } from './page-layout'

export function RoutePendingPage() {
  const labels = useShellLabels()

  return (
    <Page
      role="status"
      aria-busy="true"
      aria-label={labels.appShell.loadingPageAriaLabel}
      data-testid="route-pending"
    >
      <span className="sr-only">{labels.appShell.loadingPageAriaLabel}</span>

      <div className="grid gap-2" aria-hidden="true">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
        <div className="grid gap-3 rounded-xl border bg-card p-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="grid gap-3 rounded-xl border bg-card p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>

      <div
        className="grid gap-3 rounded-xl border bg-card p-5"
        aria-hidden="true"
      >
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </Page>
  )
}
