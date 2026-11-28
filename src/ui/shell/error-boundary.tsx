import { Button } from '@ui/primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  readonly children: ReactNode
  readonly onReset?: () => void
}

interface ErrorBoundaryState {
  readonly error: Error | null
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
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
      return (
        <div
          className="flex min-h-svh items-center justify-center p-6"
          role="alert"
          data-testid="error-boundary"
        >
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Something went wrong</CardTitle>
              <CardDescription>
                An unexpected error interrupted this view. You can reset the
                view to recover.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
                {this.state.error.message || 'Unknown error'}
              </p>
            </CardContent>
            <CardFooter>
              <Button onClick={this.handleReset}>Try again</Button>
            </CardFooter>
          </Card>
        </div>
      )
    }

    return this.props.children
  }
}
