import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  SidebarCollapsible,
  SidebarHeaderSwitcherConfig,
  SidebarSwitcherItem,
} from '@app/modules/define-module'
import { sidebarSwitcherPreference } from '@app/preferences/shell-preferences'
import { usePreference } from '@app/preferences/use-preference'
import { useAppServices } from '@app/providers'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@ui/primitives/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@ui/primitives/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { useState } from 'react'

import { AppIcon } from './icons'

interface SidebarHeaderSwitcherProps {
  readonly switcher: SidebarHeaderSwitcherConfig
  readonly collapsible: SidebarCollapsible
  readonly onNavigate?: (path: string) => void
}

export function SidebarHeaderSwitcher({
  switcher,
  collapsible,
  onNavigate,
}: SidebarHeaderSwitcherProps) {
  const labels = useShellLabels()
  const { commands } = useAppServices()
  const { isMobile, setOpenMobile, state } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)
  const [switcherState, setSwitcherState] = usePreference(
    sidebarSwitcherPreference,
  )

  const activeItem =
    (switcherState.activeId
      ? switcher.items.find((item) => item.id === switcherState.activeId)
      : undefined) ??
    (switcher.defaultActiveId
      ? switcher.items.find((item) => item.id === switcher.defaultActiveId)
      : undefined) ??
    switcher.items[0]

  if (!activeItem) return null

  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  const handleSelect = (item: SidebarSwitcherItem) => {
    setSwitcherState({ activeId: item.id })
    if (isMobile) {
      setOpenMobile(false)
    }
    if (item.path) {
      onNavigate?.(item.path)
    }
    if (item.commandId) {
      void commands.execute(item.commandId)
    }
    if (switcher.onSelect) {
      void switcher.onSelect(item, {
        navigate: (path) => onNavigate?.(path),
      })
    }
  }

  const triggerButton = (
    <SidebarMenuButton
      size="lg"
      data-testid="sidebar-header-switcher-trigger"
      className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
    />
  )

  const triggerContent = (
    <>
      <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <AppIcon icon={activeItem.icon ?? 'layers'} className="size-4" />
      </div>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{activeItem.name}</span>
        {activeItem.subtitle ? (
          <span className="truncate text-xs text-muted-foreground">
            {activeItem.subtitle}
          </span>
        ) : null}
      </div>
      <ChevronsUpDownIcon className="ml-auto size-4" aria-hidden="true" />
    </>
  )

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          {isIconCollapsed ? (
            <Tooltip>
              <TooltipTrigger
                render={<DropdownMenuTrigger render={triggerButton} />}
              >
                {triggerContent}
              </TooltipTrigger>
              <TooltipContent side="right" align="center" hidden={menuOpen}>
                {activeItem.name}
              </TooltipContent>
            </Tooltip>
          ) : (
            <DropdownMenuTrigger render={triggerButton}>
              {triggerContent}
            </DropdownMenuTrigger>
          )}
          <DropdownMenuContent
            className="w-(--anchor-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="start"
            sideOffset={4}
            data-testid="sidebar-header-switcher-menu"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {switcher.label ?? labels.sidebarHeaderSwitcher.menuLabel}
              </DropdownMenuLabel>
              {switcher.items.map((item) => {
                const isSelected = item.id === activeItem.id
                return (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => handleSelect(item)}
                    className="gap-2 p-2"
                  >
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background">
                      <AppIcon
                        icon={item.icon ?? 'layers'}
                        className="size-3.5"
                      />
                    </div>
                    <div className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate font-medium">{item.name}</span>
                      {item.subtitle ? (
                        <span className="truncate text-xs text-muted-foreground">
                          {item.subtitle}
                        </span>
                      ) : null}
                    </div>
                    {isSelected ? (
                      <CheckIcon
                        className="ml-auto size-4 text-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
