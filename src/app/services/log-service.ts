export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type LogContext = Readonly<Record<string, unknown>>

export interface SerializedError {
  readonly name: string
  readonly message: string
  readonly stack?: string
}

export interface LogEntry {
  readonly level: LogLevel
  readonly message: string
  /** ISO 8601 UTC time at which the entry was recorded. */
  readonly timestamp: string
  readonly context?: LogContext
  readonly error?: SerializedError
}

/** Output of the service, such as the console or the desktop log file. */
export type LogSink = (entry: LogEntry) => void

export type LogListener = (entry: LogEntry) => void

export type CapturedErrorListener = (
  error: unknown,
  context?: LogContext,
) => void

/** Platform source of errors nothing else handled (uncaught errors, rejections). */
export interface LogErrorSource {
  subscribe(listener: CapturedErrorListener): () => void
}

export interface LogService {
  debug(message: string, context?: LogContext): void
  info(message: string, context?: LogContext): void
  warn(message: string, context?: LogContext): void
  error(message: string, context?: LogContext): void
  /**
   * Records any thrown value as one `error` entry with a serialized `error`.
   * Never throws, whatever the value is.
   */
  captureException(error: unknown, context?: LogContext): void
  /**
   * Receives every entry; use it to forward entries to a remote reporter. An
   * entry the listener logs itself is delivered after the current one. Only a
   * listener or sink that keeps logging in response to its own entries loses
   * entries, and the service then reports how many in a `warn` entry. Entries
   * lost while that warning is handled are reported to the sinks in a second one.
   */
  subscribe(listener: LogListener): () => void
  /**
   * Installs the global error handlers and returns a function that removes
   * them. Calling it again while started keeps a single set of handlers, which
   * stays installed until every returned function has run.
   */
  start(): () => void
}

export interface CreateLogServiceOptions {
  readonly now?: () => Date
}

const NON_ERROR_NAME = 'NonError'

/** Levels of entries logged from inside a sink or listener that get delivered. */
const MAX_NESTED_DEPTH = 3

/** Entries logged from inside sinks and listeners that one outer entry may queue. */
const MAX_NESTED_ENTRIES = 50

interface QueuedEntry {
  readonly entry: LogEntry
  readonly depth: number
}

function describeNonError(value: unknown): string {
  if (typeof value === 'string') return value

  try {
    const json = JSON.stringify(value)
    if (typeof json === 'string') return json
  } catch {
    // Circular structures and BigInt values fall through to String().
  }

  try {
    return String(value)
  } catch {
    return 'Unserializable thrown value'
  }
}

/** Reads one property. A getter or Proxy trap that throws reads as `undefined`. */
function readField(value: object, key: 'name' | 'message' | 'stack'): unknown {
  try {
    return (value as Record<string, unknown>)[key]
  } catch {
    return undefined
  }
}

function isErrorInstance(value: object): boolean {
  try {
    return value instanceof Error
  } catch {
    return false
  }
}

/** Describes any thrown value. Never throws, whatever the value is. */
export function serializeError(value: unknown): SerializedError {
  if (typeof value === 'object' && value !== null) {
    const message = readField(value, 'message')

    if (isErrorInstance(value) || typeof message === 'string') {
      const name = readField(value, 'name')
      const stack = readField(value, 'stack')
      const fields = {
        name: typeof name === 'string' && name.length > 0 ? name : 'Error',
        message: typeof message === 'string' ? message : '',
      }

      return typeof stack === 'string' && stack.length > 0
        ? { ...fields, stack }
        : fields
    }
  }

  return { name: NON_ERROR_NAME, message: describeNonError(value) }
}

function hasKeys(context: LogContext | undefined): context is LogContext {
  try {
    return context !== undefined && Object.keys(context).length > 0
  } catch {
    // Not a record (or a Proxy that throws): the entry goes out without it.
    return false
  }
}

export function createLogService(
  sinks: readonly LogSink[],
  errorSource: LogErrorSource,
  options: CreateLogServiceOptions = {},
): LogService {
  const now = options.now ?? (() => new Date())
  const listeners = new Set<LogListener>()
  let pending: QueuedEntry[] | null = null
  let deliveringDepth = 0
  let nestedCount = 0
  let droppedCount = 0
  let activeStarts = 0
  let unsubscribeErrorSource: (() => void) | null = null

  const deliver = (
    entry: LogEntry,
    receivers: readonly LogSink[] = [...sinks, ...listeners],
  ) => {
    for (const receiver of receivers) {
      try {
        receiver(entry)
      } catch {
        // A failing sink or listener must not stop the others, and it cannot
        // be reported through the logger it just failed in.
      }
    }
  }

  const reportDropped = (receivers?: readonly LogSink[]) => {
    const dropped = droppedCount
    droppedCount = 0
    deliver(
      {
        level: 'warn',
        message: `Dropped ${dropped} log entries produced while delivering other entries`,
        timestamp: now().toISOString(),
      },
      receivers,
    )
  }

  const dispatch = (entry: LogEntry) => {
    if (pending !== null) {
      // A sink or listener logged while another entry is being delivered. The
      // entry waits its turn instead of recursing. The two caps stop a
      // receiver that logs again on every delivery.
      if (
        deliveringDepth >= MAX_NESTED_DEPTH ||
        nestedCount >= MAX_NESTED_ENTRIES
      ) {
        droppedCount += 1
        return
      }
      nestedCount += 1
      pending.push({ entry, depth: deliveringDepth + 1 })
      return
    }

    const queue: QueuedEntry[] = [{ entry, depth: 0 }]
    pending = queue
    nestedCount = 0

    try {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        deliveringDepth = next.depth
        deliver(next.entry)
      }

      if (droppedCount > 0) {
        // Anything a receiver logs while it handles a notice is dropped and
        // counted again.
        deliveringDepth = MAX_NESTED_DEPTH
        reportDropped()
        // A listener that logged during the notice would do the same on a
        // second one, so the entries it just lost are reported to the sinks
        // only. If a sink logs during that one, the count stays in
        // `droppedCount` and is reported after the next entry.
        if (droppedCount > 0) reportDropped(sinks)
      }
    } finally {
      pending = null
    }
  }

  const write = (
    level: LogLevel,
    message: string,
    context: LogContext | undefined,
    error?: SerializedError,
  ) => {
    dispatch({
      level,
      message,
      timestamp: now().toISOString(),
      ...(hasKeys(context) ? { context } : {}),
      ...(error ? { error } : {}),
    })
  }

  const captureException = (error: unknown, context?: LogContext) => {
    const serialized = serializeError(error)
    write('error', serialized.message || serialized.name, context, serialized)
  }

  return {
    debug: (message, context) => write('debug', message, context),
    info: (message, context) => write('info', message, context),
    warn: (message, context) => write('warn', message, context),
    error: (message, context) => write('error', message, context),
    captureException,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start() {
      if (activeStarts === 0) {
        unsubscribeErrorSource = errorSource.subscribe(captureException)
      }
      activeStarts += 1

      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        activeStarts -= 1
        if (activeStarts === 0) {
          unsubscribeErrorSource?.()
          unsubscribeErrorSource = null
        }
      }
    },
  }
}

export function createNoopLogService(): LogService {
  return {
    debug: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    captureException: () => {},
    subscribe: () => () => {},
    start: () => () => {},
  }
}

/**
 * Builds the handler an error boundary calls from `componentDidCatch` (or a
 * router calls from `onCatch`) to record the error with its component stack.
 */
export function createBoundaryErrorReporter(
  log: LogService,
  source: string,
): (error: unknown, info: { readonly componentStack?: string | null }) => void {
  return (error, info) => {
    log.captureException(error, {
      source,
      ...(info.componentStack ? { componentStack: info.componentStack } : {}),
    })
  }
}
