import { createFileRoute } from '@tanstack/react-router'

import { SettingsRoutePage } from '@/features/settings/pages/settings-page'

export const Route = createFileRoute('/settings')({
  component: SettingsRoutePage,
})
