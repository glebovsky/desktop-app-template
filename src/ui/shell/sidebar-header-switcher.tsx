import type { SidebarHeaderSwitcherConfig } from '@app/modules/define-module'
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
}

export function SidebarHeaderSwitcher({
  switcher,
}: SidebarHeaderSwitcherProps) {
  const { isMobile, state } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)
  const [selectedId, setSelectedId] = useState(
    () => switcher.defaultActiveId ?? switcher.items[0]?.id ?? '',
  )

  const activeItem =
    switcher.items.find((item) => item.id === selectedId) ?? switcher.items[0]

  if (!activeItem) return null

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  render={
                    <SidebarMenuButton
                      size="lg"
                      data-testid="sidebar-header-switcher-trigger"
                      className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                    />
                  }
                />
              }
            >
              <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <AppIcon id={activeItem.icon ?? 'layers'} className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{activeItem.name}</span>
                {activeItem.subtitle ? (
                  <span className="truncate text-xs text-muted-foreground">
                    {activeItem.subtitle}
                  </span>
                ) : null}
              </div>
              <ChevronsUpDownIcon
                className="ml-auto size-4"
                aria-hidden="true"
              />
            </TooltipTrigger>
            <TooltipContent
              side="right"
              align="center"
              hidden={state !== 'collapsed' || isMobile || menuOpen}
            >
              {activeItem.name}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            className="w-(--anchor-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="start"
            sideOffset={4}
            data-testid="sidebar-header-switcher-menu"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {switcher.label ?? 'Switch workspace'}
              </DropdownMenuLabel>
              {switcher.items.map((item) => {
                const isSelected = item.id === activeItem.id
                return (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className="gap-2 p-2"
                  >
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background">
                      <AppIcon
                        id={item.icon ?? 'layers'}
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
