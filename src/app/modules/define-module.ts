import type { Hotkey } from '@app/services/hotkey-service'

export type AppIconId =
  | 'home'
  | 'settings'
  | 'palette'
  | 'layout-grid'
  | 'layers'
  | 'sparkles'
  | 'folder'
  | 'terminal'
  | 'file-text'
  | 'shield'
  | 'sliders'
  | 'command'

export type ModuleNavGroup = 'primary' | 'secondary'

export interface ModuleSubDestination {
  readonly id: string
  readonly label: string
  readonly path: string
}

export interface ModuleCommandContext {
  readonly navigate: (path: string) => void
}

export interface ModuleCommandDefinition {
  readonly id: string
  readonly label: string
  readonly group?: string
  readonly shortcut?: Hotkey
  readonly keywords?: readonly string[]
  readonly perform: (context: ModuleCommandContext) => void | Promise<void>
}

export interface ModuleShortcutDefinition {
  readonly id: string
  readonly label: string
  readonly group?: string
  readonly hotkey: Hotkey
}

export interface ModuleSettingsSection {
  readonly id: string
  readonly title: string
  readonly description: string
}

export interface AppModuleDefinition {
  readonly id: string
  readonly label: string
  readonly path: string
  readonly icon: AppIconId
  readonly navGroup: ModuleNavGroup
  readonly children?: readonly ModuleSubDestination[]
  readonly commands?: readonly ModuleCommandDefinition[]
  readonly shortcuts?: readonly ModuleShortcutDefinition[]
  readonly settingsSections?: readonly ModuleSettingsSection[]
}

export interface PaletteDefinition {
  readonly id: string
  readonly label: string
}

export interface UserProfileConfig {
  readonly name: string
  readonly email: string
  readonly avatar?: string
  readonly initials?: string
}

export interface AppConfig {
  readonly name: string
  readonly tagline: string
  readonly storagePrefix: string
  readonly defaultPalette: string
  readonly palettes: readonly PaletteDefinition[]
  readonly modules: readonly AppModuleDefinition[]
  readonly user?: UserProfileConfig
}

export function defineModule(
  definition: AppModuleDefinition,
): AppModuleDefinition {
  return Object.freeze(definition)
}
