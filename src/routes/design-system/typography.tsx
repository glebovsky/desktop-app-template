import { createFileRoute } from '@tanstack/react-router'

import { TypographyPage } from '@/features/design-system/pages/typography-page'

export const Route = createFileRoute('/design-system/typography')({
  component: TypographyPage,
})
