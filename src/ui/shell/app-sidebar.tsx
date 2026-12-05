import { formatLabel } from '@app/config/shell-labels'
import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  AppConfig,
  AppModuleDefinition,
  SidebarCollapsible,
  SidebarFooterAction,
  SidebarVariant,
} from '@app/modules/define-module'
import { getNavigationGroups } from '@app/modules/registry'
import { useAppServices } from '@app/providers'
import { cn } from '@ui/lib/utils'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@ui/primitives/collapsible'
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
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  useSidebar,
} from '@ui/primitives/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui/primitives/tooltip'
import { ChevronRightIcon, LayersIcon } from 'lucide-react'
import {
  type ComponentProps,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { AppIcon } from './icons'
import { NavUser } from './nav-user'
import { NavigationLink } from './navigation-link'
import { SidebarHeaderSwitcher } from './sidebar-header-switcher'

interface AppSidebarProps
  extends Omit<ComponentProps<typeof Sidebar>, 'variant' | 'collapsible'> {
  readonly config: AppConfig
  readonly activeModuleId: string | null
  readonly activePath: string
  readonly isMacOSWindowChrome: boolean
  readonly variant: SidebarVariant
  readonly collapsible: SidebarCollapsible
  readonly onNavigate?: (path: string) => void
}

function CollapsibleModuleItem({
  module,
  activeModuleId,
  activePath,
  collapsible,
}: {
  readonly module: AppModuleDefinition
  readonly activeModuleId: string | null
  readonly activePath: string
  readonly collapsible: SidebarCollapsible
}) {
  const labels = useShellLabels()
  const { isMobile, state } = useSidebar()
  const subMenuId = useId()
  const children = module.children ?? []
  const isToggleGroup = module.submenuBehavior === 'toggle'
  const hasChildForParentPath = children.some(
    (child) => child.path === module.path,
  )
  const isGroupActive =
    activeModuleId === module.id ||
    activePath === module.path ||
    children.some((child) => child.path === activePath)

  const [isOpen, setIsOpen] = useState(!isToggleGroup || isGroupActive)
  const [menuOpen, setMenuOpen] = useState(false)
  const prevActivePathRef = useRef(activePath)

  useEffect(() => {
    if (isGroupActive) {
      setIsOpen(true)
    }
  }, [isGroupActive])

  useEffect(() => {
    const pathChanged = prevActivePathRef.current !== activePath
    prevActivePathRef.current = activePath
    if (isToggleGroup && !isGroupActive && pathChanged) {
      setIsOpen(false)
    }
  }, [activePath, isGroupActive, isToggleGroup])

  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  useEffect(() => {
    if (!isIconCollapsed) {
      setMenuOpen(false)
    }
  }, [isIconCollapsed])

  if (isIconCollapsed) {
    return (
      <SidebarMenuItem>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  render={
                    <SidebarMenuButton
                      isActive={isGroupActive}
                      data-testid={`sidebar-group-flyout-trigger-${module.id}`}
                      className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
                    />
                  }
                />
              }
            >
              <AppIcon id={module.icon} />
              <span>{module.label}</span>
            </TooltipTrigger>
            <TooltipContent side="right" align="center" hidden={menuOpen}>
              {module.label}
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={8}
            className="w-auto min-w-44 rounded-lg"
            data-testid={`sidebar-group-flyout-${module.id}`}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>{module.label}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {!isToggleGroup && !hasChildForParentPath ? (
                <DropdownMenuItem
                  key={module.id}
                  render={<NavigationLink to={module.path} />}
                  className={cn(
                    activePath === module.path &&
                      'bg-accent/70 font-medium text-accent-foreground',
                  )}
                >
                  <span>{module.label}</span>
                </DropdownMenuItem>
              ) : null}
              {children.map((child) => {
                const isChildActive = activePath === child.path
                return (
                  <DropdownMenuItem
                    key={child.id}
                    render={<NavigationLink to={child.path} />}
                    className={cn(
                      isChildActive &&
                        'bg-accent/70 font-medium text-accent-foreground',
                    )}
                  >
                    <span>{child.label}</span>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    )
  }

  const isParentLinkActive =
    (!isOpen && isGroupActive) ||
    (!hasChildForParentPath && activePath === module.path)

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="group/collapsible"
    >
      <SidebarMenuItem>
        {isToggleGroup ? (
          <CollapsibleTrigger
            render={
              <SidebarMenuButton
                isActive={!isOpen && isGroupActive}
                aria-controls={subMenuId}
                data-testid={`sidebar-group-toggle-${module.id}`}
              />
            }
          >
            <AppIcon id={module.icon} />
            <span className="truncate">{module.label}</span>
            <ChevronRightIcon
              className={cn(
                'ml-auto transition-transform duration-(--duration-fast)',
                isOpen && 'rotate-90',
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
        ) : (
          <>
            <SidebarMenuButton
              isActive={isParentLinkActive}
              render={<NavigationLink to={module.path} />}
            >
              <AppIcon id={module.icon} />
              <span>{module.label}</span>
            </SidebarMenuButton>
            <CollapsibleTrigger
              render={
                <SidebarMenuAction
                  aria-label={formatLabel(
                    labels.sidebar.toggleSubmenuAriaLabel,
                    {
                      label: module.label,
                    },
                  )}
                  aria-controls={subMenuId}
                  data-testid={`sidebar-group-toggle-${module.id}`}
                />
              }
            >
              <ChevronRightIcon
                className={cn(
                  'transition-transform duration-(--duration-fast)',
                  isOpen && 'rotate-90',
                )}
                aria-hidden="true"
              />
            </CollapsibleTrigger>
          </>
        )}
        <CollapsibleContent id={subMenuId}>
          <SidebarMenuSub>
            {children.map((child) => (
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
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

function ModuleMenuList({
  modules,
  activeModuleId,
  activePath,
  collapsible,
}: {
  readonly modules: readonly AppModuleDefinition[]
  readonly activeModuleId: string | null
  readonly activePath: string
  readonly collapsible: SidebarCollapsible
}) {
  const { isMobile, state } = useSidebar()
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  return (
    <SidebarMenu>
      {modules.map((module) =>
        module.children?.length ? (
          <CollapsibleModuleItem
            key={module.id}
            module={module}
            activeModuleId={activeModuleId}
            activePath={activePath}
            collapsible={collapsible}
          />
        ) : (
          <SidebarMenuItem key={module.id}>
            <SidebarMenuButton
              isActive={activeModuleId !== null && module.id === activeModuleId}
              tooltip={isIconCollapsed ? module.label : undefined}
              render={<NavigationLink to={module.path} />}
            >
              <AppIcon id={module.icon} />
              <span>{module.label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ),
      )}
    </SidebarMenu>
  )
}

function SidebarFooterActions({
  actions,
  activePath,
  collapsible,
}: {
  readonly actions: readonly SidebarFooterAction[]
  readonly activePath: string
  readonly collapsible: SidebarCollapsible
}) {
  const { commands } = useAppServices()
  const { isMobile, state } = useSidebar()
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  return (
    <SidebarMenu data-testid="sidebar-footer-actions">
      {actions.map((action) => (
        <SidebarMenuItem key={action.id}>
          {action.path ? (
            <SidebarMenuButton
              isActive={activePath === action.path}
              tooltip={isIconCollapsed ? action.label : undefined}
              render={<NavigationLink to={action.path} />}
            >
              <AppIcon id={action.icon} />
              <span>{action.label}</span>
            </SidebarMenuButton>
          ) : (
            <SidebarMenuButton
              tooltip={isIconCollapsed ? action.label : undefined}
              onClick={() => {
                if (action.commandId) {
                  void commands.execute(action.commandId)
                }
              }}
            >
              <AppIcon id={action.icon} />
              <span>{action.label}</span>
            </SidebarMenuButton>
          )}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}

interface ResolvedSidebarNavGroup {
  readonly id: string
  readonly label?: string
  readonly isDeclared: boolean
  readonly modules: readonly AppModuleDefinition[]
}

function resolvePrimaryGroups(
  primary: readonly AppModuleDefinition[],
  config: AppConfig,
): readonly ResolvedSidebarNavGroup[] {
  if (primary.length === 0) return []

  const declared = config.sidebar?.groups
  if (!declared || declared.length === 0) {
    return [
      {
        id: 'default',
        label: config.tagline,
        isDeclared: false,
        modules: primary,
      },
    ]
  }

  const buckets = new Map<
    string,
    {
      readonly id: string
      readonly label?: string
      readonly isDeclared: boolean
      modules: AppModuleDefinition[]
    }
  >()

  for (const group of declared) {
    if (!buckets.has(group.id)) {
      buckets.set(group.id, {
        id: group.id,
        label: group.label,
        isDeclared: true,
        modules: [],
      })
    }
  }

  const firstGroup = buckets.values().next().value
  for (const module of primary) {
    const target =
      (module.group !== undefined ? buckets.get(module.group) : undefined) ??
      firstGroup
    target?.modules.push(module)
  }

  return Array.from(buckets.values()).filter(
    (group) => group.modules.length > 0,
  )
}

export function AppSidebar({
  config,
  activeModuleId,
  activePath,
  isMacOSWindowChrome,
  variant,
  collapsible,
  onNavigate,
  ...props
}: AppSidebarProps) {
  const { isMobile, state } = useSidebar()
  const { primary, secondary } = getNavigationGroups(config)
  const primaryGroups = resolvePrimaryGroups(primary, config)
  const headerSwitcher = config.sidebar?.headerSwitcher
  const footerConfig = config.sidebar?.footer
  const footerActions = footerConfig?.actions ?? []
  const showUser = (footerConfig?.showUser ?? true) && Boolean(config.user)
  const hasFooter = footerActions.length > 0 || showUser
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  return (
    <Sidebar
      variant={variant}
      collapsible={collapsible}
      data-app-chrome=""
      {...props}
    >
      <SidebarHeader
        className="h-(--header-height) justify-center px-2 py-0"
        data-macos-window-chrome={isMacOSWindowChrome ? '' : undefined}
        data-testid="app-sidebar-header"
      >
        {headerSwitcher && headerSwitcher.items.length > 0 ? (
          <SidebarHeaderSwitcher
            switcher={headerSwitcher}
            collapsible={collapsible}
            onNavigate={onNavigate}
          />
        ) : (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                tooltip={isIconCollapsed ? config.name : undefined}
                render={<NavigationLink to="/" />}
              >
                <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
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
        )}
      </SidebarHeader>

      <SidebarContent>
        {primaryGroups.map((group, index) => (
          <Fragment key={group.isDeclared ? `group:${group.id}` : 'default'}>
            {index > 0 ? (
              <SidebarSeparator
                data-sidebar-group-separator=""
                className="hidden group-data-[collapsible=icon]:block"
              />
            ) : null}
            <SidebarGroup
              data-sidebar-group={group.isDeclared ? group.id : undefined}
            >
              {group.label && group.label.trim().length > 0 ? (
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              ) : null}
              <ModuleMenuList
                modules={group.modules}
                activeModuleId={activeModuleId}
                activePath={activePath}
                collapsible={collapsible}
              />
            </SidebarGroup>
          </Fragment>
        ))}

        {secondary.length > 0 ? (
          <SidebarGroup className="mt-auto">
            <SidebarGroupContent>
              <ModuleMenuList
                modules={secondary}
                activeModuleId={activeModuleId}
                activePath={activePath}
                collapsible={collapsible}
              />
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      {hasFooter ? (
        <SidebarFooter data-testid="app-sidebar-footer">
          {footerActions.length > 0 ? (
            <SidebarFooterActions
              actions={footerActions}
              activePath={activePath}
              collapsible={collapsible}
            />
          ) : null}
          {showUser && config.user ? (
            <NavUser user={config.user} collapsible={collapsible} />
          ) : null}
        </SidebarFooter>
      ) : null}
    </Sidebar>
  )
}
