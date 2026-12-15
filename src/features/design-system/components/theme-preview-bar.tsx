import type {
  AppConfig,
  SidebarCollapsible,
  SidebarConfig,
  SidebarVariant,
} from '@app/modules/define-module'
import { useGlassBackdrop } from '@app/preferences/use-glass-backdrop'
import { useSidebarStyle } from '@app/preferences/use-sidebar-style'
import { useAppServices } from '@app/providers'
import type { ThemePalette, ThemePreference } from '@app/services/theme-service'
import { useTheme } from '@app/theme/use-theme'
import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import { Kbd } from '@ui/primitives/kbd'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/primitives/select'
import { Separator } from '@ui/primitives/separator'
import { toast } from '@ui/primitives/sonner'
import { HotkeyLabel } from '@ui/shell/hotkey-label'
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
  readonly showToastTriggers?: boolean
  readonly palettes?: AppConfig['palettes']
  readonly glassBackdrops?: AppConfig['glassBackdrops']
  readonly defaultGlassBackdrop?: AppConfig['defaultGlassBackdrop']
  readonly sidebarConfig?: SidebarConfig
}

export function ThemePreviewBar({
  showToastTriggers = false,
  palettes = appConfig.palettes,
  glassBackdrops = appConfig.glassBackdrops,
  defaultGlassBackdrop = appConfig.defaultGlassBackdrop,
  sidebarConfig = appConfig.sidebar,
}: ThemePreviewBarProps = {}) {
  const { palette, preference, setPalette, setPreference } = useTheme()
  const {
    backdrop: glassBackdrop,
    backdrops: resolvedGlassBackdrops,
    setBackdrop: setGlassBackdrop,
  } = useGlassBackdrop({ glassBackdrops, defaultGlassBackdrop })
  const { commands, platform } = useAppServices()
  const {
    variant: activeSidebarVariant,
    collapsible: activeSidebarCollapsible,
    isOverridden: isSidebarOverridden,
    setVariant: setSidebarVariant,
    setCollapsible: setSidebarCollapsible,
    reset: resetSidebarStyle,
  } = useSidebarStyle(sidebarConfig)

  const paletteOptions = palettes.map((item) => ({
    value: item.id,
    label: item.label,
  }))
  const activePalette =
    palettes.find((item) => item.id === palette) ?? palettes[0]

  return (
    <PageToolbar data-testid="theme-preview-bar">
      <div className="flex flex-wrap items-center gap-2">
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

        <Select
          items={paletteOptions}
          value={palette}
          onValueChange={(value) => {
            if (value) setPalette(value as ThemePalette)
          }}
        >
          <SelectTrigger
            aria-label="Color palette"
            data-testid="palette-select-trigger"
            className="gap-1.5 bg-muted/50 px-2.5 text-xs data-[size=default]:h-8.5"
          >
            <SelectValue>
              <span className="inline-flex items-center gap-1.5">
                <span
                  data-palette={activePalette?.id ?? palette}
                  data-testid={`palette-trigger-swatch-${activePalette?.id ?? palette}`}
                  className="size-2.5 shrink-0 rounded-full border border-foreground/15"
                  style={{ backgroundColor: 'var(--accent)' }}
                  aria-hidden="true"
                />
                <span>{activePalette?.label ?? palette}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" className="w-auto min-w-48">
            <SelectGroup>
              {palettes.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span className="inline-flex items-center gap-2">
                    <span
                      data-palette={item.id}
                      data-testid={`palette-swatch-${item.id}`}
                      className="size-2.5 shrink-0 rounded-full border border-foreground/15"
                      style={{ backgroundColor: 'var(--accent)' }}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        {palette === 'glass' ? (
          <fieldset
            aria-label="Ambient gradient"
            data-testid="preview-glass-backdrop-picker"
            className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5"
          >
            {resolvedGlassBackdrops.map((item) => {
              const isActive = glassBackdrop === item.id
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant={isActive ? 'secondary' : 'ghost'}
                  size="sm"
                  title={item.label}
                  aria-label={`Ambient gradient: ${item.label}`}
                  aria-pressed={isActive}
                  data-testid={`preview-glass-backdrop-${item.id}`}
                  onClick={() => setGlassBackdrop(item.id)}
                  className={cn(
                    'h-7 w-7 p-0',
                    isActive && 'bg-background shadow-xs',
                  )}
                >
                  <span
                    data-glass-backdrop={item.id}
                    className="size-4 rounded-[4px] border border-foreground/15"
                    style={{ backgroundImage: 'var(--glass-swatch)' }}
                    aria-hidden="true"
                  />
                </Button>
              )
            })}
          </fieldset>
        ) : null}

        <Separator
          orientation="vertical"
          className="hidden h-5 data-vertical:self-center xl:block"
        />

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
          <Kbd>
            <HotkeyLabel
              hotkey={{ key: 'k', modifiers: ['primary'] }}
              isMacOS={platform.isMacOS}
            />
          </Kbd>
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
          <Kbd>
            <HotkeyLabel
              hotkey={{ key: '/', modifiers: ['primary'] }}
              isMacOS={platform.isMacOS}
            />
          </Kbd>
        </Button>

        {showToastTriggers ? (
          <>
            <Separator
              orientation="vertical"
              className="hidden h-5 data-vertical:self-center md:block"
            />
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
