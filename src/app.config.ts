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
  ],
})

/**
 * Single app-owned configuration file.
 *
 * Protected by `.templatesyncignore` so downstream apps can edit identity,
 * palettes, and registered modules without conflicting with upstream template
 * updates.
 */
export const appConfig: AppConfig = {
  name: 'Desktop App',
  tagline: 'Workspace',
  storagePrefix: 'desktop-app-template',
  defaultPalette: 'default',
  palettes: [
    { id: 'default', label: 'Default' },
    { id: 'forest', label: 'Forest' },
    { id: 'dusk', label: 'Dusk' },
  ],
  modules: [homeModule, settingsModule],
}
