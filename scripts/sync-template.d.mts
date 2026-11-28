export interface ParsedSyncArgs {
  remote: string
  branch: string
  dryRun: boolean
  root: string
  help?: boolean
}

export function parseSyncArgs(argv: string[]): ParsedSyncArgs
export function readSyncIgnorePaths(root: string): string[]
export function syncTemplate(
  options?: Partial<ParsedSyncArgs>,
  io?: { write?: (line: string) => void },
): {
  dryRun: boolean
  upstreamRef: string
  upstreamCommit: string | null
  syncBranch: string | null
  ignoredPaths: string[]
  restoredPaths?: string[]
  remainingConflicts?: string[]
}
