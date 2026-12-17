import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  SidebarCollapsible,
  UserProfileConfig,
} from '@app/modules/define-module'
import { useAppServices } from '@app/providers'
import { cn } from '@ui/lib/utils'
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
import { SidebarMenuButton, useSidebar } from '@ui/primitives/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import {
  BadgeCheckIcon,
  BellIcon,
  CreditCardIcon,
  LogOutIcon,
  SparklesIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { AppIcon } from './icons'

interface NavUserProps {
  readonly user: UserProfileConfig
  readonly collapsible: SidebarCollapsible
}

function getInitials(user: UserProfileConfig): string {
  if (user.initials) return user.initials
  const cleanedName = user.name.replace(/\([^)]*\)/g, ' ').trim() || user.name
  return cleanedName
    .split(/\s+/)
    .map((part) => part.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
    .join('')
}

function UserAvatar({
  user,
  size = 'default',
}: {
  readonly user: UserProfileConfig
  readonly size?: 'sm' | 'default'
}) {
  return (
    <Avatar size={size} className="shrink-0">
      {user.avatar ? <AvatarImage src={user.avatar} alt={user.name} /> : null}
      <AvatarFallback
        className={cn(
          'bg-sidebar-primary/15 font-medium text-sidebar-primary',
          size === 'sm' ? 'text-[10px]' : 'text-xs',
        )}
      >
        {getInitials(user)}
      </AvatarFallback>
    </Avatar>
  )
}

export function NavUser({ user, collapsible }: NavUserProps) {
  const labels = useShellLabels()
  const { log } = useAppServices()
  const { isMobile, setOpenMobile, state } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  const handlePlaceholderAction = (label: string) => {
    setMenuOpen(false)
    if (isMobile) {
      setOpenMobile(false)
    }
    toast.info(`${label}`, {
      description: labels.navUser.placeholderDescription,
    })
  }

  const runUserAction = (
    action: () => void | Promise<void>,
    actionId: string,
  ) => {
    setMenuOpen(false)
    if (isMobile) {
      setOpenMobile(false)
    }
    try {
      void Promise.resolve(action()).catch((error: unknown) => {
        log.captureException(error, { source: 'nav-user', action: actionId })
      })
    } catch (error) {
      log.captureException(error, { source: 'nav-user', action: actionId })
    }
  }

  const handleLogout = () => {
    const { onLogout } = user
    if (onLogout) {
      runUserAction(() => onLogout(), 'logout')
      return
    }
    handlePlaceholderAction(labels.navUser.logOut)
  }

  const triggerButton = (
    <SidebarMenuButton
      data-testid="nav-user-trigger"
      className={cn(
        'data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground',
        isIconCollapsed
          ? 'justify-center group-data-[collapsible=icon]:p-1!'
          : 'min-w-0 py-1 pr-2 pl-1',
      )}
    />
  )

  const triggerContent = (
    <>
      <UserAvatar user={user} size="sm" />
      {isIconCollapsed ? (
        <span className="sr-only">{user.name}</span>
      ) : (
        <span className="truncate font-medium">{user.name}</span>
      )}
    </>
  )

  return (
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
        className={
          isIconCollapsed
            ? 'w-auto min-w-56 rounded-lg'
            : 'w-auto min-w-(--anchor-width) rounded-lg'
        }
        side={isIconCollapsed ? 'right' : 'top'}
        align={isIconCollapsed ? 'end' : 'start'}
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
        {user.menuItems === undefined ? (
          <>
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
          </>
        ) : user.menuItems.length > 0 ? (
          <>
            <DropdownMenuGroup>
              {user.menuItems.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onClick={() => runUserAction(() => item.onSelect(), item.id)}
                >
                  {item.icon ? <AppIcon icon={item.icon} /> : null}
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onClick={handleLogout}>
          <LogOutIcon aria-hidden="true" />
          {labels.navUser.logOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
