import { useAppServices } from '@app/providers'
import type { ThemePalette, ThemePreference } from '@app/services/theme-service'
import { useTheme } from '@app/theme/use-theme'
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

import { appConfig } from '@/app.config'

const modeOptions = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] satisfies ReadonlyArray<{ value: ThemePreference; label: string }>

export function SettingsRoutePage() {
  const { palette, preference, setPalette, setPreference } = useTheme()
  const { platform } = useAppServices()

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
