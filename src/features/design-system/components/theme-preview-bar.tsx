import type {
  AppConfig,
  SidebarCollapsible,
  SidebarConfig,
  SidebarVariant,
} from '@app/modules/define-module'
import { useSidebarStyle } from '@app/preferences/use-sidebar-style'
import { useAppServices } from '@app/providers'
import { formatHotkey } from '@app/services/hotkey-service'
import type { ThemePreference } from '@app/services/theme-service'
import { useTheme } from '@app/theme/use-theme'
import { cn } from '@ui/lib/utils'
import { Button, buttonVariants } from '@ui/primitives/button'
import { Separator } from '@ui/primitives/separator'
import { toast } from '@ui/primitives/sonner'
import { NavigationLink } from '@ui/shell/navigation-link'
import { PageToolbar } from '@ui/shell/page-layout'
import {
  BellIcon,
  CommandIcon,
  KeyboardIcon,
  MonitorIcon,
  MoonIcon,
  PanelLeftIcon,
  RotateCcwIcon,
  SunIcon,
} from 'lucide-react'

import { appConfig } from '@/app.config'

const modeItems = [
  { value: 'system', label: 'System', icon: MonitorIcon },
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
] as const satisfies ReadonlyArray<{
  value: ThemePreference
  label: string
  icon: typeof MonitorIcon
}>

const sidebarVariantItems = [
  { value: 'inset', label: 'Inset' },
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'floating', label: 'Floating' },
] as const satisfies ReadonlyArray<{
  value: SidebarVariant
  label: string
}>

const sidebarCollapsibleItems = [
  { value: 'icon', label: 'Icon' },
  { value: 'offcanvas', label: 'Offcanvas' },
] as const satisfies ReadonlyArray<{
  value: SidebarCollapsible
  label: string
}>

interface ThemePreviewBarProps {
  readonly activeTab: 'foundations' | 'components' | 'typography'
  readonly showToastTriggers?: boolean
  readonly palettes?: AppConfig['palettes']
  readonly sidebarConfig?: SidebarConfig
}

export function ThemePreviewBar({
  activeTab,
  showToastTriggers = false,
  palettes = appConfig.palettes,
  sidebarConfig = appConfig.sidebar,
}: ThemePreviewBarProps) {
  const { palette, preference, setPalette, setPreference } = useTheme()
  const { commands, platform } = useAppServices()
  const {
    variant: activeSidebarVariant,
    collapsible: activeSidebarCollapsible,
    isOverridden: isSidebarOverridden,
    setVariant: setSidebarVariant,
    setCollapsible: setSidebarCollapsible,
    reset: resetSidebarStyle,
  } = useSidebarStyle(sidebarConfig)

  const commandShortcut = formatHotkey(
    { key: 'k', modifiers: ['primary'] },
    platform.isMacOS,
  )
  const shortcutKey = formatHotkey(
    { key: '/', modifiers: ['primary'] },
    platform.isMacOS,
  )

  return (
    <PageToolbar data-testid="theme-preview-bar">
      <div className="flex flex-wrap items-center gap-2">
        <nav
          className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
          aria-label="Design system views"
        >
          <NavigationLink
            to="/design-system"
            exact
            aria-current={activeTab === 'foundations' ? 'page' : undefined}
            className={cn(
              buttonVariants({
                variant: activeTab === 'foundations' ? 'secondary' : 'ghost',
                size: 'sm',
              }),
              'h-7 px-2.5 text-xs',
              activeTab === 'foundations' && 'bg-background shadow-xs',
            )}
          >
            Foundations
          </NavigationLink>
          <NavigationLink
            to="/design-system/components"
            exact
            aria-current={activeTab === 'components' ? 'page' : undefined}
            className={cn(
              buttonVariants({
                variant: activeTab === 'components' ? 'secondary' : 'ghost',
                size: 'sm',
              }),
              'h-7 px-2.5 text-xs',
              activeTab === 'components' && 'bg-background shadow-xs',
            )}
          >
            Components
          </NavigationLink>
          <NavigationLink
            to="/design-system/typography"
            exact
            aria-current={activeTab === 'typography' ? 'page' : undefined}
            className={cn(
              buttonVariants({
                variant: activeTab === 'typography' ? 'secondary' : 'ghost',
                size: 'sm',
              }),
              'h-7 px-2.5 text-xs',
              activeTab === 'typography' && 'bg-background shadow-xs',
            )}
          >
            Typography
          </NavigationLink>
        </nav>

        <Separator orientation="vertical" className="hidden h-5 sm:block" />

        <fieldset
          className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
          aria-label="Color mode"
        >
          {modeItems.map((item) => {
            const Icon = item.icon
            const isActive = preference === item.value
            return (
              <Button
                key={item.value}
                type="button"
                variant={isActive ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={isActive}
                onClick={() => setPreference(item.value)}
                className={cn(
                  'h-7 gap-1.5 px-2 text-xs',
                  isActive && 'bg-background shadow-xs',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </Button>
            )
          })}
        </fieldset>

        <fieldset
          className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
          aria-label="Color palette"
        >
          {palettes.map((item) => {
            const isActive = palette === item.id
            return (
              <Button
                key={item.id}
                type="button"
                variant={isActive ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={isActive}
                onClick={() => setPalette(item.id)}
                className={cn(
                  'h-7 gap-1.5 px-2 text-xs',
                  isActive && 'bg-background shadow-xs',
                )}
              >
                <span
                  data-palette={item.id}
                  data-testid={`palette-swatch-${item.id}`}
                  className="size-2.5 rounded-full border border-foreground/15"
                  style={{ backgroundColor: 'var(--accent)' }}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Button>
            )
          })}
        </fieldset>

        <Separator orientation="vertical" className="hidden h-5 lg:block" />

        <div className="flex flex-wrap items-center gap-1.5">
          <PanelLeftIcon
            className="hidden size-3.5 text-muted-foreground sm:block"
            aria-hidden="true"
          />
          <fieldset
            className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
            aria-label="Sidebar variant"
          >
            {sidebarVariantItems.map((item) => {
              const isActive = activeSidebarVariant === item.value
              return (
                <Button
                  key={item.value}
                  type="button"
                  variant={isActive ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={isActive}
                  data-testid={`sidebar-variant-${item.value}`}
                  onClick={() => setSidebarVariant(item.value)}
                  className={cn(
                    'h-7 px-2 text-xs',
                    isActive && 'bg-background shadow-xs',
                  )}
                >
                  {item.label}
                </Button>
              )
            })}
          </fieldset>

          <fieldset
            className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
            aria-label="Sidebar collapse mode"
          >
            {sidebarCollapsibleItems.map((item) => {
              const isActive = activeSidebarCollapsible === item.value
              return (
                <Button
                  key={item.value}
                  type="button"
                  variant={isActive ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={isActive}
                  data-testid={`sidebar-collapsible-${item.value}`}
                  onClick={() => setSidebarCollapsible(item.value)}
                  className={cn(
                    'h-7 px-2 text-xs',
                    isActive && 'bg-background shadow-xs',
                  )}
                >
                  {item.label}
                </Button>
              )
            })}
          </fieldset>

          {isSidebarOverridden ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Reset sidebar style to default"
              data-testid="preview-reset-sidebar-style"
              onClick={resetSidebarStyle}
              className="h-7 gap-1 px-2 text-xs text-muted-foreground"
            >
              <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs"
          onClick={() => void commands.execute('shell.open-command-palette')}
        >
          <CommandIcon className="size-3.5" aria-hidden="true" />
          <span>Palette</span>
          <kbd className="rounded border bg-muted px-1 py-0.25 font-mono text-[10px] text-muted-foreground">
            {commandShortcut}
          </kbd>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs"
          onClick={() => void commands.execute('shell.show-shortcuts')}
        >
          <KeyboardIcon className="size-3.5" aria-hidden="true" />
          <span>Shortcuts</span>
          <kbd className="rounded border bg-muted px-1 py-0.25 font-mono text-[10px] text-muted-foreground">
            {shortcutKey}
          </kbd>
        </Button>

        {showToastTriggers ? (
          <>
            <Separator orientation="vertical" className="hidden h-5 md:block" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() =>
                toast('Workspace synced', {
                  description: 'Design tokens are live across every surface.',
                })
              }
            >
              <BellIcon className="size-3.5" aria-hidden="true" />
              <span>Toast</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() =>
                toast.success('Tokens saved', {
                  description: 'Active palette updated with zero reload.',
                })
              }
            >
              Success
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-destructive hover:text-destructive"
              onClick={() =>
                toast.error('Conflict detected', {
                  description: 'File changed on disk since last read.',
                })
              }
            >
              Error
            </Button>
          </>
        ) : null}
      </div>
    </PageToolbar>
  )
}
