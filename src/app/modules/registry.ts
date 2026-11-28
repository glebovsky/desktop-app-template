import type {
  AppConfig,
  AppModuleDefinition,
  ModuleShortcutDefinition,
} from './define-module'

export interface ShellNavigationState {
  readonly activeModuleId: string
  readonly activePath: string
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
): { readonly module: AppModuleDefinition; readonly label: string } {
  const normalized = normalizePathname(pathname)

  for (const module of modules) {
    const child = module.children?.find(
      (item) => normalizePathname(item.path) === normalized,
    )
    if (child) {
      return {
        module,
        label:
          child.label === module.label
            ? module.label
            : `${module.label} / ${child.label}`,
      }
    }
  }

  const exact = modules.find(
    (module) => normalizePathname(module.path) === normalized,
  )
  if (exact) return { module: exact, label: exact.label }

  const prefixMatch = modules
    .filter((module) => module.path !== '/')
    .sort((left, right) => right.path.length - left.path.length)
    .find((module) =>
      normalized.startsWith(`${normalizePathname(module.path)}/`),
    )

  const resolved = prefixMatch ?? modules[0]
  return { module: resolved, label: resolved.label }
}

export function getShellNavigation(
  pathname: string,
  config: AppConfig,
): ShellNavigationState {
  const { module: activeModule, label } = resolveActiveModule(
    pathname,
    config.modules,
  )

  return {
    activeModuleId: activeModule.id,
    activePath: normalizePathname(pathname),
    activeModule,
    breadcrumb: [config.name, label],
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
