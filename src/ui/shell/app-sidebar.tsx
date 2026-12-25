import { formatLabel } from '@app/config/shell-labels'
import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  AppConfig,
  AppModuleDefinition,
  SidebarCollapsible,
  SidebarFooterAction,
  SidebarQuickAction,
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
import { Kbd } from '@ui/primitives/kbd'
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
import { ChevronRightIcon, PanelLeftIcon, SearchIcon } from 'lucide-react'
import {
  type ComponentProps,
  Fragment,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { HotkeyLabel } from './hotkey-label'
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
  readonly showCommandPaletteButton?: boolean
  readonly commandShortcut?: ReactNode
  readonly sidebarSearchAction?: ReactNode
  readonly onOpenCommandPalette?: () => void
  readonly onNavigate?: (path: string) => void
  readonly onToggleSidebar?: () => void
  readonly toggleButtonRef?: Ref<HTMLButtonElement>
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
  const { isMobile, setOpenMobile, state } = useSidebar()
  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false)
    }
  }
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
              <AppIcon icon={module.icon} />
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
                const isChildActive =
                  !child.disabled && activePath === child.path
                if (child.disabled) {
                  return (
                    <DropdownMenuItem
                      key={child.id}
                      disabled
                      className="gap-2"
                      data-testid={`sidebar-sub-item-${child.id}`}
                    >
                      <span className="truncate">{child.label}</span>
                    </DropdownMenuItem>
                  )
                }
                return (
                  <DropdownMenuItem
                    key={child.id}
                    render={<NavigationLink to={child.path} />}
                    className={cn(
                      'gap-2',
                      isChildActive &&
                        'bg-accent/70 font-medium text-accent-foreground',
                    )}
                    data-testid={`sidebar-sub-item-${child.id}`}
                  >
                    <span className="truncate">{child.label}</span>
                    {child.indicator === 'active' ? (
                      <>
                        <span
                          className="ml-auto size-2 shrink-0 rounded-full bg-emerald-500"
                          data-testid={`sidebar-sub-indicator-${child.id}`}
                          data-indicator="active"
                          aria-hidden="true"
                        />
                        {child.indicatorLabel ? (
                          <span className="sr-only">
                            {' '}
                            ({child.indicatorLabel})
                          </span>
                        ) : null}
                      </>
                    ) : null}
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
            <AppIcon icon={module.icon} />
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
              render={
                <NavigationLink to={module.path} onClick={closeMobileSidebar} />
              }
            >
              <AppIcon icon={module.icon} />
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
                {child.disabled ? (
                  <SidebarMenuSubButton
                    render={<span />}
                    aria-disabled="true"
                    data-disabled="true"
                    data-testid={`sidebar-sub-item-${child.id}`}
                    className="cursor-not-allowed select-none"
                  >
                    <span className="truncate">{child.label}</span>
                  </SidebarMenuSubButton>
                ) : (
                  <SidebarMenuSubButton
                    isActive={activePath === child.path}
                    render={
                      <NavigationLink
                        to={child.path}
                        onClick={closeMobileSidebar}
                      />
                    }
                    data-testid={`sidebar-sub-item-${child.id}`}
                  >
                    <span className="truncate">{child.label}</span>
                    {child.indicator === 'active' ? (
                      <>
                        <span
                          className="ml-auto size-2 shrink-0 rounded-full bg-emerald-500"
                          data-testid={`sidebar-sub-indicator-${child.id}`}
                          data-indicator="active"
                          aria-hidden="true"
                        />
                        {child.indicatorLabel ? (
                          <span className="sr-only">
                            {' '}
                            ({child.indicatorLabel})
                          </span>
                        ) : null}
                      </>
                    ) : null}
                  </SidebarMenuSubButton>
                )}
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
  const { isMobile, setOpenMobile, state } = useSidebar()
  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false)
    }
  }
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
              render={
                <NavigationLink to={module.path} onClick={closeMobileSidebar} />
              }
            >
              <AppIcon icon={module.icon} />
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
  const { isMobile, setOpenMobile, state } = useSidebar()
  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false)
    }
  }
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
              render={
                <NavigationLink to={action.path} onClick={closeMobileSidebar} />
              }
            >
              <AppIcon icon={action.icon} />
              <span>{action.label}</span>
            </SidebarMenuButton>
          ) : (
            <SidebarMenuButton
              tooltip={isIconCollapsed ? action.label : undefined}
              onClick={() => {
                closeMobileSidebar()
                if (action.commandId) {
                  void commands.execute(action.commandId)
                }
              }}
            >
              <AppIcon icon={action.icon} />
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

function findFooterSettingsModule(
  secondary: readonly AppModuleDefinition[],
): AppModuleDefinition | undefined {
  return secondary.find(
    (module) =>
      !module.children?.length &&
      (module.id === 'settings' || module.path === '/settings'),
  )
}

export function AppSidebar({
  config,
  activeModuleId,
  activePath,
  isMacOSWindowChrome,
  variant,
  collapsible,
  showCommandPaletteButton = false,
  commandShortcut,
  sidebarSearchAction,
  onOpenCommandPalette,
  onNavigate,
  onToggleSidebar,
  toggleButtonRef,
  ...props
}: AppSidebarProps) {
  const labels = useShellLabels()
  const { commands, platform } = useAppServices()
  const { isMobile, setOpenMobile, state, toggleSidebar } = useSidebar()
  const closeMobileSidebar = () => {
    if (isMobile) {
      setOpenMobile(false)
    }
  }
  const { primary, secondary } = getNavigationGroups(config)
  const primaryGroups = resolvePrimaryGroups(primary, config)
  const headerSwitcher = config.sidebar?.headerSwitcher
  const footerConfig = config.sidebar?.footer
  const footerActions = footerConfig?.actions ?? []
  const showUser = (footerConfig?.showUser ?? true) && Boolean(config.user)
  const footerSettingsModule =
    (footerConfig?.showSettings ?? true)
      ? findFooterSettingsModule(secondary)
      : undefined
  const remainingSecondary = footerSettingsModule
    ? secondary.filter((module) => module.id !== footerSettingsModule.id)
    : secondary
  const showSidebarToggle = footerConfig?.showSidebarToggle ?? true
  const hasFooterControls =
    showUser || Boolean(footerSettingsModule) || showSidebarToggle
  const hasFooter = footerActions.length > 0 || hasFooterControls
  const isIconCollapsed =
    !isMobile && state === 'collapsed' && collapsible === 'icon'

  const userControlItem =
    showUser && config.user ? (
      <SidebarMenuItem
        key="user"
        className={cn(!isIconCollapsed && 'min-w-0 flex-1')}
      >
        <NavUser user={config.user} collapsible={collapsible} />
      </SidebarMenuItem>
    ) : null

  const settingsControlItem = footerSettingsModule ? (
    <SidebarMenuItem key="settings" className="shrink-0">
      <SidebarMenuButton
        isActive={
          activeModuleId !== null && footerSettingsModule.id === activeModuleId
        }
        aria-label={footerSettingsModule.label}
        data-testid="sidebar-footer-settings"
        className={cn(
          'size-8 shrink-0 justify-center p-2',
          isMobile && 'size-10',
        )}
        tooltip={{
          children: footerSettingsModule.label,
          side: isIconCollapsed ? 'right' : 'top',
          hidden: isMobile,
        }}
        render={
          <NavigationLink
            to={footerSettingsModule.path}
            onClick={closeMobileSidebar}
          />
        }
      >
        <AppIcon icon={footerSettingsModule.icon} />
      </SidebarMenuButton>
    </SidebarMenuItem>
  ) : null

  const sidebarToggleControlItem = showSidebarToggle ? (
    <SidebarMenuItem key="sidebar-toggle" className="shrink-0">
      <SidebarMenuButton
        ref={toggleButtonRef}
        type="button"
        aria-label={labels.appShell.toggleSidebarAriaLabel}
        data-testid="sidebar-footer-toggle"
        className={cn(
          'size-8 shrink-0 justify-center p-2',
          isMobile && 'size-10',
        )}
        tooltip={{
          children: labels.appShell.toggleSidebarAriaLabel,
          side: isIconCollapsed ? 'right' : 'top',
          hidden: isMobile,
        }}
        onClick={onToggleSidebar ?? toggleSidebar}
      >
        <PanelLeftIcon aria-hidden="true" />
      </SidebarMenuButton>
    </SidebarMenuItem>
  ) : null

  const footerControlItems = isIconCollapsed
    ? [settingsControlItem, sidebarToggleControlItem, userControlItem]
    : [userControlItem, settingsControlItem, sidebarToggleControlItem]

  const useBareBrandIcon =
    config.iconVariant === 'bare' && config.icon !== undefined
  const showSearchButton = Boolean(
    showCommandPaletteButton && onOpenCommandPalette,
  )
  const hasCustomSearchAction =
    sidebarSearchAction !== undefined &&
    sidebarSearchAction !== null &&
    sidebarSearchAction !== false
  const quickAction: SidebarQuickAction | undefined = hasCustomSearchAction
    ? undefined
    : config.sidebar?.quickAction
  const hasQuickAction = hasCustomSearchAction || Boolean(quickAction)
  const quickActionShortcut = quickAction?.shortcut ? (
    <HotkeyLabel hotkey={quickAction.shortcut} isMacOS={platform.isMacOS} />
  ) : null

  const handleQuickAction = () => {
    if (!quickAction) return
    closeMobileSidebar()
    if (quickAction.path) {
      onNavigate?.(quickAction.path)
    }
    if (quickAction.commandId) {
      void commands.execute(quickAction.commandId)
    }
    if (quickAction.onSelect) {
      void quickAction.onSelect({
        navigate: (path) => onNavigate?.(path),
      })
    }
  }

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
                render={<NavigationLink to="/" onClick={closeMobileSidebar} />}
              >
                {useBareBrandIcon && config.icon ? (
                  <div
                    data-testid="sidebar-brand-icon"
                    data-icon-variant="bare"
                    className="flex aspect-square size-8 shrink-0 items-center justify-center [&>svg]:size-8!"
                  >
                    <AppIcon
                      icon={config.icon}
                      className="aspect-square size-8 shrink-0"
                    />
                  </div>
                ) : (
                  <div
                    data-testid="sidebar-brand-icon"
                    data-icon-variant="badge"
                    className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
                  >
                    <AppIcon
                      icon={config.icon ?? 'layers'}
                      className="size-4"
                    />
                  </div>
                )}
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

      {showSearchButton || hasQuickAction ? (
        <div
          className="px-2 pt-1 pb-1 group-data-[collapsible=icon]:pt-0"
          data-testid="sidebar-command-palette"
        >
          <SidebarMenu
            className={cn(
              showSearchButton &&
                hasQuickAction &&
                (isIconCollapsed
                  ? 'flex-col gap-2'
                  : 'flex-row items-center gap-1.5'),
            )}
          >
            {showSearchButton && onOpenCommandPalette ? (
              <SidebarMenuItem
                className={cn(
                  hasQuickAction && !isIconCollapsed && 'min-w-0 flex-1',
                )}
              >
                <SidebarMenuButton
                  type="button"
                  variant="outline"
                  onClick={() => {
                    closeMobileSidebar()
                    onOpenCommandPalette()
                  }}
                  aria-label={labels.appShell.openCommandPaletteAriaLabel}
                  data-testid="sidebar-command-palette-button"
                  className="text-muted-foreground group-data-[collapsible=icon]:justify-center"
                  tooltip={
                    isIconCollapsed
                      ? {
                          children: (
                            <>
                              <span>{labels.appShell.commandsButton}</span>
                              {commandShortcut ? (
                                <Kbd variant="tooltip">{commandShortcut}</Kbd>
                              ) : null}
                            </>
                          ),
                          side: 'right',
                          align: 'center',
                        }
                      : undefined
                  }
                >
                  <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate group-data-[collapsible=icon]:hidden">
                    {labels.appShell.commandsButton}
                  </span>
                  {commandShortcut ? (
                    <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
                      {commandShortcut}
                    </Kbd>
                  ) : null}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : null}

            {hasQuickAction ? (
              <SidebarMenuItem
                data-testid="sidebar-quick-action-slot"
                className={cn(
                  showSearchButton && 'shrink-0',
                  isIconCollapsed && 'flex justify-center',
                )}
              >
                {hasCustomSearchAction ? (
                  sidebarSearchAction
                ) : quickAction ? (
                  <SidebarMenuButton
                    type="button"
                    variant="outline"
                    onClick={handleQuickAction}
                    aria-label={quickAction.ariaLabel ?? quickAction.label}
                    data-testid="sidebar-quick-action-button"
                    className={cn(
                      showSearchButton
                        ? cn(
                            'size-8 shrink-0 justify-center p-2',
                            isMobile && 'size-10',
                          )
                        : 'group-data-[collapsible=icon]:justify-center',
                    )}
                    tooltip={
                      showSearchButton || isIconCollapsed
                        ? {
                            children: (
                              <>
                                <span>{quickAction.label}</span>
                                {quickActionShortcut ? (
                                  <Kbd variant="tooltip">
                                    {quickActionShortcut}
                                  </Kbd>
                                ) : null}
                              </>
                            ),
                            side: isIconCollapsed ? 'right' : 'bottom',
                            align: 'center',
                            hidden: isMobile,
                          }
                        : undefined
                    }
                  >
                    <AppIcon
                      icon={quickAction.icon}
                      className="size-4 shrink-0"
                    />
                    {!showSearchButton ? (
                      <>
                        <span className="truncate group-data-[collapsible=icon]:hidden">
                          {quickAction.label}
                        </span>
                        {quickActionShortcut ? (
                          <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
                            {quickActionShortcut}
                          </Kbd>
                        ) : null}
                      </>
                    ) : null}
                  </SidebarMenuButton>
                ) : null}
              </SidebarMenuItem>
            ) : null}
          </SidebarMenu>
        </div>
      ) : null}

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

        {remainingSecondary.length > 0 ? (
          <SidebarGroup className="mt-auto">
            <SidebarGroupContent>
              <ModuleMenuList
                modules={remainingSecondary}
                activeModuleId={activeModuleId}
                activePath={activePath}
                collapsible={collapsible}
              />
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      {hasFooter ? (
        <SidebarFooter
          className="overflow-hidden"
          data-testid="app-sidebar-footer"
        >
          {footerActions.length > 0 ? (
            <SidebarFooterActions
              actions={footerActions}
              activePath={activePath}
              collapsible={collapsible}
            />
          ) : null}
          {hasFooterControls ? (
            <SidebarMenu
              data-testid="sidebar-footer-controls"
              className={cn(
                isIconCollapsed
                  ? 'flex-col gap-2'
                  : 'flex-row items-center justify-end gap-1',
              )}
            >
              {footerControlItems}
            </SidebarMenu>
          ) : null}
        </SidebarFooter>
      ) : null}
    </Sidebar>
  )
}
