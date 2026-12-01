import { createFileRoute } from '@tanstack/react-router'

import { FoundationsPage } from '@/features/design-system/pages/foundations-page'

export const Route = createFileRoute('/design-system/')({
  component: FoundationsPage,
})
