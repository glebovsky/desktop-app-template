import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  SidebarCollapsible,
  UserProfileConfig,
} from '@app/modules/define-module'
import { Avatar, AvatarFallback, AvatarImage } from '@ui/primitives/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@ui/primitives/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@ui/primitives/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import {
  BadgeCheckIcon,
  BellIcon,
  ChevronsUpDownIcon,
  CreditCardIcon,
  LogOutIcon,
  SparklesIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

interface NavUserProps {
  readonly user: UserProfileConfig
  readonly collapsible: SidebarCollapsible
}

function getInitials(user: UserProfileConfig): string {
  if (user.initials) return user.initials
  return user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function UserAvatar({ user }: { readonly user: UserProfileConfig }) {
  return (
    <Avatar className="size-8 shrink-0 rounded-lg after:rounded-lg">
      {user.avatar ? (
        <AvatarImage src={user.avatar} alt={user.name} className="rounded-lg" />
      ) : null}
      <AvatarFallback className="rounded-lg bg-sidebar-primary/15 text-xs font-medium text-sidebar-primary">
        {getInitials(user)}
      </AvatarFallback>
    </Avatar>
  )
}

export function NavUser({ user, collapsible }: NavUserProps) {
  const labels = useShellLabels()
  const { isMobile, state } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  const handlePlaceholderAction = (label: string) => {
    toast.info(`${label}`, {
      description: labels.navUser.placeholderDescription,
    })
  }

  const triggerButton = (
    <SidebarMenuButton
      size="lg"
      data-testid="nav-user-trigger"
      className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
    />
  )

  const triggerContent = (
    <>
      <UserAvatar user={user} />
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{user.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {user.email}
        </span>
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
                {user.name}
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
            align="end"
            sideOffset={4}
            data-testid="nav-user-menu"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <UserAvatar user={user} />
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium text-foreground">
                      {user.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() =>
                  handlePlaceholderAction(labels.navUser.upgradeToPro)
                }
              >
                <SparklesIcon aria-hidden="true" />
                {labels.navUser.upgradeToPro}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => handlePlaceholderAction(labels.navUser.account)}
              >
                <BadgeCheckIcon aria-hidden="true" />
                {labels.navUser.account}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => handlePlaceholderAction(labels.navUser.billing)}
              >
                <CreditCardIcon aria-hidden="true" />
                {labels.navUser.billing}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  handlePlaceholderAction(labels.navUser.notifications)
                }
              >
                <BellIcon aria-hidden="true" />
                {labels.navUser.notifications}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handlePlaceholderAction(labels.navUser.logOut)}
            >
              <LogOutIcon aria-hidden="true" />
              {labels.navUser.logOut}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
