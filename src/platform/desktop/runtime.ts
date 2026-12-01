/** Kept at the platform boundary; feature code must not inspect Tauri globals. */
export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function isMacOSDesktopRuntime(): boolean {
  return (
    isDesktopRuntime() &&
    typeof navigator !== 'undefined' &&
    navigator.userAgent.includes('Macintosh')
  )
}
