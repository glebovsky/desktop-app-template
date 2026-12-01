import type { UserProfileConfig } from '@app/modules/define-module'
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

export function NavUser({ user }: NavUserProps) {
  const { isMobile, state } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)

  const handlePlaceholderAction = (label: string) => {
    toast.info(`${label}`, {
      description:
        'Placeholder action — wire this item in src/ui/shell/nav-user.tsx.',
    })
  }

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
                      data-testid="nav-user-trigger"
                      className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                    />
                  }
                />
              }
            >
              <UserAvatar user={user} />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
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
              {user.name}
            </TooltipContent>
          </Tooltip>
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
                onClick={() => handlePlaceholderAction('Upgrade to Pro')}
              >
                <SparklesIcon aria-hidden="true" />
                Upgrade to Pro
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => handlePlaceholderAction('Account')}
              >
                <BadgeCheckIcon aria-hidden="true" />
                Account
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => handlePlaceholderAction('Billing')}
              >
                <CreditCardIcon aria-hidden="true" />
                Billing
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => handlePlaceholderAction('Notifications')}
              >
                <BellIcon aria-hidden="true" />
                Notifications
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handlePlaceholderAction('Log out')}
            >
              <LogOutIcon aria-hidden="true" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
