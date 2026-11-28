import type {
  BrowserFile,
  BrowserFileApi,
  BrowserFileHandle,
  BrowserWritable,
} from './browser-file-api'

interface NativeFileHandle {
  getFile(): Promise<File>
  createWritable(options: { mode: 'exclusive' }): Promise<BrowserWritable>
  isSameEntry(other: NativeFileHandle): Promise<boolean>
}

interface PickerOptions {
  readonly types?: { description: string; accept: Record<string, string[]> }[]
  readonly suggestedName?: string
  readonly multiple?: boolean
}

type PickerWindow = Window & {
  showOpenFilePicker?: (options?: PickerOptions) => Promise<NativeFileHandle[]>
  showSaveFilePicker?: (options?: PickerOptions) => Promise<NativeFileHandle>
}

const downloadHandoffMs = 60_000

function openInput(signal: AbortSignal): Promise<BrowserFile | null> {
  if (signal.aborted) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.hidden = true

    const cleanup = () => {
      input.removeEventListener('change', onChange)
      input.removeEventListener('cancel', onCancel)
      signal.removeEventListener('abort', onCancel)
      input.value = ''
      input.remove()
    }
    const onChange = () => {
      const file = input.files?.[0] ?? null
      cleanup()
      resolve(file)
    }
    const onCancel = () => {
      cleanup()
      resolve(null)
    }

    input.addEventListener('change', onChange)
    input.addEventListener('cancel', onCancel)
    signal.addEventListener('abort', onCancel, { once: true })
    try {
      document.body.append(input)
      input.click()
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}

function download(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
  signal: AbortSignal,
) {
  if (signal.aborted) throw new DOMException('Operation cancelled', 'AbortError')
  const url = URL.createObjectURL(
    new Blob([bytes], { type: 'application/octet-stream' }),
  )
  let anchor: HTMLAnchorElement | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    clearTimeout(timer)
    signal.removeEventListener('abort', cleanup)
    anchor?.remove()
    URL.revokeObjectURL(url)
  }
  signal.addEventListener('abort', cleanup, { once: true })
  try {
    anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.hidden = true
    document.body.append(anchor)
    timer = setTimeout(cleanup, downloadHandoffMs)
    anchor.click()
  } catch (error) {
    cleanup()
    throw error
  }
}

export function createNativeBrowserFileApi(): BrowserFileApi {
  const host = window as PickerWindow
  const handles = new WeakMap<BrowserFileHandle, NativeFileHandle>()
  const wrap = (handle: NativeFileHandle): BrowserFileHandle => {
    const wrapped: BrowserFileHandle = {
      getFile: () => handle.getFile(),
      createWritable: () => handle.createWritable({ mode: 'exclusive' }),
      isSameEntry: (other) => {
        const native = handles.get(other)
        return native ? handle.isSameEntry(native) : Promise.resolve(false)
      },
    }
    handles.set(wrapped, handle)
    return wrapped
  }
  const openPicker = host.showOpenFilePicker?.bind(host)
  const savePicker = host.showSaveFilePicker?.bind(host)

  return {
    openPicker: openPicker
      ? async () => {
          const [handle] = await openPicker({ multiple: false })
          return handle ? wrap(handle) : null
        }
      : undefined,
    savePicker: savePicker
      ? async (suggestedName) => wrap(await savePicker({ suggestedName }))
      : undefined,
    openInput,
    download,
    async digest(bytes) {
      if (!globalThis.crypto?.subtle) {
        throw new DOMException('Digest unavailable', 'NotSupportedError')
      }
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      return Array.from(new Uint8Array(digest), (value) =>
        value.toString(16).padStart(2, '0'),
      ).join('')
    },
  }
}
