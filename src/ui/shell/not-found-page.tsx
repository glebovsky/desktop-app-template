import { useShellLabels } from '@app/config/shell-labels-context'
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
  const labels = useShellLabels()

  return (
    <div
      className="flex flex-1 items-center justify-center p-6"
      data-testid="not-found-page"
    >
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{labels.notFound.title}</CardTitle>
          <CardDescription>{labels.notFound.description}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button nativeButton={false} render={<NavigationLink to="/" />}>
            {labels.notFound.backHome}
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
