export interface UpdateCapabilities {
  readonly canCheckManually: boolean
}

export interface UpdateProgress {
  readonly downloadedBytes: number
  readonly totalBytes: number | null
}

export type UpdateActionKind = 'reload' | 'install'

export interface CheckForUpdatesOptions {
  readonly manual?: boolean
}

export type UpdateState =
  | {
      readonly status: 'unconfigured'
      readonly currentVersion?: string | null
    }
  | {
      readonly status: 'idle'
      readonly currentVersion?: string | null
    }
  | {
      readonly status: 'checking'
      readonly manual: boolean
      readonly currentVersion?: string | null
    }
  | {
      readonly status: 'up-to-date'
      readonly manual: boolean
      readonly currentVersion?: string | null
    }
  | {
      readonly status: 'available'
      readonly actionKind: UpdateActionKind
      readonly currentVersion: string | null
      readonly nextVersion: string | null
      readonly notes?: string | null
    }
  | {
      readonly status: 'downloading'
      readonly actionKind: UpdateActionKind
      readonly currentVersion: string | null
      readonly nextVersion: string | null
      readonly progress: UpdateProgress
    }
  | {
      readonly status: 'installing'
      readonly actionKind: UpdateActionKind
      readonly currentVersion: string | null
      readonly nextVersion: string | null
    }
  | {
      readonly status: 'error'
      readonly manual: boolean
      readonly message: string
      readonly currentVersion?: string | null
    }

export type UpdateListener = () => void

export interface UpdateService {
  readonly capabilities: UpdateCapabilities
  getState(): UpdateState
  subscribe(listener: UpdateListener): () => void
  start(): () => void
  checkForUpdates(options?: CheckForUpdatesOptions): Promise<void>
  applyUpdate(): Promise<void>
  dismiss(): void
}

export function createNoopUpdateService(
  initialState: UpdateState = { status: 'idle' },
): UpdateService {
  return {
    capabilities: {
      canCheckManually: false,
    },
    getState: () => initialState,
    subscribe: () => () => {},
    start: () => () => {},
    checkForUpdates: async () => {},
    applyUpdate: async () => {},
    dismiss: () => {},
  }
}
