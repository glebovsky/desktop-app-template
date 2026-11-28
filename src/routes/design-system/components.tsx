import { createFileRoute } from '@tanstack/react-router'

import { ComponentsGalleryPage } from '@/features/design-system/pages/components-gallery-page'

export const Route = createFileRoute('/design-system/components')({
  component: ComponentsGalleryPage,
})
