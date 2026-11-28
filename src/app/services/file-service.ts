/** An in-memory capability token. Never put file references in URLs or storage. */
export interface FileReference {
  readonly token: symbol
}

export interface FileDescriptor {
  readonly reference: FileReference
  readonly name: string
  readonly canSave: boolean
}

export type FileErrorCode =
  | 'unsupported'
  | 'permission-denied'
  | 'conflict'
  | 'io'
  | 'stale-reference'
  | 'busy'
  | 'invalid-request'

export type FileFailure = {
  readonly status: 'error'
  readonly code: FileErrorCode
}

export type FileCancelled = { readonly status: 'cancelled' }

export type OpenFileResult =
  | {
      readonly status: 'opened'
      readonly file: FileDescriptor
      readonly bytes: Uint8Array<ArrayBuffer>
    }
  | FileCancelled
  | FileFailure

export type SaveFileRequest =
  | {
      readonly mode: 'save'
      readonly reference: FileReference
      readonly bytes: Uint8Array<ArrayBuffer>
    }
  | {
      readonly mode: 'save-as' | 'download'
      readonly suggestedName: string
      readonly bytes: Uint8Array<ArrayBuffer>
    }

export type SaveFileResult =
  | { readonly status: 'saved'; readonly file: FileDescriptor }
  | { readonly status: 'download-started'; readonly originalReplaced: false }
  | FileCancelled
  | FileFailure

export interface FileService {
  readonly capabilities: {
    readonly open: 'picker' | 'input' | 'unsupported'
    readonly saveAs: 'picker' | 'unsupported'
    readonly download: boolean
  }
  /** Call directly from a user gesture. */
  openFile(): Promise<OpenFileResult>
  /** Only `saved` confirms a write; download-started must not clear dirty state. */
  saveFile(request: SaveFileRequest): Promise<SaveFileResult>
  /** Invalidate active references and abandon pending work. */
  release(): void
}
