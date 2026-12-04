export type PlatformKind = 'browser' | 'desktop'

export interface BuildManifest {
  readonly buildId: string
  readonly version: string
  readonly builtAt: string
}

export interface PlatformService {
  readonly kind: PlatformKind
  readonly isMacOS: boolean
  prefersReducedMotion(): boolean
  subscribeReducedMotion(listener: (reduced: boolean) => void): () => void
  subscribeOpenSettings(listener: () => void): () => void
  subscribeCheckForUpdates(listener: () => void): () => void
  isFullscreen(): Promise<boolean>
  subscribeFullscreenChange(listener: (fullscreen: boolean) => void): () => void
  revealWindow(): Promise<void>
  getBuildManifest(signal?: AbortSignal): Promise<BuildManifest>
  /**
   * Opens an `https:` or `mailto:` URL outside the app: a new tab in the
   * browser, the system default handler on desktop. Never throws.
   *
   * - `false`: the URL was rejected (not `https:` or `mailto:`, malformed, or
   *   over 2048 bytes), or the platform reported a failure. On desktop that
   *   covers the Rust check, the rate limit, and a system opener that failed.
   * - `true`: the request was handed to the platform. It does not prove that
   *   anything opened.
   *
   * A browser cannot report a blocked popup. The tab opens with `noopener`,
   * and `window.open` then returns `null` whether the tab opened or the
   * popup blocker stopped it. Call this from a user gesture such as a click
   * handler, where browsers allow popups.
   */
  openExternal(url: string): Promise<boolean>
}
