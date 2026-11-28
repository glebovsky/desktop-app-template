import type {
  FileDescriptor,
  FileErrorCode,
  FileFailure,
  FileService,
  OpenFileResult,
  SaveFileRequest,
  SaveFileResult,
} from '@app/services/file-service'
import {
  type DesktopFileApi,
  DesktopFileApiError,
  MAX_FILE_BYTES,
} from './desktop-file-api'

interface CurrentSession {
  readonly descriptor: FileDescriptor
  readonly sessionId: string
}

const failure = (code: FileErrorCode): FileFailure => ({
  status: 'error',
  code,
})
const cancelled = { status: 'cancelled' } as const

function mapError(error: unknown): FileFailure {
  if (error instanceof DesktopFileApiError) {
    return failure(error.code)
  }
  return failure('io')
}

function makeDescriptor(name: string): FileDescriptor {
  return {
    name,
    canSave: true,
    reference: Object.freeze({ token: Symbol() }),
  }
}

export function createDesktopFileService(api: DesktopFileApi): FileService {
  let current: CurrentSession | undefined
  let busy = false
  let lifetime = 0

  return {
    capabilities: {
      open: 'picker',
      saveAs: 'picker',
      download: false,
    },

    async openFile(): Promise<OpenFileResult> {
      if (busy) return failure('busy')
      busy = true
      const opToken = ++lifetime

      let pendingSessionId: string | undefined
      try {
        const picked = await api.open()
        if (lifetime !== opToken || picked === null) {
          if (picked) {
            void api.release(picked.sessionId).catch(() => {})
          }
          return cancelled
        }

        pendingSessionId = picked.sessionId
        const bytes = await api.read(picked.sessionId)
        if (lifetime !== opToken) {
          void api.release(pendingSessionId).catch(() => {})
          return cancelled
        }

        const descriptor = makeDescriptor(picked.name)
        current = {
          descriptor,
          sessionId: picked.sessionId,
        }
        return {
          status: 'opened',
          file: descriptor,
          bytes,
        }
      } catch (error) {
        if (pendingSessionId) {
          void api.release(pendingSessionId).catch(() => {})
        }
        if (lifetime !== opToken) return cancelled
        return mapError(error)
      } finally {
        busy = false
      }
    },

    async saveFile(request: SaveFileRequest): Promise<SaveFileResult> {
      if (busy) return failure('busy')
      if (request.mode === 'download') return failure('unsupported')
      if (
        request.bytes.byteLength === 0 ||
        request.bytes.byteLength > MAX_FILE_BYTES
      ) {
        return failure('invalid-request')
      }
      if (
        request.mode === 'save-as' &&
        request.suggestedName.trim().length === 0
      ) {
        return failure('invalid-request')
      }
      if (
        request.mode === 'save' &&
        request.reference !== current?.descriptor.reference
      ) {
        return failure('stale-reference')
      }

      busy = true
      const opToken = ++lifetime
      try {
        const bytes = request.bytes.slice()

        if (request.mode === 'save') {
          const session = current
          if (!session) return failure('stale-reference')
          await api.save(session.sessionId, bytes)
          if (lifetime !== opToken) return cancelled
          return { status: 'saved', file: session.descriptor }
        }

        const result = await api.saveAs(request.suggestedName, bytes)
        if (lifetime !== opToken) {
          if (result) {
            void api.release(result.sessionId).catch(() => {})
          }
          return cancelled
        }
        if (result === null) {
          return cancelled
        }

        const newDescriptor = makeDescriptor(result.name)
        current = {
          descriptor: newDescriptor,
          sessionId: result.sessionId,
        }
        return { status: 'saved', file: newDescriptor }
      } catch (error) {
        if (lifetime !== opToken) return cancelled
        return mapError(error)
      } finally {
        busy = false
      }
    },

    release() {
      lifetime++
      const prev = current
      current = undefined
      if (prev) {
        void api.release(prev.sessionId).catch(() => {})
      }
    },
  }
}
