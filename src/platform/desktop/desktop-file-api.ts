import type { FileErrorCode } from '@app/services/file-service'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'

export const MAX_FILE_BYTES = 256 * 1024 * 1024

export const DESKTOP_FILE_SESSION_HEADER = 'x-desktop-file-session-id'
export const DESKTOP_FILE_SUGGESTED_NAME_HEADER =
  'x-desktop-file-suggested-name'

export interface DesktopFileDescriptor {
  readonly sessionId: string
  readonly name: string
}

export class DesktopFileApiError extends Error {
  constructor(readonly code: FileErrorCode) {
    super(code)
    this.name = 'DesktopFileApiError'
  }
}

export interface DesktopFileApi {
  open(): Promise<DesktopFileDescriptor | null>
  read(sessionId: string): Promise<Uint8Array<ArrayBuffer>>
  save(sessionId: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>
  saveAs(
    suggestedName: string,
    bytes: Uint8Array<ArrayBuffer>,
  ): Promise<DesktopFileDescriptor | null>
  release(sessionId: string): Promise<void>
}

export type Invoke = <T>(
  command: string,
  payload?: unknown,
  options?: { headers?: Record<string, string> },
) => Promise<T>

export interface CreateTauriDesktopFileApiOptions {
  readonly invoke?: Invoke
}

const VALID_FILE_ERROR_CODES = new Set<FileErrorCode>([
  'unsupported',
  'permission-denied',
  'conflict',
  'io',
  'stale-reference',
  'busy',
  'invalid-request',
])

function normalizeError(error: unknown): DesktopFileApiError {
  if (error instanceof DesktopFileApiError) {
    return error
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    VALID_FILE_ERROR_CODES.has(
      (error as { code: string }).code as FileErrorCode,
    )
  ) {
    return new DesktopFileApiError((error as { code: FileErrorCode }).code)
  }
  return new DesktopFileApiError('io')
}

function requireBytes(bytes: Uint8Array<ArrayBuffer>): void {
  if (
    !(bytes instanceof Uint8Array) ||
    bytes.byteLength === 0 ||
    bytes.byteLength > MAX_FILE_BYTES
  ) {
    throw new DesktopFileApiError('invalid-request')
  }
}

function requireSessionId(sessionId: string): void {
  if (typeof sessionId !== 'string' || sessionId.trim().length === 0) {
    throw new DesktopFileApiError('invalid-request')
  }
}

function requireSuggestedName(suggestedName: string): void {
  if (typeof suggestedName !== 'string' || suggestedName.trim().length === 0) {
    throw new DesktopFileApiError('invalid-request')
  }
}

export function createTauriDesktopFileApi(
  options: CreateTauriDesktopFileApiOptions = {},
): DesktopFileApi {
  const invoke: Invoke = options.invoke ?? (tauriInvoke as Invoke)

  return {
    async open(): Promise<DesktopFileDescriptor | null> {
      try {
        const descriptor =
          await invoke<DesktopFileDescriptor | null>('desktop_open_file')
        return descriptor ?? null
      } catch (error) {
        throw normalizeError(error)
      }
    },

    async read(sessionId: string): Promise<Uint8Array<ArrayBuffer>> {
      requireSessionId(sessionId)
      try {
        const raw = await invoke<unknown>('desktop_read_file', { sessionId })
        if (raw instanceof Uint8Array) {
          return raw.slice() as Uint8Array<ArrayBuffer>
        }
        if (raw instanceof ArrayBuffer) {
          return new Uint8Array(raw.slice(0)) as Uint8Array<ArrayBuffer>
        }
        if (
          Array.isArray(raw) &&
          raw.length > 0 &&
          raw.length <= MAX_FILE_BYTES
        ) {
          for (const byte of raw) {
            if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
              throw new DesktopFileApiError('io')
            }
          }
          return new Uint8Array(raw)
        }
        throw new DesktopFileApiError('io')
      } catch (error) {
        throw normalizeError(error)
      }
    },

    async save(
      sessionId: string,
      bytes: Uint8Array<ArrayBuffer>,
    ): Promise<void> {
      requireSessionId(sessionId)
      requireBytes(bytes)
      try {
        await invoke<void>('desktop_save_file', bytes, {
          headers: { [DESKTOP_FILE_SESSION_HEADER]: sessionId.trim() },
        })
      } catch (error) {
        throw normalizeError(error)
      }
    },

    async saveAs(
      suggestedName: string,
      bytes: Uint8Array<ArrayBuffer>,
    ): Promise<DesktopFileDescriptor | null> {
      requireSuggestedName(suggestedName)
      requireBytes(bytes)
      try {
        const descriptor = await invoke<DesktopFileDescriptor | null>(
          'desktop_save_as_file',
          bytes,
          {
            headers: {
              [DESKTOP_FILE_SUGGESTED_NAME_HEADER]: encodeURIComponent(
                suggestedName.trim(),
              ),
            },
          },
        )
        return descriptor ?? null
      } catch (error) {
        throw normalizeError(error)
      }
    },

    async release(sessionId: string): Promise<void> {
      requireSessionId(sessionId)
      try {
        await invoke<void>('desktop_release_file', { sessionId })
      } catch (error) {
        throw normalizeError(error)
      }
    },
  }
}
