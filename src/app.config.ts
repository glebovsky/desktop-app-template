import { defineAppConfig } from '@app/config/template-defaults'
import { type AppConfig, defineModule } from '@app/modules/define-module'

const homeModule = defineModule({
  id: 'home',
  label: 'Home',
  path: '/',
  icon: 'home',
  navGroup: 'primary',
  commands: [
    {
      id: 'nav.home',
      label: 'Go to Home',
      group: 'Navigation',
      keywords: ['dashboard', 'overview', 'start'],
      perform: ({ navigate }) => navigate('/'),
    },
  ],
})

const designSystemModule = defineModule({
  id: 'design-system',
  label: 'Design System',
  path: '/design-system',
  icon: 'palette',
  navGroup: 'primary',
  children: [
    {
      id: 'design-system-foundations',
      label: 'Foundations',
      path: '/design-system',
    },
    {
      id: 'design-system-components',
      label: 'Components',
      path: '/design-system/components',
    },
    {
      id: 'design-system-typography',
      label: 'Typography',
      path: '/design-system/typography',
    },
  ],
  commands: [
    {
      id: 'nav.design-system',
      label: 'Design System: Foundations',
      group: 'Navigation',
      keywords: ['tokens', 'colors', 'typography', 'theme', 'swatches'],
      perform: ({ navigate }) => navigate('/design-system'),
    },
    {
      id: 'nav.design-system-components',
      label: 'Design System: Components Gallery',
      group: 'Navigation',
      keywords: ['ui', 'showcase', 'bento', 'cards', 'primitives', 'gallery'],
      perform: ({ navigate }) => navigate('/design-system/components'),
    },
    {
      id: 'nav.design-system-typography',
      label: 'Design System: Typography & Prose',
      group: 'Navigation',
      keywords: [
        'typography',
        'prose',
        'text',
        'headings',
        'lists',
        'code',
        'table',
      ],
      perform: ({ navigate }) => navigate('/design-system/typography'),
    },
  ],
})

const settingsModule = defineModule({
  id: 'settings',
  label: 'Settings',
  path: '/settings',
  icon: 'settings',
  navGroup: 'secondary',
  commands: [
    {
      id: 'nav.settings',
      label: 'Open Settings',
      group: 'Navigation',
      shortcut: { key: ',', modifiers: ['primary'] },
      keywords: ['preferences', 'theme', 'appearance', 'palette'],
      perform: ({ navigate }) => navigate('/settings'),
    },
  ],
  shortcuts: [
    {
      id: 'shortcut.open-settings',
      label: 'Open Settings',
      group: 'Navigation',
      hotkey: { key: ',', modifiers: ['primary'] },
    },
  ],
  settingsSections: [
    {
      id: 'appearance',
      title: 'Appearance',
      description: 'Customize the color palette and light/dark mode.',
    },
    {
      id: 'ui',
      title: 'UI',
      description: 'Configure navigation layout and sidebar collapse behavior.',
    },
  ],
})

/**
 * Single app-owned configuration file.
 *
 * Protected by `.templatesyncignore` so downstream apps can edit identity,
 * palettes, and registered modules without conflicting with upstream template
 * updates. `defineAppConfig()` inherits built-in palettes and default shell
 * settings from `src/app/config/template-defaults.ts` unless overridden here.
 */
export const appConfig: AppConfig = defineAppConfig({
  name: 'Desktop App',
  tagline: 'Workspace',
  storagePrefix: 'desktop-app-template',
  // Customize the default sidebar brand mark (built-in icon ID, Lucide icon, or custom component):
  // icon: 'sparkles',
  // iconVariant: 'badge', // 'badge' (default) | 'bare' (replaces the full 32x32 badge box)
  // Inherit built-in palettes and add custom ones defined in `src/theme/tokens.css`:
  // extraPalettes: [{ id: 'ocean', label: 'Ocean' }],
  // defaultPalette: 'ocean',
  // Configure the Glass palette's ambient gradient presets (`sand`, `sea-glass`, `sunrise`, `mint`, `cobalt`):
  // defaultGlassBackdrop: 'sea-glass',
  // extraGlassBackdrops: [{ id: 'aurora', label: 'Aurora' }],
  // Override individual sidebar defaults without losing future upstream defaults:
  // sidebar: { variant: 'floating', quickAction: { label: 'New', icon: 'sparkles', path: '/new' } },
  // Localize or customize shell UI strings inline or from an app-owned JSON file:
  // labels: { commandPalette: { searchPlaceholder: 'Search...' } },
  modules: [homeModule, designSystemModule, settingsModule],
  user: {
    name: 'Alex Morgan',
    email: 'alex@example.com',
    initials: 'AM',
  },
})
