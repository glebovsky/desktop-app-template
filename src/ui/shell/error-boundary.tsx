import { resolveShellLabels, type ShellLabels } from '@app/config/shell-labels'
import { ShellLabelsContext } from '@app/config/shell-labels-context'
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
} from 'react'

import { appConfig } from '@/app.config'

interface ErrorBoundaryProps {
  readonly children: ReactNode
  readonly onReset?: () => void
  readonly labels?: Partial<ShellLabels['errorBoundary']>
}

interface ErrorBoundaryState {
  readonly error: Error | null
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  static override contextType = ShellLabelsContext
  declare context: ContextType<typeof ShellLabelsContext>

  override state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally handled by boundary UI; avoid leaking sensitive details.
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
