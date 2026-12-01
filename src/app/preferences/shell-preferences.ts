import { definePreference } from '@app/services/preferences-service'
import { z } from 'zod'

export const sidebarPreference = definePreference({
  namespace: 'shell.sidebar',
  version: 1,
  schema: z.object({
    open: z.boolean(),
  }),
  defaultValue: { open: true },
})

export const sidebarPreviewPreference = definePreference({
  namespace: 'shell.sidebar.preview',
  version: 1,
  schema: z.object({
    variant: z.enum(['sidebar', 'inset', 'floating']).optional(),
    collapsible: z.enum(['icon', 'offcanvas']).optional(),
  }),
  defaultValue: {},
})
