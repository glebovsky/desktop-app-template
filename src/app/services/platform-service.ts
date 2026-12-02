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
}
