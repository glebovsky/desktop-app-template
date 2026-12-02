import { resolveShellLabels, type ShellLabels } from '@app/config/shell-labels'
import { ShellLabelsContext } from '@app/config/shell-labels-context'
import { useOptionalAppServices } from '@app/providers'
import { createBoundaryErrorReporter } from '@app/services/log-service'
import { Button } from '@ui/primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import {
  Component,
  type ContextType,
  type ErrorInfo,
  type ReactNode,
  useMemo,
} from 'react'

import { appConfig } from '@/app.config'

interface ErrorBoundaryProps {
  readonly children: ReactNode
  readonly onReset?: () => void
  readonly labels?: Partial<ShellLabels['errorBoundary']>
}

interface ErrorBoundaryViewProps extends ErrorBoundaryProps {
  readonly onError?: (error: Error, info: ErrorInfo) => void
}

interface ErrorBoundaryState {
  readonly error: Error | null
}

class ErrorBoundaryView extends Component<
  ErrorBoundaryViewProps,
  ErrorBoundaryState
> {
  static override contextType = ShellLabelsContext
  declare context: ContextType<typeof ShellLabelsContext>

  override state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info)
  }

  private handleReset = () => {
    this.setState({ error: null })
    this.props.onReset?.()
  }

  override render() {
    if (this.state.error !== null) {
      const baseLabels =
        this.context?.errorBoundary ??
        resolveShellLabels(appConfig.labels).errorBoundary
      const labels = this.props.labels
        ? {
            title: this.props.labels.title ?? baseLabels.title,
            description:
              this.props.labels.description ?? baseLabels.description,
            unknownError:
              this.props.labels.unknownError ?? baseLabels.unknownError,
            retry: this.props.labels.retry ?? baseLabels.retry,
          }
        : baseLabels

      return (
        <div
          className="flex min-h-svh items-center justify-center p-6"
          role="alert"
          data-testid="error-boundary"
        >
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{labels.title}</CardTitle>
              <CardDescription>{labels.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
                {this.state.error.message || labels.unknownError}
              </p>
            </CardContent>
            <CardFooter>
              <Button onClick={this.handleReset}>{labels.retry}</Button>
            </CardFooter>
          </Card>
        </div>
      )
    }

    return this.props.children
  }
}

/**
 * Shows the fallback card for a render error and reports the error, with its
 * component stack, to `AppServices.log`. Outside `AppProviders` it still
 * renders the fallback; there is then no log service to report to.
 */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  const log = useOptionalAppServices()?.log
  const reportError = useMemo(
    () =>
      log ? createBoundaryErrorReporter(log, 'error-boundary') : undefined,
    [log],
  )

  return <ErrorBoundaryView {...props} onError={reportError} />
}
