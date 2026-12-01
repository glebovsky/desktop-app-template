import type {
  FileDescriptor,
  FileErrorCode,
  FileFailure,
  FileService,
  OpenFileResult,
  SaveFileResult,
} from '@app/services/file-service'
import type {
  BrowserFileApi,
  BrowserFileHandle,
  BrowserWritable,
} from './browser-file-api'

interface CurrentFile {
  readonly descriptor: FileDescriptor
  readonly handle?: BrowserFileHandle
  readonly fingerprint: string
}

const failure = (code: FileErrorCode): FileFailure => ({
  status: 'error',
  code,
})
const cancelled = { status: 'cancelled' } as const

/** Never forward native exception messages, causes, filenames or paths. */
function mapError(
  error: unknown,
  picking: boolean,
): FileFailure | typeof cancelled {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? error.name
      : undefined
  if (picking && name === 'AbortError') return cancelled
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return failure('permission-denied')
  }
  if (name === 'NotSupportedError') return failure('unsupported')
  return failure('io')
}

async function abortQuietly(stream: BrowserWritable) {
  try {
    await stream.abort()
  } catch {
    /* Closing or an earlier abort may already have settled it. */
  }
}

export function createBrowserFileService(api: BrowserFileApi): FileService {
  let current: CurrentFile | undefined
  let busy = false
  let lifetime = new AbortController()
  let activeStream: BrowserWritable | undefined

  const descriptor = (name: string, canSave: boolean): FileDescriptor => ({
    name,
    canSave,
    reference: Object.freeze({ token: Symbol() }),
  })

  return {
    capabilities: {
      open: api.openPicker ? 'picker' : 'input',
      saveAs: api.savePicker ? 'picker' : 'unsupported',
      download: true,
    },

    async openFile(): Promise<OpenFileResult> {
      if (busy) return failure('busy')
      busy = true
      const signal = lifetime.signal
      let picking = true
      try {
        const handle = api.openPicker ? await api.openPicker() : undefined
        if (signal.aborted || handle === null) return cancelled
        picking = false
        const file = handle
          ? await handle.getFile()
          : await api.openInput(signal)
        if (signal.aborted || !file) return cancelled
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (signal.aborted) return cancelled
        const fingerprint = handle ? await api.digest(bytes) : ''
        if (signal.aborted) return cancelled
        const opened = descriptor(file.name, Boolean(handle))
        current = { descriptor: opened, handle, fingerprint }
        return { status: 'opened', file: opened, bytes }
      } catch (error) {
        return signal.aborted ? cancelled : mapError(error, picking)
      } finally {
        busy = false
      }
    },

    async saveFile(request): Promise<SaveFileResult> {
      if (busy) return failure('busy')
      if (request.bytes.byteLength === 0) return failure('invalid-request')
      if (request.mode !== 'save' && !request.suggestedName.trim()) {
        return failure('invalid-request')
      }
      if (
        request.mode === 'save' &&
        request.reference !== current?.descriptor.reference
      ) {
        return failure('stale-reference')
      }
      if (request.mode === 'save' && !current?.handle) {
        return failure('unsupported')
      }
      const savePicker = api.savePicker
      if (request.mode === 'save-as' && !savePicker) {
        return failure('unsupported')
      }

      busy = true
      const signal = lifetime.signal
      let picking = false
      let stream: BrowserWritable | undefined
      let committed = false
      try {
        const bytes = request.bytes.slice()
        if (request.mode === 'download') {
          api.download(bytes, request.suggestedName, signal)
          return signal.aborted
            ? cancelled
            : { status: 'download-started', originalReplaced: false }
        }

        const previous = current
        let handle: BrowserFileHandle | null | undefined
        if (request.mode === 'save-as') {
          if (!savePicker) return failure('unsupported')
          picking = true
          handle = await savePicker(request.suggestedName)
          picking = false
        } else {
          handle = previous?.handle
        }
        if (signal.aborted || !handle) return cancelled

        const sameFile =
          previous?.handle &&
          (request.mode === 'save' ||
            (await handle.isSameEntry(previous.handle)))
        if (signal.aborted) return cancelled
        if (sameFile && !previous) return failure('io')

        stream = await handle.createWritable()
        activeStream = stream
        if (signal.aborted) return cancelled
        const selected = await handle.getFile()
        if (signal.aborted) return cancelled
        const baseline = sameFile
          ? previous.fingerprint
          : await api.digest(new Uint8Array(await selected.arrayBuffer()))
        if (signal.aborted) return cancelled
        const fingerprint = await api.digest(bytes)
        if (signal.aborted) return cancelled
        const latest = await handle.getFile()
        const latestFingerprint = await api.digest(
          new Uint8Array(await latest.arrayBuffer()),
        )
        if (signal.aborted) return cancelled
        if (latestFingerprint !== baseline) return failure('conflict')

        await stream.write(bytes)
        if (signal.aborted) return cancelled
        await stream.close()
        committed = true
        if (signal.aborted) return cancelled
        const saved = sameFile
          ? previous.descriptor
          : descriptor(selected.name, true)
        current = { descriptor: saved, handle, fingerprint }
        return { status: 'saved', file: saved }
      } catch (error) {
        return signal.aborted ? cancelled : mapError(error, picking)
      } finally {
        if (stream && !committed) await abortQuietly(stream)
        activeStream = undefined
        busy = false
      }
    },

    release() {
      current = undefined
      lifetime.abort()
      lifetime = new AbortController()
      if (activeStream) void abortQuietly(activeStream)
    },
  }
}
