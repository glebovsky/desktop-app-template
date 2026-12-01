import type {
  ClipboardCapabilities,
  ClipboardOperationResult,
  ClipboardPlatformApi,
} from '@app/services/clipboard-service'

export interface NativeBrowserClipboardApi extends ClipboardPlatformApi {
  readonly capabilities: ClipboardCapabilities
}

interface NativeBrowserClipboard {
  writeText(value: string): Promise<void>
}

export interface NativeBrowserClipboardEnvironment {
  readonly clipboard?: NativeBrowserClipboard
}

function unavailableError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'NotAllowedError' ||
      error.name === 'SecurityError' ||
      error.name === 'NotSupportedError')
  )
}

export function createNativeBrowserClipboardApi(
  environment: NativeBrowserClipboardEnvironment = globalThis.navigator,
): NativeBrowserClipboardApi {
  const { clipboard } = environment
  const capabilities: ClipboardCapabilities = clipboard
    ? { write: 'available', clear: 'best-effort' }
    : { write: 'unavailable', clear: 'unavailable' }

  const write = async (value: string): Promise<ClipboardOperationResult> => {
    if (!clipboard) return { status: 'unavailable' }

    try {
      await clipboard.writeText(value)
      return { status: 'completed' }
    } catch (error) {
      return unavailableError(error)
        ? { status: 'unavailable' }
        : { status: 'failed' }
    }
  }

  return {
    capabilities,
    writeText: write,
    clear: () => write(''),
  }
}
