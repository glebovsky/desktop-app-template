export type PlatformKind = 'browser' | 'desktop'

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
  /**
   * Opens an `https:` or `mailto:` URL outside the app: a new tab in the
   * browser, the system default handler on desktop. Resolves `false` when the
   * URL is rejected or the open fails. Never throws.
   */
  openExternal(url: string): Promise<boolean>
}
