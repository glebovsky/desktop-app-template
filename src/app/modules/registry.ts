import type {
  AppConfig,
  AppModuleDefinition,
  ModuleShortcutDefinition,
} from './define-module'

export interface ShellNavigationState {
  readonly activeModuleId: string
  readonly activeModule: AppModuleDefinition
  readonly breadcrumb: readonly [string, string]
}

function normalizePathname(pathname: string): string {
  const trimmed = pathname.trim()
  if (trimmed === '' || trimmed === '/') return '/'
  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed
}

function resolveActiveModule(
  pathname: string,
  modules: readonly AppModuleDefinition[],
): AppModuleDefinition {
  const normalized = normalizePathname(pathname)
  const exact = modules.find(
    (module) => normalizePathname(module.path) === normalized,
  )
  if (exact) return exact

  const prefixMatch = modules
    .filter((module) => module.path !== '/')
    .sort((left, right) => right.path.length - left.path.length)
    .find((module) =>
      normalized.startsWith(`${normalizePathname(module.path)}/`),
    )

  return prefixMatch ?? modules[0]
}

export function getShellNavigation(
  pathname: string,
  config: AppConfig,
): ShellNavigationState {
  const activeModule = resolveActiveModule(pathname, config.modules)

  return {
    activeModuleId: activeModule.id,
    activeModule,
    breadcrumb: [config.name, activeModule.label],
  }
}

export function getNavigationGroups(config: AppConfig): {
  readonly primary: readonly AppModuleDefinition[]
  readonly secondary: readonly AppModuleDefinition[]
} {
  return {
    primary: config.modules.filter((module) => module.navGroup === 'primary'),
    secondary: config.modules.filter(
      (module) => module.navGroup === 'secondary',
    ),
  }
}

export function getModuleShortcuts(
  config: AppConfig,
): readonly ModuleShortcutDefinition[] {
  return config.modules.flatMap((module) => module.shortcuts ?? [])
}
