import type {
  ClipboardCapabilities,
  ClipboardOperationResult,
  ClipboardPlatformApi,
} from '@app/services/clipboard-service'
import {
  clear as tauriClear,
  writeText as tauriWriteText,
} from '@tauri-apps/plugin-clipboard-manager'
import { isDesktopRuntime } from './runtime'

export interface TauriClipboardNativeApi {
  readonly writeText?: (value: string) => Promise<void>
  readonly clear?: () => Promise<void>
}

export interface CreateTauriClipboardApiOptions {
  readonly native?: TauriClipboardNativeApi
}

const nativeClipboard: TauriClipboardNativeApi = {
  writeText: tauriWriteText,
  clear: tauriClear,
}

const unavailable: ClipboardOperationResult = { status: 'unavailable' }
const completed: ClipboardOperationResult = { status: 'completed' }
const failed: ClipboardOperationResult = { status: 'failed' }

function capabilitiesFor(
  native: TauriClipboardNativeApi | undefined,
): ClipboardCapabilities {
  return {
    write: native?.writeText ? 'available' : 'unavailable',
    clear: native?.clear ? 'reliable' : 'unavailable',
  }
}

function defaultNativeClipboard(): TauriClipboardNativeApi | undefined {
  return isDesktopRuntime() ? nativeClipboard : undefined
}

export function createTauriClipboardApi(
  options: CreateTauriClipboardApiOptions = {},
): ClipboardPlatformApi & { readonly capabilities: ClipboardCapabilities } {
  const native = options.native ?? defaultNativeClipboard()

  return {
    capabilities: capabilitiesFor(native),
    async writeText(value) {
      if (!native?.writeText) return unavailable

      try {
        await native.writeText(value)
        return completed
      } catch {
        return failed
      }
    },
    async clear() {
      if (!native?.clear) return unavailable

      try {
        await native.clear()
        return completed
      } catch {
        return failed
      }
    },
  }
}
