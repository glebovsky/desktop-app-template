export interface ParsedInitArgs {
  name?: string
  slug?: string
  identifier?: string
  dryRun: boolean
  root: string
  prefix?: string
  help?: boolean
}

export interface ValidatedInitOptions {
  name: string
  slug: string
  identifier: string
  rustLibName: string
  dryRun: boolean
  root: string
  prefix?: string
}

export function parseInitArgs(argv: string[]): ParsedInitArgs
export function slugifyName(name: string): string
export function toRustLibName(slug: string): string
export function validateInitOptions(
  options: Partial<ParsedInitArgs>,
): ValidatedInitOptions
export function initApp(
  options: Partial<ParsedInitArgs>,
  io?: { write?: (line: string) => void },
): {
  options: ValidatedInitOptions
  updatedFiles: string[]
}
