/** Browser-only boundary types, never exposed to features or routes. */
export interface BrowserFile {
  readonly name: string
  arrayBuffer(): Promise<ArrayBuffer>
}

export interface BrowserWritable {
  write(bytes: Uint8Array<ArrayBuffer>): Promise<void>
  close(): Promise<void>
  abort(): Promise<void>
}

export interface BrowserFileHandle {
  getFile(): Promise<BrowserFile>
  createWritable(): Promise<BrowserWritable>
  isSameEntry(other: BrowserFileHandle): Promise<boolean>
}

export interface BrowserFileApi {
  readonly openPicker?: () => Promise<BrowserFileHandle | null>
  readonly savePicker?: (
    suggestedName: string,
  ) => Promise<BrowserFileHandle | null>
  openInput(signal: AbortSignal): Promise<BrowserFile | null>
  download(
    bytes: Uint8Array<ArrayBuffer>,
    name: string,
    signal: AbortSignal,
  ): void
  digest(bytes: Uint8Array<ArrayBuffer>): Promise<string>
}
