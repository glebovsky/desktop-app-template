import type { LogEntry, LogSink } from '@app/services/log-service'

export type ConsoleLogTarget = Pick<
  Console,
  'debug' | 'info' | 'warn' | 'error'
>

function entryDetails(entry: LogEntry): Record<string, unknown> | undefined {
  if (entry.context === undefined && entry.error === undefined) return undefined

  return {
    ...(entry.context ? { context: entry.context } : {}),
    ...(entry.error ? { error: entry.error } : {}),
  }
}

/** Writes each entry to the matching `console` method. */
export function createNativeBrowserConsoleLogSink(
  target: ConsoleLogTarget = globalThis.console,
): LogSink {
  return (entry) => {
    const details = entryDetails(entry)

    if (details === undefined) {
      target[entry.level](entry.message)
    } else {
      target[entry.level](entry.message, details)
    }
  }
}
