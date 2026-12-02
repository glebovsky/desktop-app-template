import { builtInPalettes } from '@app/config/template-defaults'
import type {
  AppliedTheme,
  ResolvedTheme,
  ThemeEnvironment,
  ThemePalette,
  ThemePreferences,
} from '@app/services/theme-service'
import { z } from 'zod'
import {
  canStartBrowserViewTransition,
  startBrowserViewTransition,
} from './native-browser-view-transition'

const themeQuery = '(prefers-color-scheme: dark)'
const fallbackPalettes = builtInPalettes.map((palette) => palette.id)

const themeModeSchema = z.enum(['light', 'dark', 'system'])
const storedThemeEnvelope = z.object({
  version: z.literal(1),
  appearance: z
    .object({
      palette: z.string().optional(),
      mode: themeModeSchema.optional(),
    })
    .optional(),
})

export interface NativeBrowserThemeOptions {
  readonly storagePrefix?: string
  readonly defaultPalette?: ThemePalette
  readonly validPalettes?: readonly ThemePalette[]
}

function getBrowserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function subscribeToMediaQuery(
  mediaQuery: MediaQueryList,
  listener: (theme: ResolvedTheme) => void,
): () => void {
  const onChange = (event: MediaQueryListEvent) =>
    listener(event.matches ? 'dark' : 'light')
  mediaQuery.addEventListener('change', onChange)
  return () => mediaQuery.removeEventListener('change', onChange)
}

function applyDocumentTheme(root: HTMLElement, theme: AppliedTheme) {
  root.dataset.palette = theme.palette
  root.classList.toggle('dark', theme.resolved === 'dark')
  root.style.colorScheme = theme.resolved
}

function applyDocumentThemeWithViewTransition(
  root: HTMLElement,
  theme: AppliedTheme,
) {
  if (!canStartBrowserViewTransition()) {
    applyDocumentTheme(root, theme)
    return
  }

  root.dataset.themeTransition = ''
  const transition = startBrowserViewTransition(() =>
    applyDocumentTheme(root, theme),
  )
  const clearTransitionMarker = () => delete root.dataset.themeTransition

  if (transition) {
    void transition.finished.then(clearTransitionMarker, clearTransitionMarker)
  } else {
    clearTransitionMarker()
  }
}

export function createNativeBrowserThemeEnvironment(
  options: NativeBrowserThemeOptions = {},
): ThemeEnvironment {
  const storageKey = `${options.storagePrefix ?? 'app'}.theme.v1`
  const defaultPalette = options.defaultPalette ?? 'default'
  const validPalettes = new Set<ThemePalette>(
    options.validPalettes ?? fallbackPalettes,
  )
  validPalettes.add(defaultPalette)

  return {
    readPreferences: () => {
      const storage = getBrowserStorage()
      if (!storage) return null

      let raw: string | null
      try {
        raw = storage.getItem(storageKey)
      } catch {
        return null
      }
      if (raw === null) return null

      try {
        const parsed: unknown = JSON.parse(raw)
        const envelope = storedThemeEnvelope.safeParse(parsed).data
        if (!envelope) return null

        const storedPalette = envelope.appearance?.palette
        const palette =
          storedPalette && validPalettes.has(storedPalette)
            ? storedPalette
            : defaultPalette
        const preference = envelope.appearance?.mode ?? 'system'
        return { palette, preference }
      } catch {
        return null
      }
    },
    writePreferences: (preferences: ThemePreferences) => {
      const storage = getBrowserStorage()
      if (!storage) return false

      try {
        storage.setItem(
          storageKey,
          JSON.stringify({
            version: 1,
            appearance: {
              palette: preferences.palette,
              mode: preferences.preference,
            },
          }),
        )
        return true
      } catch {
        return false
      }
    },
    getSystemTheme: () =>
      window.matchMedia(themeQuery).matches ? 'dark' : 'light',
    subscribeToSystemTheme: (listener) =>
      subscribeToMediaQuery(window.matchMedia(themeQuery), listener),
    applyTheme: (theme, applyOptions) => {
      if (applyOptions?.viewTransition) {
        applyDocumentThemeWithViewTransition(document.documentElement, theme)
      } else {
        applyDocumentTheme(document.documentElement, theme)
      }
    },
  }
}
