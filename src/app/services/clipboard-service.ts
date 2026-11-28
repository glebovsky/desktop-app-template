export type ClipboardClearSupport = 'reliable' | 'best-effort' | 'unavailable'

export type ClipboardOperationResult =
  | { readonly status: 'completed' }
  | { readonly status: 'unavailable' }
  | { readonly status: 'failed' }

export interface ClipboardCapabilities {
  readonly write: 'available' | 'unavailable'
  readonly clear: ClipboardClearSupport
}

export interface ClipboardPlatformApi {
  writeText(value: string): Promise<ClipboardOperationResult>
  clear(): Promise<ClipboardOperationResult>
}

export interface ClipboardWriteOptions {
  /** Automatically clear the clipboard after this many milliseconds. */
  readonly clearAfterMs?: number
}

export interface ClipboardService {
  readonly capabilities: ClipboardCapabilities
  writeText(
    value: string,
    options?: ClipboardWriteOptions,
  ): Promise<ClipboardOperationResult>
  clear(): Promise<ClipboardOperationResult>
  cancelScheduledClear(): void
}

const failed: ClipboardOperationResult = { status: 'failed' }

export function createClipboardService(
  api: ClipboardPlatformApi,
  capabilities: ClipboardCapabilities,
): ClipboardService {
  let clearTimer: ReturnType<typeof setTimeout> | undefined

  const cancelScheduledClear = () => {
    if (clearTimer !== undefined) {
      clearTimeout(clearTimer)
      clearTimer = undefined
    }
  }

  return {
    capabilities,
    async writeText(value, options) {
      if (typeof value !== 'string' || value.length === 0) return failed

      cancelScheduledClear()

      try {
        const result = await api.writeText(value)
        if (
          result.status === 'completed' &&
          options?.clearAfterMs !== undefined &&
          options.clearAfterMs > 0
        ) {
          clearTimer = setTimeout(() => {
            clearTimer = undefined
            void api.clear().catch(() => {})
          }, options.clearAfterMs)
        }
        return result
      } catch {
        return failed
      }
    },
    async clear() {
      cancelScheduledClear()
      try {
        return await api.clear()
      } catch {
        return failed
      }
    },
    cancelScheduledClear,
  }
}
