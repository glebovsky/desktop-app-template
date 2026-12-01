import type {
  SidebarCollapsible,
  SidebarVariant,
} from '@app/modules/define-module'
import { useSidebarStyle } from '@app/preferences/use-sidebar-style'
import { useAppServices } from '@app/providers'
import type { ThemePalette, ThemePreference } from '@app/services/theme-service'
import { useTheme } from '@app/theme/use-theme'
import { Button } from '@ui/primitives/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui/primitives/select'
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

export function SettingsRoutePage() {
  const { palette, preference, setPalette, setPreference } = useTheme()
  const { platform } = useAppServices()
  const {
    variant: sidebarVariant,
    collapsible: sidebarCollapsible,
    isOverridden: isSidebarOverridden,
    setVariant: setSidebarVariant,
    setCollapsible: setSidebarCollapsible,
    reset: resetSidebarStyle,
  } = useSidebarStyle(appConfig.sidebar)

  const paletteOptions = appConfig.palettes.map((item) => ({
    value: item.id,
    label: item.label,
  }))

  return (
    <SettingsPage centered>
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
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {paletteOptions.map((option) => (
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
        description={`Configure navigation layout and sidebar behavior for ${appConfig.name}.`}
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
        </SettingsItemGroup>
        {isSidebarOverridden ? (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetSidebarStyle}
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
        </SettingsItemGroup>
      </SettingsPageSection>
    </SettingsPage>
  )
}
