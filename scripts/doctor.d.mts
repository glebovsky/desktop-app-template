export function runDoctor(options?: {
  platform?: string
  execute?: (command: string, args: string[]) => string
  write?: (line: string) => void
}): boolean
