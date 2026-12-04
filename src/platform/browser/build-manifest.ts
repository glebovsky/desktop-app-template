import type { BuildManifest } from '@app/services/platform-service'

function resolveManifestUrl(baseUrl: string): string {
  return baseUrl.endsWith('/')
    ? `${baseUrl}version.json`
    : `${baseUrl}/version.json`
}

function parseBuildManifest(value: unknown): BuildManifest {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Build manifest response is not a JSON object')
  }
  const record = value as Record<string, unknown>
  const buildId =
    typeof record.buildId === 'string' ? record.buildId.trim() : ''
  const version =
    typeof record.version === 'string' ? record.version.trim() : ''
  const builtAt =
    typeof record.builtAt === 'string' ? record.builtAt.trim() : ''

  if (!buildId || !version || !builtAt) {
    throw new Error('Build manifest is missing required fields')
  }

  return { buildId, version, builtAt }
}

export interface FetchBuildManifestOptions {
  readonly baseUrl?: string
  readonly fetch?: typeof fetch
  readonly signal?: AbortSignal
}

export async function fetchBuildManifest(
  options: FetchBuildManifestOptions = {},
): Promise<BuildManifest> {
  const fetchFn: typeof fetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const url = resolveManifestUrl(
    options.baseUrl ?? import.meta.env.BASE_URL ?? '/',
  )
  const response = await fetchFn(url, {
    cache: 'no-store',
    signal: options.signal,
  })
  if (!response.ok) {
    throw new Error(`Failed to load build manifest (HTTP ${response.status})`)
  }
  return parseBuildManifest(await response.json())
}
