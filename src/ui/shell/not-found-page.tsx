import { Button } from '@ui/primitives/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'

import { NavigationLink } from './navigation-link'

export function NotFoundPage() {
  return (
    <div
      className="flex flex-1 items-center justify-center p-6"
      data-testid="not-found-page"
    >
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Page not found</CardTitle>
          <CardDescription>
            The page you requested does not exist or may have moved.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button nativeButton={false} render={<NavigationLink to="/" />}>
            Back to Home
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
