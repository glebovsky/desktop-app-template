import type { LogEntry, LogLevel, LogSink } from '@app/services/log-service'
import { invoke as tauriInvoke } from '@tauri-apps/api/core'

/**
 * Upper bound for the message sent over IPC, in UTF-16 code units. Rust
 * enforces the real 8 KB byte limit; this only keeps the payload small.
 */
export const DESKTOP_LOG_MAX_MESSAGE_LENGTH = 8 * 1024

export type TauriLogInvoke = (
  command: 'desktop_log',
  args: { readonly level: LogLevel; readonly message: string },
) => Promise<void>

export interface CreateTauriLogSinkOptions {
  readonly invoke?: TauriLogInvoke
}

function stringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '[unserializable]'
  } catch {
    return '[unserializable]'
  }
}

function capLength(message: string): string {
  if (message.length <= DESKTOP_LOG_MAX_MESSAGE_LENGTH) return message

  const lastKept = message.charCodeAt(DESKTOP_LOG_MAX_MESSAGE_LENGTH - 1)
  // Cutting between the two halves of a surrogate pair leaves a lone
  // surrogate, which the Rust side rejects as invalid JSON.
  const splitsSurrogatePair = lastKept >= 0xd800 && lastKept <= 0xdbff

  return message.slice(
    0,
    DESKTOP_LOG_MAX_MESSAGE_LENGTH - (splitsSurrogatePair ? 1 : 0),
  )
}

/**
 * Renders an entry as one line: the message, then the error and the context
 * as JSON, so stack traces keep their line breaks as `\n` escapes.
 */
export function formatDesktopLogMessage(entry: LogEntry): string {
  const parts = [entry.message]
  if (entry.error) parts.push(`error=${stringify(entry.error)}`)
  if (entry.context) parts.push(`context=${stringify(entry.context)}`)

  return capLength(parts.join(' '))
}

/** Forwards each entry to the Rust `desktop_log` command. */
export function createTauriLogSink(
  options: CreateTauriLogSinkOptions = {},
): LogSink {
  const invoke: TauriLogInvoke =
    options.invoke ?? (tauriInvoke as TauriLogInvoke)

  return (entry) => {
    // A failed invoke is dropped on purpose. Logging it would re-enter the
    // logger, and leaving the rejection unhandled would send it back here
    // through the global `unhandledrejection` handler.
    try {
      invoke('desktop_log', {
        level: entry.level,
        message: formatDesktopLogMessage(entry),
      }).catch(() => {})
    } catch {
      // An invoke that throws synchronously is dropped for the same reason.
    }
  }
}
