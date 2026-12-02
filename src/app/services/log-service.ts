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
  /** Records any thrown value as one `error` entry with a serialized `error`. */
  captureException(error: unknown, context?: LogContext): void
  /** Receives every entry; use it to forward entries to a remote reporter. */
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

export function serializeError(value: unknown): SerializedError {
  if (typeof value === 'object' && value !== null) {
    const record = value as {
      name?: unknown
      message?: unknown
      stack?: unknown
    }

    if (value instanceof Error || typeof record.message === 'string') {
      const name =
        typeof record.name === 'string' && record.name.length > 0
          ? record.name
          : 'Error'
      const message = typeof record.message === 'string' ? record.message : ''

      return typeof record.stack === 'string' && record.stack.length > 0
        ? { name, message, stack: record.stack }
        : { name, message }
    }
  }

  return { name: NON_ERROR_NAME, message: describeNonError(value) }
}

function hasKeys(context: LogContext | undefined): context is LogContext {
  return context !== undefined && Object.keys(context).length > 0
}

export function createLogService(
  sinks: readonly LogSink[],
  errorSource: LogErrorSource,
  options: CreateLogServiceOptions = {},
): LogService {
  const now = options.now ?? (() => new Date())
  const listeners = new Set<LogListener>()
  let dispatching = false
  let activeStarts = 0
  let unsubscribeErrorSource: (() => void) | null = null

  const dispatch = (entry: LogEntry) => {
    // A sink or listener that logs while an entry is being delivered would
    // recurse without end, so entries produced during delivery are dropped.
    if (dispatching) return
    dispatching = true

    try {
      for (const receiver of [...sinks, ...listeners]) {
        try {
          receiver(entry)
        } catch {
          // A failing sink or listener must not stop the others, and it cannot
          // be reported through the logger it just failed in.
        }
      }
    } finally {
      dispatching = false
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
