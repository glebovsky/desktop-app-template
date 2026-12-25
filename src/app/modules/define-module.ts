import type { ShellLabels } from '@app/config/shell-labels'
import type { Hotkey } from '@app/services/hotkey-service'
import type { ComponentType, SVGProps } from 'react'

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
  | 'users'

/** Props the shell passes to an icon component. */
export type AppIconProps = Pick<
  SVGProps<SVGSVGElement>,
  'className' | 'aria-hidden'
>

/** A built-in icon ID, or a component such as a lucide icon or an app's own SVG. */
export type ShellIcon = AppIconId | ComponentType<AppIconProps>

export type AppIconVariant = 'badge' | 'bare'

export type ModuleNavGroup = 'primary' | 'secondary' | 'none'

export type ModuleSubmenuBehavior = 'link' | 'toggle'

export type ModuleSubDestinationIndicator = 'active'

export interface ModuleSubDestination {
  readonly id: string
  readonly label: string
  readonly path: string
  readonly disabled?: boolean
  readonly indicator?: ModuleSubDestinationIndicator
  readonly indicatorLabel?: string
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
  readonly icon: ShellIcon
  readonly navGroup: ModuleNavGroup
  readonly group?: string
  readonly children?: readonly ModuleSubDestination[]
  readonly submenuBehavior?: ModuleSubmenuBehavior
  readonly commands?: readonly ModuleCommandDefinition[]
  readonly shortcuts?: readonly ModuleShortcutDefinition[]
  readonly settingsSections?: readonly ModuleSettingsSection[]
}

export interface PaletteDefinition {
  readonly id: string
  readonly label: string
}

export interface GlassBackdropDefinition {
  readonly id: string
  readonly label: string
}

export interface UserMenuAction {
  readonly id: string
  readonly label: string
  readonly icon?: ShellIcon
  readonly onSelect: () => void | Promise<void>
}

export interface UserProfileConfig {
  readonly name: string
  readonly email: string
  readonly avatar?: string
  readonly initials?: string
  readonly menuItems?: readonly UserMenuAction[]
  readonly onLogout?: () => void | Promise<void>
}

export type SidebarVariant = 'sidebar' | 'inset' | 'floating'

export type SidebarCollapsible = 'icon' | 'offcanvas'

export interface SidebarSwitcherItem {
  readonly id: string
  readonly name: string
  readonly subtitle?: string
  readonly icon?: ShellIcon
  readonly path?: string
  readonly commandId?: string
}

export interface SidebarHeaderSwitcherConfig {
  readonly label?: string
  readonly items: readonly SidebarSwitcherItem[]
  readonly defaultActiveId?: string
  readonly onSelect?: (
    item: SidebarSwitcherItem,
    context: ModuleCommandContext,
  ) => void | Promise<void>
}

export interface SidebarQuickAction {
  readonly label: string
  readonly icon: ShellIcon
  readonly path?: string
  readonly commandId?: string
  readonly onSelect?: (context: ModuleCommandContext) => void | Promise<void>
  readonly shortcut?: Hotkey
  readonly ariaLabel?: string
}

export interface SidebarFooterAction {
  readonly id: string
  readonly label: string
  readonly icon: ShellIcon
  readonly path?: string
  readonly commandId?: string
}

export interface SidebarFooterConfig {
  readonly showUser?: boolean
  readonly showSettings?: boolean
  readonly showSidebarToggle?: boolean
  readonly actions?: readonly SidebarFooterAction[]
}

export interface SidebarNavGroupConfig {
  readonly id: string
  readonly label?: string
}

export interface SidebarConfig {
  readonly variant?: SidebarVariant
  readonly collapsible?: SidebarCollapsible
  readonly groups?: readonly SidebarNavGroupConfig[]
  readonly headerSwitcher?: SidebarHeaderSwitcherConfig
  readonly quickAction?: SidebarQuickAction
  readonly footer?: SidebarFooterConfig
}

export type CommandPalettePlacement = 'sidebar' | 'header' | 'hidden'

export interface ShellHeaderConfig {
  readonly showBreadcrumbs?: boolean
  readonly commandPalettePlacement?: CommandPalettePlacement
  /**
   * @deprecated Use `commandPalettePlacement` (`'sidebar' | 'header' | 'hidden'`).
   * `false` resolves to `'hidden'`.
   */
  readonly showCommandPaletteButton?: boolean
}

export interface ResolvedHeaderConfig {
  readonly showBreadcrumbs: boolean
  readonly commandPalettePlacement: CommandPalettePlacement
}

const DEFAULT_HEADER_CONFIG: ResolvedHeaderConfig = Object.freeze({
  showBreadcrumbs: false,
  commandPalettePlacement: 'sidebar',
})

export function resolveHeaderConfig(
  header?: ShellHeaderConfig,
): ResolvedHeaderConfig {
  return {
    showBreadcrumbs:
      header?.showBreadcrumbs ?? DEFAULT_HEADER_CONFIG.showBreadcrumbs,
    commandPalettePlacement:
      header?.commandPalettePlacement ??
      (header?.showCommandPaletteButton === false
        ? 'hidden'
        : DEFAULT_HEADER_CONFIG.commandPalettePlacement),
  }
}

export interface ResolvedSidebarStyle {
  readonly variant: SidebarVariant
  readonly collapsible: SidebarCollapsible
}

const DEFAULT_SIDEBAR_STYLE: ResolvedSidebarStyle = Object.freeze({
  variant: 'inset',
  collapsible: 'icon',
})

export function resolveSidebarStyle(
  sidebar?: SidebarConfig,
): ResolvedSidebarStyle {
  return {
    variant: sidebar?.variant ?? DEFAULT_SIDEBAR_STYLE.variant,
    collapsible: sidebar?.collapsible ?? DEFAULT_SIDEBAR_STYLE.collapsible,
  }
}

export interface AppConfig {
  readonly name: string
  readonly tagline: string
  readonly storagePrefix: string
  readonly icon?: ShellIcon
  readonly iconVariant?: AppIconVariant
  readonly defaultPalette: string
  readonly palettes: readonly PaletteDefinition[]
  readonly defaultGlassBackdrop?: string
  readonly glassBackdrops?: readonly GlassBackdropDefinition[]
  readonly sidebar?: SidebarConfig
  readonly header?: ShellHeaderConfig
  readonly labels?: ShellLabels
  readonly modules: readonly AppModuleDefinition[]
  readonly user?: UserProfileConfig
}

export function defineModule(
  definition: AppModuleDefinition,
): AppModuleDefinition {
  return Object.freeze(definition)
}
