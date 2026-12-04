import { useOnlineStatus } from '@app/connectivity/use-online-status'
import { useAppServices } from '@app/providers'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@ui/primitives/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import { Skeleton } from '@ui/primitives/skeleton'
import { AlertCircleIcon, RefreshCwIcon, WifiOffIcon } from 'lucide-react'

const buildManifestQueryKey = ['app', 'build-manifest'] as const

export function BuildManifestCard() {
  const { platform } = useAppServices()
  const isOnline = useOnlineStatus()
  const queryClient = useQueryClient()

  const manifestQuery = useQuery({
    queryKey: buildManifestQueryKey,
    queryFn: ({ signal }) => platform.getBuildManifest(signal),
  })

  const handleRefresh = () => {
    if (manifestQuery.isError && isOnline) {
      void manifestQuery.refetch()
      return
    }
    void queryClient.invalidateQueries({ queryKey: buildManifestQueryKey })
  }

  const isOfflinePending =
    manifestQuery.isPending && (!isOnline || manifestQuery.isPaused)

  return (
    <Card data-testid="build-manifest-card">
      <CardHeader>
        <CardTitle className="text-base">Build Manifest</CardTitle>
        <CardDescription>
          Reads <code>version.json</code> through <code>AppServices</code> and
          TanStack Query, pausing automatically while offline.
        </CardDescription>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={manifestQuery.isFetching}
            data-testid="build-manifest-refresh"
          >
            <RefreshCwIcon
              className={
                manifestQuery.isFetching ? 'size-3.5 animate-spin' : 'size-3.5'
              }
              aria-hidden="true"
            />
            <span>{manifestQuery.isFetching ? 'Refreshing' : 'Refresh'}</span>
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="grid gap-3">
        {isOfflinePending ? (
          <div
            role="status"
            data-testid="build-manifest-offline"
            className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground"
          >
            <WifiOffIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Offline. Waiting for a connection to load{' '}
              <code>version.json</code>.
            </span>
          </div>
        ) : manifestQuery.isPending ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading build manifest"
            data-testid="build-manifest-loading"
            className="grid gap-3 sm:grid-cols-3"
          >
            <div className="grid gap-1.5">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-5 w-20" />
            </div>
            <div className="grid gap-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-36" />
            </div>
            <div className="grid gap-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-40" />
            </div>
          </div>
        ) : manifestQuery.isError ? (
          <div
            role="alert"
            data-testid="build-manifest-error"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm"
          >
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {manifestQuery.error instanceof Error
                  ? manifestQuery.error.message
                  : 'Could not load build manifest.'}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={!isOnline}
              data-testid="build-manifest-retry"
            >
              Try again
            </Button>
          </div>
        ) : (
          <div className="grid gap-3" data-testid="build-manifest-loaded">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Version</dt>
                <dd
                  className="font-mono font-medium"
                  data-testid="build-manifest-version"
                >
                  {manifestQuery.data.version}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Build ID</dt>
                <dd
                  className="truncate font-mono font-medium"
                  title={manifestQuery.data.buildId}
                  data-testid="build-manifest-build-id"
                >
                  {manifestQuery.data.buildId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Built at</dt>
                <dd
                  className="truncate font-mono text-xs text-muted-foreground sm:text-sm"
                  title={manifestQuery.data.builtAt}
                  data-testid="build-manifest-built-at"
                >
                  {manifestQuery.data.builtAt}
                </dd>
              </div>
            </dl>

            {(!isOnline || manifestQuery.isPaused) && (
              <p
                role="status"
                data-testid="build-manifest-paused"
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <WifiOffIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {manifestQuery.isPaused
                    ? 'Refresh paused while offline. It will resume automatically when you reconnect.'
                    : 'Offline. Showing the last loaded manifest.'}
                </span>
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
