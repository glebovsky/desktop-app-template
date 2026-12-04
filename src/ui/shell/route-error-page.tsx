import { useShellLabels } from '@app/config/shell-labels-context'
import { type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { Button } from '@ui/primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }
  return fallback
}

/**
 * Default route-level error UI rendered inside `AppShell` so the sidebar and
 * command palette stay usable when a route throws.
 *
 * Route errors caught by TanStack Router's `CatchBoundary` are reported once by
 * `RouterProvider`'s `defaultOnCatch` in `src/main.tsx`, so this component does
 * not log the error again.
 */
export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const labels = useShellLabels()
  const router = useRouter()
  const message = getErrorMessage(error, labels.errorBoundary.unknownError)

  const handleRetry = () => {
    void Promise.resolve(router.invalidate()).finally(() => {
      reset()
    })
  }

  return (
    <div
      className="flex flex-1 items-center justify-center p-6"
      role="alert"
      data-testid="route-error-page"
    >
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{labels.errorBoundary.title}</CardTitle>
          <CardDescription>{labels.errorBoundary.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
            {message}
          </p>
        </CardContent>
        <CardFooter>
          <Button type="button" onClick={handleRetry}>
            {labels.errorBoundary.retry}
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
