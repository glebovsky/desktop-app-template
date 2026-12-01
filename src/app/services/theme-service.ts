import { builtInPalettes } from '@app/config/template-defaults'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = Exclude<ThemePreference, 'system'>
export type ThemePalette = string

export interface ThemePreferences {
  readonly preference: ThemePreference
  readonly palette: ThemePalette
}

export interface ThemeSnapshot extends ThemePreferences {
  readonly resolved: ResolvedTheme
}

export interface AppliedTheme {
  readonly resolved: ResolvedTheme
  readonly palette: ThemePalette
}

export interface ThemeApplyOptions {
  readonly viewTransition?: boolean
}

export interface ThemeEnvironment {
  readPreferences(): ThemePreferences | null
  writePreferences(preferences: ThemePreferences): boolean
  getSystemTheme(): ResolvedTheme
  subscribeToSystemTheme(listener: (theme: ResolvedTheme) => void): () => void
  applyTheme(theme: AppliedTheme, options?: ThemeApplyOptions): void
}

export interface CreateThemeServiceOptions {
  readonly defaultPalette?: ThemePalette
  readonly validPalettes?: readonly ThemePalette[]
}

export interface ThemeService {
  start(): void
  getSnapshot(): ThemeSnapshot
  setPreference(preference: ThemePreference): void
  setPalette(palette: ThemePalette): void
  subscribe(listener: () => void): () => void
}

const validPreferences = new Set<ThemePreference>(['light', 'dark', 'system'])
const fallbackPalettes = builtInPalettes.map((palette) => palette.id)

export function createThemeService(
  environment: ThemeEnvironment,
  options: CreateThemeServiceOptions = {},
): ThemeService {
  const defaultPalette = options.defaultPalette ?? 'default'
  const validPalettes = new Set<ThemePalette>(
    options.validPalettes ?? fallbackPalettes,
  )
  validPalettes.add(defaultPalette)

  let snapshot: ThemeSnapshot = {
    palette: defaultPalette,
    preference: 'system',
    resolved: environment.getSystemTheme(),
  }
  let started = false
  const subscribers = new Set<() => void>()

  const publish = (next: ThemeSnapshot, applyOptions?: ThemeApplyOptions) => {
    if (
      next.palette === snapshot.palette &&
      next.preference === snapshot.preference &&
      next.resolved === snapshot.resolved
    ) {
      return
    }

    const appearanceChanged =
      next.palette !== snapshot.palette || next.resolved !== snapshot.resolved
    snapshot = next
    environment.applyTheme(
      { palette: snapshot.palette, resolved: snapshot.resolved },
      {
        viewTransition: applyOptions?.viewTransition === true && appearanceChanged,
      },
    )
    for (const listener of subscribers) listener()
  }

  return {
    start() {
      if (started) return
      started = true

      const stored = environment.readPreferences()
      const palette =
        stored !== null && validPalettes.has(stored.palette)
          ? stored.palette
          : defaultPalette
      const preference =
        stored !== null && validPreferences.has(stored.preference)
          ? stored.preference
          : 'system'
      const resolved =
        preference === 'system' ? environment.getSystemTheme() : preference
      snapshot = { palette, preference, resolved }
      environment.applyTheme({ palette, resolved })

      environment.subscribeToSystemTheme((theme) => {
        if (snapshot.preference === 'system') {
          publish({
            palette: snapshot.palette,
            preference: 'system',
            resolved: theme,
          })
        }
      })
      for (const listener of subscribers) listener()
    },
    getSnapshot() {
      return snapshot
    },
    setPreference(preference) {
      if (!validPreferences.has(preference) || preference === snapshot.preference) {
        return
      }
      const next: ThemeSnapshot = {
        palette: snapshot.palette,
        preference,
        resolved:
          preference === 'system' ? environment.getSystemTheme() : preference,
      }
      environment.writePreferences({
        palette: next.palette,
        preference: next.preference,
      })
      publish(next, { viewTransition: true })
    },
    setPalette(palette) {
      if (!validPalettes.has(palette) || palette === snapshot.palette) return
      const next: ThemeSnapshot = {
        palette,
        preference: snapshot.preference,
        resolved: snapshot.resolved,
      }
      environment.writePreferences({
        palette: next.palette,
        preference: next.preference,
      })
      publish(next, { viewTransition: true })
    },
    subscribe(listener) {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
}
