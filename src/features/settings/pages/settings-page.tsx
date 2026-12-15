import { formatLabel } from '@app/config/shell-labels'
import { useShellLabels } from '@app/config/shell-labels-context'
import type {
  CommandPalettePlacement,
  SidebarCollapsible,
  SidebarVariant,
} from '@app/modules/define-module'
import { useGlassBackdrop } from '@app/preferences/use-glass-backdrop'
import { useHeaderChrome } from '@app/preferences/use-header-chrome'
import { useSidebarStyle } from '@app/preferences/use-sidebar-style'
import { useAppServices } from '@app/providers'
import type { ThemePalette, ThemePreference } from '@app/services/theme-service'
import type { UpdateState } from '@app/services/update-service'
import { useTheme } from '@app/theme/use-theme'
import { useUpdates } from '@app/updates/use-updates'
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
import { HotkeyLabel } from '@ui/shell/hotkey-label'
import {
  SettingsItem,
  SettingsItemGroup,
  SettingsPage,
  SettingsPageSection,
  SettingsPageTitle,
} from '@ui/shell/settings-layout'
import { RotateCcwIcon } from 'lucide-react'

import { appConfig } from '@/app.config'

const modeOptions = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] satisfies ReadonlyArray<{ value: ThemePreference; label: string }>

const sidebarVariantOptions = [
  { value: 'inset', label: 'Inset' },
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'floating', label: 'Floating' },
] satisfies ReadonlyArray<{ value: SidebarVariant; label: string }>

const sidebarCollapsibleOptions = [
  { value: 'icon', label: 'Icon rail' },
  { value: 'offcanvas', label: 'Offcanvas' },
] satisfies ReadonlyArray<{ value: SidebarCollapsible; label: string }>

const commandPalettePlacementOptions = [
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'header', label: 'Top bar' },
  { value: 'hidden', label: 'Hidden' },
] satisfies ReadonlyArray<{ value: CommandPalettePlacement; label: string }>

function formatDownloadingLabel(
  state: Extract<UpdateState, { status: 'downloading' }>,
  labels: ReturnType<typeof useShellLabels>['updates'],
): string {
  const { downloadedBytes, totalBytes } = state.progress
  if (totalBytes !== null && totalBytes > 0) {
    return formatLabel(labels.downloadingProgress, {
      percent: Math.min(
        100,
        Math.max(0, Math.round((downloadedBytes / totalBytes) * 100)),
      ),
    })
  }
  return labels.downloading
}

export function SettingsRoutePage() {
  const { palette, preference, setPalette, setPreference } = useTheme()
  const {
    backdrop: glassBackdrop,
    backdrops: glassBackdrops,
    setBackdrop: setGlassBackdrop,
  } = useGlassBackdrop(appConfig)
  const { platform } = useAppServices()
  const labels = useShellLabels()
  const {
    state: updateState,
    capabilities: updateCapabilities,
    checkForUpdates,
    applyUpdate,
  } = useUpdates()
  const {
    variant: sidebarVariant,
    collapsible: sidebarCollapsible,
    isOverridden: isSidebarOverridden,
    setVariant: setSidebarVariant,
    setCollapsible: setSidebarCollapsible,
    reset: resetSidebarStyle,
  } = useSidebarStyle(appConfig.sidebar)
  const {
    commandPalettePlacement,
    isCommandPalettePlacementOverridden,
    setCommandPalettePlacement,
    reset: resetHeaderChrome,
  } = useHeaderChrome(appConfig.header)

  const isUiOverridden =
    isSidebarOverridden || isCommandPalettePlacementOverridden
  const resetUiPreferences = () => {
    resetSidebarStyle()
    resetHeaderChrome()
  }

  const showDesktopUpdates =
    platform.kind === 'desktop' && updateCapabilities.canCheckManually

  const updateRow = (() => {
    if (!showDesktopUpdates) return null
    const updateLabels = labels.updates
    const versionPrefix = updateState.currentVersion
      ? `Version ${updateState.currentVersion}`
      : null
    const withVersion = (detail: string) =>
      versionPrefix ? `${versionPrefix} · ${detail}` : detail

    switch (updateState.status) {
      case 'unconfigured':
        return {
          description: withVersion(
            'Desktop auto-updates are not configured for this build.',
          ),
          action: (
            <span
              data-testid="settings-updates-unconfigured"
              className="rounded-md border bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground"
            >
              Not configured
            </span>
          ),
        }

      case 'available': {
        const detail = updateState.nextVersion
          ? formatLabel(updateLabels.desktopAvailableDescription, {
              version: updateState.nextVersion,
            })
          : updateLabels.desktopAvailableFallbackDescription
        return {
          description: withVersion(detail),
          action: (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                void applyUpdate()
              }}
              data-testid="settings-updates-action"
            >
              {updateLabels.desktopAction}
            </Button>
          ),
        }
      }

      case 'checking':
        return {
          description: withVersion(updateLabels.checking),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              data-testid="settings-updates-action"
            >
              {updateLabels.checking}
            </Button>
          ),
        }

      case 'downloading': {
        const downloadingLabel = formatDownloadingLabel(
          updateState,
          updateLabels,
        )
        return {
          description: withVersion(downloadingLabel),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              data-testid="settings-updates-action"
            >
              {downloadingLabel}
            </Button>
          ),
        }
      }

      case 'installing':
        return {
          description: withVersion(updateLabels.installing),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              data-testid="settings-updates-action"
            >
              {updateLabels.installing}
            </Button>
          ),
        }

      case 'up-to-date':
        return {
          description: withVersion(updateLabels.upToDate),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void checkForUpdates({ manual: true })
              }}
              data-testid="settings-updates-action"
            >
              {updateLabels.checkForUpdates}
            </Button>
          ),
        }

      case 'error':
        return {
          description: withVersion(
            updateState.message || updateLabels.errorTitle,
          ),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void checkForUpdates({ manual: true })
              }}
              data-testid="settings-updates-action"
            >
              {updateLabels.checkForUpdates}
            </Button>
          ),
        }

      case 'idle':
        return {
          description: withVersion('Check for newer desktop releases.'),
          action: (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void checkForUpdates({ manual: true })
              }}
              data-testid="settings-updates-action"
            >
              {updateLabels.checkForUpdates}
            </Button>
          ),
        }
    }
  })()

  const paletteOptions = appConfig.palettes.map((item) => ({
    value: item.id,
    label: item.label,
  }))
  const activePaletteOption =
    paletteOptions.find((option) => option.value === palette) ??
    paletteOptions[0]

  return (
    <SettingsPage>
      <SettingsPageTitle title="Settings" />
      <SettingsPageSection
        title="Appearance"
        description={`Customize the look and feel of ${appConfig.name}.`}
      >
        <SettingsItemGroup>
          <SettingsItem
            title="Color theme"
            description={`Choose the color palette ${appConfig.name} uses on this device.`}
            action={
              <Select
                items={paletteOptions}
                value={palette}
                onValueChange={(value) => {
                  if (value) setPalette(value as ThemePalette)
                }}
              >
                <SelectTrigger
                  aria-label="Color theme"
                  className="focus-visible:ring-foreground"
                >
                  <SelectValue>
                    <span className="inline-flex items-center gap-2">
                      <span
                        data-palette={activePaletteOption?.value ?? palette}
                        data-testid={`settings-palette-trigger-swatch-${activePaletteOption?.value ?? palette}`}
                        className="size-2.5 shrink-0 rounded-full border border-foreground/15"
                        style={{ backgroundColor: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                      <span>{activePaletteOption?.label ?? palette}</span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="w-auto min-w-48">
                  <SelectGroup>
                    {paletteOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            data-palette={option.value}
                            data-testid={`settings-palette-swatch-${option.value}`}
                            className="size-2.5 shrink-0 rounded-full border border-foreground/15"
                            style={{ backgroundColor: 'var(--accent)' }}
                            aria-hidden="true"
                          />
                          <span>{option.label}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            }
          />
          {palette === 'glass' ? (
            <SettingsItem
              title="Ambient gradient"
              description="Choose the background gradient fill behind frosted glass surfaces."
              className="sm:flex-col sm:items-stretch sm:gap-3"
              action={
                <fieldset
                  aria-label="Ambient gradient"
                  data-testid="settings-glass-backdrop-picker"
                  className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5"
                >
                  {glassBackdrops.map((item) => {
                    const isActive = glassBackdrop === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isActive}
                        data-testid={`settings-glass-backdrop-${item.id}`}
                        onClick={() => setGlassBackdrop(item.id)}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                          isActive
                            ? 'border-foreground/30 bg-secondary text-foreground shadow-xs'
                            : 'border-border bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                        )}
                      >
                        <span
                          data-glass-backdrop={item.id}
                          className="size-4 shrink-0 rounded-[4px] border border-foreground/15"
                          style={{ backgroundImage: 'var(--glass-swatch)' }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    )
                  })}
                </fieldset>
              }
            />
          ) : null}
          <SettingsItem
            title="Mode"
            description={`Choose whether ${appConfig.name} follows your system, light, or dark mode.`}
            action={
              <Select
                items={modeOptions}
                value={preference}
                onValueChange={(value) => {
                  if (value) setPreference(value as ThemePreference)
                }}
              >
                <SelectTrigger
                  aria-label="Mode"
                  className="focus-visible:ring-foreground"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {modeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            }
          />
        </SettingsItemGroup>
      </SettingsPageSection>

      <SettingsPageSection
        title="UI"
        description={`Configure navigation layout, sidebar behavior, and header controls for ${appConfig.name}.`}
      >
        <SettingsItemGroup>
          <SettingsItem
            title="Sidebar style"
            description="Choose how the navigation sidebar frames the workspace."
            action={
              <Select
                items={sidebarVariantOptions}
                value={sidebarVariant}
                onValueChange={(value) => {
                  if (value) setSidebarVariant(value as SidebarVariant)
                }}
              >
                <SelectTrigger
                  aria-label="Sidebar style"
                  className="focus-visible:ring-foreground"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sidebarVariantOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            }
          />
          <SettingsItem
            title="Sidebar collapse"
            description="Choose whether collapsing shrinks the sidebar into an icon rail or hides it offscreen."
            action={
              <Select
                items={sidebarCollapsibleOptions}
                value={sidebarCollapsible}
                onValueChange={(value) => {
                  if (value) setSidebarCollapsible(value as SidebarCollapsible)
                }}
              >
                <SelectTrigger
                  aria-label="Sidebar collapse"
                  className="focus-visible:ring-foreground"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sidebarCollapsibleOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            }
          />
          <SettingsItem
            title="Command palette button"
            description={
              <>
                Choose where to show the search/commands button.{' '}
                <Kbd className="align-middle">
                  <HotkeyLabel
                    hotkey={{ key: 'k', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </Kbd>{' '}
                always remains available.
              </>
            }
            action={
              <Select
                items={commandPalettePlacementOptions}
                value={commandPalettePlacement}
                onValueChange={(value) => {
                  if (value) {
                    setCommandPalettePlacement(value as CommandPalettePlacement)
                  }
                }}
              >
                <SelectTrigger
                  aria-label="Command palette button"
                  data-testid="settings-command-palette-button"
                  className="focus-visible:ring-foreground"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {commandPalettePlacementOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            }
          />
        </SettingsItemGroup>
        {isUiOverridden ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetUiPreferences}
              data-testid="settings-reset-sidebar-style"
              className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
            >
              <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              <span>Reset to default</span>
            </Button>
          </div>
        ) : null}
      </SettingsPageSection>

      <SettingsPageSection
        title="Environment"
        description="Runtime details reported by the active platform adapter."
      >
        <SettingsItemGroup>
          <SettingsItem
            title="Runtime"
            description="Active host adapter providing file, clipboard, and window services."
            action={
              <span className="rounded-md border bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
                {platform.kind}
              </span>
            }
          />
          {updateRow ? (
            <SettingsItem
              title="Updates"
              description={updateRow.description}
              action={updateRow.action}
            />
          ) : null}
        </SettingsItemGroup>
      </SettingsPageSection>
    </SettingsPage>
  )
}
