import { formatLabel } from '@app/config/shell-labels'
import {
  ShellLabelsProvider,
  useShellLabels,
} from '@app/config/shell-labels-context'
import { useOnlineStatus } from '@app/connectivity/use-online-status'
import { useHotkey } from '@app/hotkeys/use-hotkey'
import type {
  AppConfig,
  ModuleShortcutDefinition,
  SidebarCollapsible,
  SidebarVariant,
} from '@app/modules/define-module'
import { getModuleShortcuts, getShellNavigation } from '@app/modules/registry'
import { sidebarPreference } from '@app/preferences/shell-preferences'
import { useGlassBackdrop } from '@app/preferences/use-glass-backdrop'
import { useHeaderChrome } from '@app/preferences/use-header-chrome'
import { usePreference } from '@app/preferences/use-preference'
import { useSidebarStyle } from '@app/preferences/use-sidebar-style'
import { useAppServices } from '@app/providers'
import type { CommandItem } from '@app/services/command-service'
import { useTheme } from '@app/theme/use-theme'
import { useUpdates } from '@app/updates/use-updates'
import { CSPProvider } from '@base-ui/react/csp-provider'
import { useRouter } from '@tanstack/react-router'
import { cn } from '@ui/lib/utils'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@ui/primitives/breadcrumb'
import { Button } from '@ui/primitives/button'
import { Kbd } from '@ui/primitives/kbd'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@ui/primitives/sidebar'
import { Toaster } from '@ui/primitives/sonner'
import { TooltipProvider } from '@ui/primitives/tooltip'
import { SearchIcon, WifiOffIcon } from 'lucide-react'
import {
  type PropsWithChildren,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { appConfig } from '@/app.config'
import { AppSidebar } from './app-sidebar'
import { CloseGuardDialog } from './close-guard-dialog'
import { CommandPalette } from './command-palette'
import { HotkeyLabel } from './hotkey-label'
import { NavigationLink } from './navigation-link'
import { ShortcutSheet } from './shortcut-sheet'
import { UpdateNotifier } from './update-notifier'

export const APP_SHELL_MAIN_SCROLL_RESTORATION_ID = 'app-shell-main'

const toggleSidebarHotkey = { key: 'b', modifiers: ['primary'] } as const
const commandPaletteHotkey = { key: 'k', modifiers: ['primary'] } as const
const shortcutSheetHotkey = { key: '/', modifiers: ['primary'] } as const
const openSettingsHotkey = { key: ',', modifiers: ['primary'] } as const

interface AppShellProps extends PropsWithChildren {
  readonly pathname?: string
  readonly config?: AppConfig
  readonly onNavigate?: (path: string) => void
  readonly sidebarSearchAction?: ReactNode
}

export function AppShell({
  children,
  pathname = '/',
  config = appConfig,
  onNavigate,
  sidebarSearchAction,
}: AppShellProps) {
  const { platform } = useAppServices()
  const [sidebarState, setSidebarState] = usePreference(sidebarPreference)
  const { variant: sidebarVariant, collapsible: sidebarCollapsible } =
    useSidebarStyle(config.sidebar)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const isMacOSWindowChrome = platform.kind === 'desktop' && platform.isMacOS
  const navigation = getShellNavigation(pathname, config)

  useEffect(() => {
    let active = true
    let frame: number | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const reveal = () => {
      if (!active) return
      active = false
      if (frame !== undefined) {
        cancelAnimationFrame(frame)
        frame = undefined
      }
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      void platform.revealWindow()
    }

    // `visible: false` puts macOS WKWebView in a hidden state where
    // `requestAnimationFrame` is suspended indefinitely. Reveal on whichever
    // fires first: the next animation frame or a post-mount timer fallback.
    frame = requestAnimationFrame(reveal)
    timer = setTimeout(reveal, 0)

    return () => {
      active = false
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [platform])

  useEffect(() => {
    if (!isMacOSWindowChrome) return
    return platform.subscribeFullscreenChange(setIsFullscreen)
  }, [isMacOSWindowChrome, platform])

  // `style-src 'self'` blocks the inline <style> elements Base UI would add, so
  // they are disabled here and src/theme/adapters/shadcn.css carries the rule.
  return (
    <CSPProvider disableStyleElements>
      <ShellLabelsProvider labels={config.labels}>
        <TooltipProvider>
          <SidebarProvider
            open={sidebarState.open}
            onOpenChange={(open) => setSidebarState({ open })}
            className="relative h-svh overflow-hidden"
            data-macos-window-chrome={isMacOSWindowChrome ? '' : undefined}
            data-macos-fullscreen={
              isMacOSWindowChrome && isFullscreen ? '' : undefined
            }
            data-testid="app-shell"
          >
            <AppShellContent
              config={config}
              isMacOS={platform.isMacOS}
              isMacOSWindowChrome={isMacOSWindowChrome}
              isFullscreen={isFullscreen}
              navigation={navigation}
              sidebarVariant={sidebarVariant}
              sidebarCollapsible={sidebarCollapsible}
              onNavigate={onNavigate}
              sidebarSearchAction={sidebarSearchAction}
            >
              {children}
            </AppShellContent>
          </SidebarProvider>
          <CloseGuardDialog />
          <UpdateNotifier />
          <Toaster />
        </TooltipProvider>
      </ShellLabelsProvider>
    </CSPProvider>
  )
}

interface AppShellContentProps extends PropsWithChildren {
  readonly config: AppConfig
  readonly isMacOS: boolean
  readonly isMacOSWindowChrome: boolean
  readonly isFullscreen: boolean
  readonly navigation: ReturnType<typeof getShellNavigation>
  readonly sidebarVariant: SidebarVariant
  readonly sidebarCollapsible: SidebarCollapsible
  readonly onNavigate?: (path: string) => void
  readonly sidebarSearchAction?: ReactNode
}

function AppShellContent({
  children,
  config,
  isMacOS,
  isMacOSWindowChrome,
  isFullscreen,
  navigation,
  sidebarVariant,
  sidebarCollapsible,
  onNavigate,
  sidebarSearchAction,
}: AppShellContentProps) {
  const labels = useShellLabels()
  const router = useRouter({ warn: false })
  const { commands, platform } = useAppServices()
  const isOnline = useOnlineStatus()
  const { setPalette, setPreference } = useTheme()
  const { backdrop: glassBackdrop } = useGlassBackdrop(config)
  const {
    state: updateState,
    capabilities: updateCapabilities,
    checkForUpdates,
  } = useUpdates()
  const {
    isMobile,
    setOpenMobile,
    state: sidebarVisualState,
    toggleSidebar,
  } = useSidebar()
  const showFooterSidebarToggle =
    config.sidebar?.footer?.showSidebarToggle ?? true
  const showHeaderSidebarTrigger =
    isMobile ||
    !showFooterSidebarToggle ||
    (sidebarVisualState === 'collapsed' && sidebarCollapsible === 'offcanvas')
  const headerTriggerRef = useRef<HTMLButtonElement>(null)
  const footerToggleRef = useRef<HTMLButtonElement>(null)
  const pendingSidebarFocusTargetRef = useRef<'header' | 'footer' | null>(null)
  const { showBreadcrumbs, commandPalettePlacement } = useHeaderChrome(
    config.header,
  )
  const showSidebarCommandPaletteButton = commandPalettePlacement === 'sidebar'
  const showHeaderCommandPaletteButton = commandPalettePlacement === 'header'
  const showHeader =
    isMobile || showBreadcrumbs || showHeaderCommandPaletteButton
  const showFloatingSidebarTrigger = !showHeader && showHeaderSidebarTrigger
  const showFloatingOfflineBadge = !showHeader && !isOnline
  const needsFloatingTopClearance =
    showFloatingSidebarTrigger || showFloatingOfflineBadge
  const canCheckUpdatesManually =
    updateCapabilities.canCheckManually && updateState.status !== 'unconfigured'
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [shortcutSheetOpen, setShortcutSheetOpen] = useState(false)
  const [routeAnnouncement, setRouteAnnouncement] = useState('')
  const mainRef = useRef<HTMLElement>(null)
  const [appName, pageLabel] = navigation.breadcrumb
  const documentTitle =
    pageLabel && pageLabel !== appName ? `${pageLabel} — ${appName}` : appName

  useEffect(() => {
    document.title = documentTitle
  }, [documentTitle])

  useLayoutEffect(() => {
    const root = document.documentElement
    const previous = root.dataset.glassBackdrop
    root.dataset.glassBackdrop = glassBackdrop
    return () => {
      if (previous === undefined) {
        delete root.dataset.glassBackdrop
      } else {
        root.dataset.glassBackdrop = previous
      }
    }
  }, [glassBackdrop])

  useEffect(() => {
    if (!router) return
    return router.subscribe('onRendered', (event) => {
      if (!event.fromLocation || !event.pathChanged) return

      setOpenMobile(false)

      const main = mainRef.current
      if (main) {
        const heading = main.querySelector<HTMLElement>('h1')
        const focusTarget = heading ?? main
        if (!focusTarget.hasAttribute('tabindex')) {
          focusTarget.setAttribute('tabindex', '-1')
        }
        focusTarget.focus({ preventScroll: true })
      }

      const nextNavigation = getShellNavigation(
        event.toLocation.pathname,
        config,
      )
      setRouteAnnouncement(
        formatLabel(labels.appShell.routeAnnouncement, {
          title: nextNavigation.breadcrumb[1],
        }),
      )
    })
  }, [config, labels.appShell.routeAnnouncement, router, setOpenMobile])

  const navigateTo = useCallback(
    (path: string) => {
      onNavigate?.(path)
    },
    [onNavigate],
  )

  const openCommandPalette = useCallback(() => {
    setShortcutSheetOpen(false)
    setCommandPaletteOpen(true)
  }, [])

  const toggleCommandPalette = useCallback(() => {
    setShortcutSheetOpen(false)
    setCommandPaletteOpen((open) => !open)
  }, [])

  const toggleShortcutSheet = useCallback(() => {
    setCommandPaletteOpen(false)
    setShortcutSheetOpen((open) => !open)
  }, [])

  const openSettings = useCallback(() => {
    setCommandPaletteOpen(false)
    setShortcutSheetOpen(false)
    navigateTo('/settings')
  }, [navigateTo])

  const handleFooterToggleSidebar = useCallback(() => {
    if (!isMobile) {
      if (
        sidebarCollapsible === 'offcanvas' &&
        sidebarVisualState === 'expanded'
      ) {
        pendingSidebarFocusTargetRef.current = 'header'
      } else if (
        sidebarCollapsible === 'icon' &&
        document.activeElement === footerToggleRef.current
      ) {
        pendingSidebarFocusTargetRef.current = 'footer'
      }
    }
    toggleSidebar()
  }, [isMobile, sidebarCollapsible, sidebarVisualState, toggleSidebar])

  const handleHeaderTriggerClick = useCallback(() => {
    if (
      !isMobile &&
      sidebarCollapsible === 'offcanvas' &&
      sidebarVisualState === 'collapsed' &&
      showFooterSidebarToggle
    ) {
      pendingSidebarFocusTargetRef.current = 'footer'
    }
  }, [
    isMobile,
    showFooterSidebarToggle,
    sidebarCollapsible,
    sidebarVisualState,
  ])

  const handleToggleSidebarHotkey = useCallback(() => {
    const activeEl = document.activeElement
    if (!isMobile && sidebarCollapsible === 'offcanvas') {
      if (
        sidebarVisualState === 'expanded' &&
        activeEl instanceof HTMLElement &&
        activeEl.closest('[data-slot="sidebar"]') !== null
      ) {
        pendingSidebarFocusTargetRef.current = 'header'
      } else if (
        sidebarVisualState === 'collapsed' &&
        showFooterSidebarToggle &&
        activeEl === headerTriggerRef.current
      ) {
        pendingSidebarFocusTargetRef.current = 'footer'
      }
    } else if (
      !isMobile &&
      sidebarCollapsible === 'icon' &&
      activeEl === footerToggleRef.current
    ) {
      pendingSidebarFocusTargetRef.current = 'footer'
    }
    toggleSidebar()
  }, [
    isMobile,
    showFooterSidebarToggle,
    sidebarCollapsible,
    sidebarVisualState,
    toggleSidebar,
  ])

  useEffect(() => {
    const target = pendingSidebarFocusTargetRef.current
    if (!target) return
    pendingSidebarFocusTargetRef.current = null

    if (target === 'header' && showHeaderSidebarTrigger) {
      headerTriggerRef.current?.focus({ preventScroll: true })
    } else if (
      target === 'footer' &&
      !isMobile &&
      showFooterSidebarToggle &&
      !(
        sidebarVisualState === 'collapsed' && sidebarCollapsible === 'offcanvas'
      )
    ) {
      footerToggleRef.current?.focus({ preventScroll: true })
    }
  }, [
    isMobile,
    showFooterSidebarToggle,
    showHeaderSidebarTrigger,
    sidebarCollapsible,
    sidebarVisualState,
  ])

  useHotkey(toggleSidebarHotkey, handleToggleSidebarHotkey)
  useHotkey(commandPaletteHotkey, toggleCommandPalette)
  useHotkey(shortcutSheetHotkey, toggleShortcutSheet)
  useHotkey(openSettingsHotkey, openSettings)

  useEffect(
    () => platform.subscribeOpenSettings(openSettings),
    [openSettings, platform],
  )

  useEffect(
    () =>
      platform.subscribeCheckForUpdates(() => {
        void checkForUpdates({ manual: true })
      }),
    [checkForUpdates, platform],
  )

  useEffect(() => {
    const moduleCommands: CommandItem[] = config.modules.flatMap((module) =>
      (module.commands ?? []).map((command) => ({
        id: command.id,
        label: command.label,
        group: command.group ?? module.label,
        shortcut: command.shortcut,
        keywords: command.keywords,
        perform: () => command.perform({ navigate: navigateTo }),
      })),
    )

    const shellCommands: CommandItem[] = [
      {
        id: 'shell.open-command-palette',
        label: labels.commandPalette.commands.openCommandPalette,
        group: labels.commandPalette.groups.shell,
        shortcut: commandPaletteHotkey,
        keywords: ['search', 'commands', 'palette'],
        perform: () => {
          setShortcutSheetOpen(false)
          setCommandPaletteOpen(true)
        },
      },
      {
        id: 'shell.toggle-sidebar',
        label: labels.commandPalette.commands.toggleSidebar,
        group: labels.commandPalette.groups.shell,
        shortcut: toggleSidebarHotkey,
        keywords: ['navigation', 'collapse', 'expand'],
        perform: toggleSidebar,
      },
      {
        id: 'shell.show-shortcuts',
        label: labels.commandPalette.commands.showShortcuts,
        group: labels.commandPalette.groups.shell,
        shortcut: shortcutSheetHotkey,
        keywords: ['hotkeys', 'help', 'keys'],
        perform: () => {
          setCommandPaletteOpen(false)
          setShortcutSheetOpen(true)
        },
      },
      ...(canCheckUpdatesManually
        ? [
            {
              id: 'shell.check-for-updates',
              label: labels.updates.checkForUpdates,
              group: labels.commandPalette.groups.shell,
              keywords: ['update', 'upgrade', 'version', 'release'],
              perform: () => {
                void checkForUpdates({ manual: true })
              },
            },
          ]
        : []),
      {
        id: 'theme.mode.system',
        label: labels.commandPalette.commands.themeModeSystem,
        group: labels.commandPalette.groups.appearance,
        keywords: ['theme', 'auto', 'os'],
        perform: () => setPreference('system'),
      },
      {
        id: 'theme.mode.light',
        label: labels.commandPalette.commands.themeModeLight,
        group: labels.commandPalette.groups.appearance,
        keywords: ['theme', 'bright', 'day'],
        perform: () => setPreference('light'),
      },
      {
        id: 'theme.mode.dark',
        label: labels.commandPalette.commands.themeModeDark,
        group: labels.commandPalette.groups.appearance,
        keywords: ['theme', 'night'],
        perform: () => setPreference('dark'),
      },
      ...config.palettes.map((palette) => ({
        id: `theme.palette.${palette.id}`,
        label: formatLabel(labels.commandPalette.commands.themePalette, {
          label: palette.label,
        }),
        group: labels.commandPalette.groups.appearance,
        keywords: ['color', 'theme', 'palette', palette.id],
        perform: () => setPalette(palette.id),
      })),
    ]

    return commands.registerMany([...moduleCommands, ...shellCommands])
  }, [
    canCheckUpdatesManually,
    checkForUpdates,
    commands,
    config,
    labels,
    navigateTo,
    setPalette,
    setPreference,
    toggleSidebar,
  ])

  const allShortcuts = useMemo<readonly ModuleShortcutDefinition[]>(
    () => [
      {
        id: 'shell.command-palette',
        label: labels.shortcutSheet.shortcuts.commandPalette,
        group: labels.shortcutSheet.groups.shell,
        hotkey: commandPaletteHotkey,
      },
      {
        id: 'shell.shortcuts',
        label: labels.shortcutSheet.shortcuts.showShortcuts,
        group: labels.shortcutSheet.groups.shell,
        hotkey: shortcutSheetHotkey,
      },
      {
        id: 'shell.toggle-sidebar',
        label: labels.shortcutSheet.shortcuts.toggleSidebar,
        group: labels.shortcutSheet.groups.shell,
        hotkey: toggleSidebarHotkey,
      },
      ...getModuleShortcuts(config),
    ],
    [config, labels],
  )

  const commandShortcut = (
    <HotkeyLabel hotkey={commandPaletteHotkey} isMacOS={isMacOS} />
  )

  return (
    <>
      {isMacOSWindowChrome ? (
        <div
          data-macos-titlebar=""
          data-app-chrome=""
          data-tauri-drag-region=""
          data-testid="macos-titlebar"
          aria-hidden="true"
        />
      ) : null}
      <AppSidebar
        config={config}
        activeModuleId={navigation.activeModuleId}
        activePath={navigation.activePath}
        isMacOSWindowChrome={isMacOSWindowChrome && !isFullscreen}
        variant={sidebarVariant}
        collapsible={sidebarCollapsible}
        showCommandPaletteButton={showSidebarCommandPaletteButton}
        commandShortcut={commandShortcut}
        sidebarSearchAction={sidebarSearchAction}
        onOpenCommandPalette={openCommandPalette}
        onNavigate={navigateTo}
        onToggleSidebar={handleFooterToggleSidebar}
        toggleButtonRef={footerToggleRef}
      />
      <SidebarInset render={<div />} className="overflow-hidden">
        {showHeader ? (
          <header
            className={cn(
              'flex h-(--header-height) shrink-0 items-center justify-between gap-3 border-b bg-background px-4',
              isMobile && 'gap-2 px-2',
            )}
            data-app-chrome=""
            data-tauri-drag-region={isMacOSWindowChrome ? '' : undefined}
            data-testid="app-shell-header"
          >
            <div
              className={cn(
                'flex min-w-0 items-center gap-3',
                isMobile && 'gap-2',
              )}
            >
              {showHeaderSidebarTrigger ? (
                <SidebarTrigger
                  ref={headerTriggerRef}
                  data-testid="header-sidebar-trigger"
                  className={cn('shrink-0', isMobile && 'size-11')}
                  aria-label={labels.appShell.toggleSidebarAriaLabel}
                  onClick={handleHeaderTriggerClick}
                />
              ) : null}
              {showBreadcrumbs ? (
                <Breadcrumb
                  className="min-w-0"
                  aria-label={labels.appShell.breadcrumbAriaLabel}
                >
                  <BreadcrumbList className="flex-nowrap">
                    <BreadcrumbItem className="hidden shrink-0 md:block">
                      <BreadcrumbLink render={<NavigationLink to="/" />}>
                        {navigation.breadcrumb[0]}
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden shrink-0 md:block" />
                    <BreadcrumbItem className="min-w-0">
                      <BreadcrumbPage className="block truncate">
                        {navigation.breadcrumb[1]}
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              ) : isMobile ? (
                <span
                  className="truncate text-sm font-medium text-foreground"
                  data-testid="mobile-header-title"
                >
                  {navigation.breadcrumb[1] || navigation.breadcrumb[0]}
                </span>
              ) : null}
            </div>

            {!isOnline || showHeaderCommandPaletteButton ? (
              <div className="flex shrink-0 items-center gap-2">
                {!isOnline && (
                  <span
                    role="status"
                    aria-live="polite"
                    aria-label={labels.appShell.offlineBadgeAriaLabel}
                    title={labels.appShell.offlineBadgeAriaLabel}
                    data-testid="offline-indicator"
                    className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                  >
                    <WifiOffIcon
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">
                      {labels.appShell.offlineBadge}
                    </span>
                  </span>
                )}
                {showHeaderCommandPaletteButton ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openCommandPalette}
                    aria-label={labels.appShell.openCommandPaletteAriaLabel}
                    data-testid="header-command-palette-button"
                    className="gap-2 text-muted-foreground"
                  >
                    <SearchIcon className="size-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {labels.appShell.commandsButton}
                    </span>
                    <Kbd>{commandShortcut}</Kbd>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </header>
        ) : (
          <>
            {showFloatingSidebarTrigger ? (
              <SidebarTrigger
                ref={headerTriggerRef}
                variant="outline"
                className="absolute top-3 left-3 z-20 bg-background/85 shadow-xs backdrop-blur-sm dark:bg-background/85"
                data-app-chrome=""
                data-testid="floating-sidebar-trigger"
                aria-label={labels.appShell.toggleSidebarAriaLabel}
                onClick={handleHeaderTriggerClick}
              />
            ) : null}
            {showFloatingOfflineBadge ? (
              <span
                role="status"
                aria-live="polite"
                aria-label={labels.appShell.offlineBadgeAriaLabel}
                title={labels.appShell.offlineBadgeAriaLabel}
                data-app-chrome=""
                data-testid="offline-indicator"
                className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-[color-mix(in_oklch,var(--destructive)_12%,var(--background))] px-2.5 py-1 text-xs font-medium text-destructive shadow-xs backdrop-blur-sm"
              >
                <WifiOffIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {labels.appShell.offlineBadge}
                </span>
              </span>
            ) : null}
          </>
        )}

        <main
          ref={mainRef}
          tabIndex={-1}
          className="page-content flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-none focus:outline-none [&_h1[tabindex='-1']]:focus:outline-none"
          data-slot="app-shell-main"
          data-scroll-restoration-id={APP_SHELL_MAIN_SCROLL_RESTORATION_ID}
          data-testid="app-shell-main"
        >
          <div
            data-slot="app-shell-main-inner"
            data-floating-clearance={needsFloatingTopClearance ? '' : undefined}
            className={cn(
              'flex flex-1 flex-col p-6 md:p-8',
              needsFloatingTopClearance && 'pt-14 md:pt-14',
            )}
          >
            {children}
          </div>
        </main>
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
          data-testid="route-announcer"
        >
          {routeAnnouncement}
        </div>
      </SidebarInset>

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        isMacOS={isMacOS}
      />
      <ShortcutSheet
        open={shortcutSheetOpen}
        onOpenChange={setShortcutSheetOpen}
        shortcuts={allShortcuts}
        isMacOS={isMacOS}
      />
    </>
  )
}
