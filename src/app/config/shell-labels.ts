import rawDefaultShellLabels from './default-shell-labels.json'

export type DeepPartial<T> = {
  readonly [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K]
}

export interface ShellLabels {
  readonly appShell: {
    readonly breadcrumbAriaLabel: string
    readonly notFoundBreadcrumb: string
    readonly toggleSidebarAriaLabel: string
    readonly commandsButton: string
    readonly openCommandPaletteAriaLabel: string
    readonly loadingPageAriaLabel: string
    readonly routeAnnouncement: string
    readonly offlineBadge: string
    readonly offlineBadgeAriaLabel: string
  }
  readonly sidebar: {
    readonly toggleSubmenuAriaLabel: string
  }
  readonly commandPalette: {
    readonly title: string
    readonly description: string
    readonly searchPlaceholder: string
    readonly searchAriaLabel: string
    readonly closeAriaLabel: string
    readonly closeKeyHint: string
    readonly listAriaLabel: string
    readonly empty: string
    readonly groups: {
      readonly shell: string
      readonly appearance: string
    }
    readonly commands: {
      readonly openCommandPalette: string
      readonly toggleSidebar: string
      readonly showShortcuts: string
      readonly themeModeSystem: string
      readonly themeModeLight: string
      readonly themeModeDark: string
      readonly themePalette: string
    }
  }
  readonly shortcutSheet: {
    readonly title: string
    readonly description: string
    readonly closeAriaLabel: string
    readonly defaultGroup: string
    readonly groups: {
      readonly shell: string
    }
    readonly shortcuts: {
      readonly commandPalette: string
      readonly showShortcuts: string
      readonly toggleSidebar: string
    }
  }
  readonly errorBoundary: {
    readonly title: string
    readonly description: string
    readonly unknownError: string
    readonly retry: string
  }
  readonly notFound: {
    readonly title: string
    readonly description: string
    readonly backHome: string
  }
  readonly navUser: {
    readonly upgradeToPro: string
    readonly account: string
    readonly billing: string
    readonly notifications: string
    readonly logOut: string
    readonly placeholderDescription: string
  }
  readonly sidebarHeaderSwitcher: {
    readonly menuLabel: string
  }
  readonly updates: {
    readonly checkForUpdates: string
    readonly checking: string
    readonly upToDate: string
    readonly upToDateDescription: string
    readonly webAvailableTitle: string
    readonly webAvailableDescription: string
    readonly webAvailableVersionDescription: string
    readonly webAction: string
    readonly desktopAvailableTitle: string
    readonly desktopAvailableDescription: string
    readonly desktopAvailableFallbackDescription: string
    readonly desktopAction: string
    readonly downloading: string
    readonly downloadingProgress: string
    readonly installing: string
    readonly errorTitle: string
    readonly dismiss: string
  }
  readonly closeGuard: {
    readonly title: string
    readonly description: string
    readonly discard: string
    readonly keepEditing: string
  }
}

export type ShellLabelsOverride = DeepPartial<ShellLabels>

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const entry of Object.values(value)) {
      deepFreeze(entry)
    }
  }
  return value
}

/**
 * Upstream-synced default English labels and `aria-label`s for `src/ui/shell/**`,
 * loaded from `src/app/config/default-shell-labels.json`. Downstream apps
 * override any subset via `labels` in `defineAppConfig()`.
 */
export const defaultShellLabels: ShellLabels = deepFreeze(rawDefaultShellLabels)

const resolvedLabelsCache = new WeakSet<object>([defaultShellLabels])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function mergeBranch<T extends Record<string, unknown>>(
  base: T,
  override?: Record<string, unknown>,
): T {
  if (!override) {
    return base
  }

  const result: Record<string, unknown> = {}
  for (const key of Object.keys(base)) {
    const baseValue = base[key]
    const overrideValue = Object.hasOwn(override, key)
      ? override[key]
      : undefined

    if (isPlainObject(baseValue)) {
      result[key] = isPlainObject(overrideValue)
        ? mergeBranch(baseValue, overrideValue)
        : baseValue
    } else if (typeof overrideValue === 'string') {
      result[key] = overrideValue
    } else {
      result[key] = baseValue
    }
  }

  return Object.freeze(result) as T
}

/**
 * Deep-merges partial shell label overrides onto `defaultShellLabels`, ignoring
 * `undefined` entries so new upstream label keys automatically fall back to English.
 */
export function resolveShellLabels(
  override?: ShellLabelsOverride,
): ShellLabels {
  if (!override) {
    return defaultShellLabels
  }
  if (resolvedLabelsCache.has(override)) {
    return override as ShellLabels
  }

  const merged = mergeBranch(
    defaultShellLabels as unknown as Record<string, unknown>,
    override as Record<string, unknown>,
  ) as unknown as ShellLabels
  resolvedLabelsCache.add(merged)
  return merged
}

/**
 * Replaces `{placeholder}` tokens in a shell label template with provided values.
 * Unknown placeholders are left untouched.
 */
export function formatLabel(
  template: string,
  params?: Readonly<Record<string, string | number>>,
): string {
  if (!params) {
    return template
  }

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (!Object.hasOwn(params, key)) {
      return match
    }
    const value = params[key]
    return value === undefined ? match : String(value)
  })
}
