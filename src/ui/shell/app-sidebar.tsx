import type { AppConfig, AppModuleDefinition } from '@app/modules/define-module'
import { getNavigationGroups } from '@app/modules/registry'
import { formatHotkey } from '@app/services/hotkey-service'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@ui/primitives/sidebar'
import { CommandIcon, LayersIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { AppIcon } from './icons'
import { NavigationLink } from './navigation-link'

interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  readonly config: AppConfig
  readonly activeModuleId: string | null
  readonly activePath: string
  readonly isMacOS: boolean
  readonly isMacOSWindowChrome: boolean
  readonly onOpenCommandPalette: () => void
}

function ModuleMenuList({
  modules,
  activeModuleId,
  activePath,
}: {
  readonly modules: readonly AppModuleDefinition[]
  readonly activeModuleId: string | null
  readonly activePath: string
}) {
  return (
    <SidebarMenu>
      {modules.map((module) => (
        <SidebarMenuItem key={module.id}>
          <SidebarMenuButton
            isActive={
              module.children?.length
                ? activePath === module.path
                : activeModuleId !== null && module.id === activeModuleId
            }
            tooltip={module.label}
            render={<NavigationLink to={module.path} />}
          >
            <AppIcon id={module.icon} />
            <span>{module.label}</span>
          </SidebarMenuButton>
          {module.children?.length ? (
            <SidebarMenuSub>
              {module.children.map((child) => (
                <SidebarMenuSubItem key={child.id}>
                  <SidebarMenuSubButton
                    isActive={activePath === child.path}
                    render={<NavigationLink to={child.path} />}
                  >
                    <span>{child.label}</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          ) : null}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}

export function AppSidebar({
  config,
  activeModuleId,
  activePath,
  isMacOS,
  isMacOSWindowChrome,
  onOpenCommandPalette,
  ...props
}: AppSidebarProps) {
  const { primary, secondary } = getNavigationGroups(config)
  const commandShortcut = formatHotkey(
    { key: 'k', modifiers: ['primary'] },
    isMacOS,
  )

  return (
    <Sidebar variant="inset" data-app-chrome="" {...props}>
      <SidebarHeader
        data-macos-window-chrome={isMacOSWindowChrome ? '' : undefined}
        data-tauri-drag-region={isMacOSWindowChrome ? '' : undefined}
        data-testid="app-sidebar-header"
      >
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<NavigationLink to="/" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <LayersIcon className="size-4" aria-hidden="true" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{config.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {config.tagline}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {primary.length > 0 ? (
          <SidebarGroup>
            <SidebarGroupLabel>{config.tagline}</SidebarGroupLabel>
            <ModuleMenuList
              modules={primary}
              activeModuleId={activeModuleId}
              activePath={activePath}
            />
          </SidebarGroup>
        ) : null}

        {secondary.length > 0 ? (
          <SidebarGroup className="mt-auto">
            <SidebarGroupContent>
              <ModuleMenuList
                modules={secondary}
                activeModuleId={activeModuleId}
                activePath={activePath}
              />
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="sm"
              tooltip={`Command palette (${commandShortcut})`}
              onClick={onOpenCommandPalette}
            >
              <CommandIcon className="size-4" aria-hidden="true" />
              <span className="flex-1 text-left">Command Palette</span>
              <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {commandShortcut}
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
