import { describe, expect, test, vi } from 'vitest'

import {
  type CapturedErrorListener,
  createBoundaryErrorReporter,
  createLogService,
  createNoopLogService,
  type LogEntry,
  type LogErrorSource,
  type LogSink,
  serializeError,
} from './log-service'

const fixedNow = () => new Date('2026-12-02T10:00:00.000Z')
const timestamp = '2026-12-02T10:00:00.000Z'

function createControlledErrorSource() {
  const listeners = new Set<CapturedErrorListener>()
  const subscribeSpy = vi.fn()
  const unsubscribeSpy = vi.fn()

  const source: LogErrorSource = {
    subscribe(listener) {
      subscribeSpy()
      listeners.add(listener)
      return () => {
        unsubscribeSpy()
        listeners.delete(listener)
      }
    },
  }

  return {
    source,
    subscribeSpy,
    unsubscribeSpy,
    emit: (error: unknown, context?: Record<string, unknown>) => {
      for (const listener of listeners) listener(error, context)
    },
  }
}

function createRecordingService(extraSinks: readonly LogSink[] = []) {
  const entries: LogEntry[] = []
  const errorSource = createControlledErrorSource()
  const service = createLogService(
    [(entry) => entries.push(entry), ...extraSinks],
    errorSource.source,
    { now: fixedNow },
  )

  return { service, entries, errorSource }
}

describe('createLogService', () => {
  test('writes one timestamped entry per level and omits empty context', () => {
    const { service, entries } = createRecordingService()

    service.debug('debug message')
    service.info('info message', { route: '/settings' })
    service.warn('warn message', {})
    service.error('error message', { attempt: 2 })

    expect(entries).toEqual([
      { level: 'debug', message: 'debug message', timestamp },
      {
        level: 'info',
        message: 'info message',
        timestamp,
        context: { route: '/settings' },
      },
      { level: 'warn', message: 'warn message', timestamp },
      {
        level: 'error',
        message: 'error message',
        timestamp,
        context: { attempt: 2 },
      },
    ])
  })

  test('stamps entries with the current time by default', () => {
    const entries: LogEntry[] = []
    const service = createLogService(
      [(entry) => entries.push(entry)],
      createControlledErrorSource().source,
    )

    const before = Date.now()
    service.info('now')
    const after = Date.now()

    const recordedAt = Date.parse(entries[0].timestamp)
    expect(entries[0].timestamp).toBe(new Date(recordedAt).toISOString())
    expect(recordedAt).toBeGreaterThanOrEqual(before)
    expect(recordedAt).toBeLessThanOrEqual(after)
  })

  test('captureException records an Error as one error entry with its stack', () => {
    const { service, entries } = createRecordingService()
    const error = new TypeError('Cannot read properties of undefined')

    service.captureException(error, { source: 'test' })

    expect(entries).toEqual([
      {
        level: 'error',
        message: 'Cannot read properties of undefined',
        timestamp,
        context: { source: 'test' },
        error: {
          name: 'TypeError',
          message: 'Cannot read properties of undefined',
          stack: error.stack,
        },
      },
    ])
    expect(entries[0].error?.stack).toContain('TypeError')
  })

  test('captureException records non-Error values', () => {
    const { service, entries } = createRecordingService()
    const circular: Record<string, unknown> = {}
    circular.self = circular

    service.captureException('plain string')
    service.captureException({ code: 42 })
    service.captureException(undefined)
    service.captureException(null)
    service.captureException(404)
    service.captureException(circular)
    service.captureException({ name: 'AbortError', message: 'Aborted' })
    service.captureException(new Error(''))

    expect(
      entries.map((entry) => [entry.level, entry.message, entry.error]),
    ).toEqual([
      ['error', 'plain string', { name: 'NonError', message: 'plain string' }],
      ['error', '{"code":42}', { name: 'NonError', message: '{"code":42}' }],
      ['error', 'undefined', { name: 'NonError', message: 'undefined' }],
      ['error', 'null', { name: 'NonError', message: 'null' }],
      ['error', '404', { name: 'NonError', message: '404' }],
      [
        'error',
        '[object Object]',
        { name: 'NonError', message: '[object Object]' },
      ],
      ['error', 'Aborted', { name: 'AbortError', message: 'Aborted' }],
      ['error', 'Error', expect.objectContaining({ name: 'Error' })],
    ])
  })

  test('captureException never throws, even for values whose getters throw', () => {
    const { service, entries } = createRecordingService()
    const hostileProxy = new Proxy(
      {},
      {
        get() {
          throw new Error('getter boom')
        },
      },
    )
    const throwingMessage = {
      get message(): string {
        throw new Error('message getter boom')
      },
    }
    const throwingStack = Object.defineProperty(new Error('real'), 'stack', {
      get() {
        throw new Error('stack getter boom')
      },
    })
    const hostileContext = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('ownKeys boom')
        },
      },
    )

    expect(() => {
      service.captureException(hostileProxy, { source: 'unhandledrejection' })
      service.captureException(throwingMessage)
      service.captureException(throwingStack)
      service.captureException(
        new Error('with hostile context'),
        hostileContext,
      )
      service.captureException(
        new Error('with null context'),
        null as unknown as undefined,
      )
    }).not.toThrow()

    expect(entries).toEqual([
      {
        level: 'error',
        message: 'Unserializable thrown value',
        timestamp,
        context: { source: 'unhandledrejection' },
        error: { name: 'NonError', message: 'Unserializable thrown value' },
      },
      {
        level: 'error',
        message: '[object Object]',
        timestamp,
        error: { name: 'NonError', message: '[object Object]' },
      },
      {
        level: 'error',
        message: 'real',
        timestamp,
        error: { name: 'Error', message: 'real' },
      },
      {
        level: 'error',
        message: 'with hostile context',
        timestamp,
        error: expect.objectContaining({ message: 'with hostile context' }),
      },
      {
        level: 'error',
        message: 'with null context',
        timestamp,
        error: expect.objectContaining({ message: 'with null context' }),
      },
    ])
  })

  test('subscribe delivers every entry until unsubscribed', () => {
    const { service } = createRecordingService()
    const first = vi.fn()
    const second = vi.fn()

    const unsubscribeFirst = service.subscribe(first)
    service.subscribe(second)
    service.info('one')

    unsubscribeFirst()
    unsubscribeFirst()
    service.captureException(new Error('two'))

    expect(first).toHaveBeenCalledTimes(1)
    expect(first).toHaveBeenCalledWith({
      level: 'info',
      message: 'one',
      timestamp,
    })
    expect(second).toHaveBeenCalledTimes(2)
    expect(second.mock.calls[1][0]).toMatchObject({
      level: 'error',
      message: 'two',
      error: { name: 'Error', message: 'two' },
    })
  })

  test('a throwing sink or listener does not break the others', () => {
    const failingSink = vi.fn(() => {
      throw new Error('sink failed')
    })
    const laterSink = vi.fn()
    const errorSource = createControlledErrorSource()
    const service = createLogService(
      [failingSink, laterSink],
      errorSource.source,
      { now: fixedNow },
    )
    const failingListener = vi.fn(() => {
      throw new Error('listener failed')
    })
    const laterListener = vi.fn()
    service.subscribe(failingListener)
    service.subscribe(laterListener)

    expect(() => service.error('still delivered')).not.toThrow()
    expect(() => service.info('and again')).not.toThrow()

    for (const receiver of [
      failingSink,
      laterSink,
      failingListener,
      laterListener,
    ]) {
      expect(receiver).toHaveBeenCalledTimes(2)
    }
    expect(laterSink).toHaveBeenLastCalledWith({
      level: 'info',
      message: 'and again',
      timestamp,
    })
  })

  test('delivers an entry logged during delivery after the current one, to every receiver', () => {
    const deliveries: string[] = []
    const errorSource = createControlledErrorSource()
    const service = createLogService(
      [(entry) => deliveries.push(`sink:${entry.message}`)],
      errorSource.source,
      { now: fixedNow },
    )
    service.subscribe((entry) => {
      deliveries.push(`reporter:${entry.message}`)
      if (entry.message === 'first') {
        service.captureException(new Error('reporter failed'))
      }
    })
    service.subscribe((entry) => deliveries.push(`audit:${entry.message}`))

    service.info('first')
    service.info('second')

    expect(deliveries).toEqual([
      'sink:first',
      'reporter:first',
      'audit:first',
      'sink:reporter failed',
      'reporter:reporter failed',
      'audit:reporter failed',
      'sink:second',
      'reporter:second',
      'audit:second',
    ])
  })

  test('keeps nested entries from different receivers in the order they were logged', () => {
    const { service, entries } = createRecordingService([
      (entry) => {
        if (entry.message === 'outer') service.warn('from the sink')
      },
    ])
    service.subscribe((entry) => {
      if (entry.message === 'outer') service.error('from listener one')
      if (entry.message === 'from the sink') service.info('second level')
    })
    service.subscribe((entry) => {
      if (entry.message === 'outer') service.error('from listener two')
    })

    service.info('outer')

    expect(entries.map((entry) => [entry.level, entry.message])).toEqual([
      ['info', 'outer'],
      ['warn', 'from the sink'],
      ['error', 'from listener one'],
      ['error', 'from listener two'],
      ['info', 'second level'],
    ])
  })

  test('stops a listener that logs on every delivery and reports the dropped entry', () => {
    const { service, entries } = createRecordingService()
    service.subscribe(() => {
      service.captureException(new Error('reporter failed'))
    })

    service.info('one')
    service.info('two')

    // The listener also logs while it handles the first warning. That entry
    // is dropped too and reported by the second warning.
    expect(entries.map((entry) => [entry.level, entry.message])).toEqual([
      ['info', 'one'],
      ['error', 'reporter failed'],
      ['error', 'reporter failed'],
      ['error', 'reporter failed'],
      ['warn', 'Dropped 1 log entries produced while delivering other entries'],
      ['warn', 'Dropped 1 log entries produced while delivering other entries'],
      ['info', 'two'],
      ['error', 'reporter failed'],
      ['error', 'reporter failed'],
      ['error', 'reporter failed'],
      ['warn', 'Dropped 1 log entries produced while delivering other entries'],
      ['warn', 'Dropped 1 log entries produced while delivering other entries'],
    ])
  })

  test('reports every dropped entry, including one dropped while the warning is delivered', () => {
    const { service, entries } = createRecordingService()
    const seenByListener: string[] = []
    let nestedAttempts = 0
    service.subscribe((entry) => {
      seenByListener.push(entry.message)
      nestedAttempts += 1
      service.debug('nested')
    })

    service.info('outer')

    const deliveredNested = entries.filter(
      (entry) => entry.message === 'nested',
    ).length
    const reportedDrops = entries
      .map((entry) => /^Dropped (\d+) log entries/.exec(entry.message))
      .reduce((total, match) => total + (match ? Number(match[1]) : 0), 0)

    expect(nestedAttempts).toBe(5)
    expect(deliveredNested).toBe(3)
    expect(reportedDrops).toBe(nestedAttempts - deliveredNested)
    expect(reportedDrops).toBe(2)
    // The second warning goes to the sinks only, so the listener is not
    // invoked again and cannot lose another entry.
    expect(seenByListener).toEqual([
      'outer',
      'nested',
      'nested',
      'nested',
      'Dropped 1 log entries produced while delivering other entries',
    ])
  })

  test('carries a drop caused by a sink during the last warning over to the next entry', () => {
    const errorSource = createControlledErrorSource()
    const messages: string[] = []
    let sinkAttempts = 0
    const service = createLogService(
      [
        (entry) => {
          messages.push(entry.message)
          sinkAttempts += 1
          service.debug('from sink')
        },
      ],
      errorSource.source,
      { now: fixedNow },
    )
    const reportedDrops = () =>
      messages
        .map((message) => /^Dropped (\d+) log entries/.exec(message))
        .reduce((total, match) => total + (match ? Number(match[1]) : 0), 0)
    const delivered = () =>
      messages.filter((message) => message === 'from sink').length

    service.info('one')
    // Attempts: one, three nested, two warnings. The drop made during the
    // second warning has nowhere to go yet.
    expect(sinkAttempts).toBe(6)
    expect(sinkAttempts - delivered()).toBe(3)
    expect(reportedDrops()).toBe(2)

    service.info('two')
    // It is reported with the next entry's drops, and one is pending again.
    expect(sinkAttempts - delivered() - reportedDrops()).toBe(1)
    expect(messages.slice(6, 12)).toEqual([
      'two',
      'from sink',
      'from sink',
      'from sink',
      'Dropped 2 log entries produced while delivering other entries',
      'Dropped 1 log entries produced while delivering other entries',
    ])
  })

  test('caps how many nested entries one outer entry can queue', () => {
    const { service, entries } = createRecordingService()
    service.subscribe((entry) => {
      if (entry.message !== 'outer') return
      for (let index = 0; index < 120; index += 1) {
        service.debug(`nested ${index}`)
      }
    })

    service.info('outer')
    service.info('next')

    expect(entries).toHaveLength(53)
    expect(entries[0].message).toBe('outer')
    expect(entries[1].message).toBe('nested 0')
    expect(entries[50].message).toBe('nested 49')
    expect(entries[51]).toEqual({
      level: 'warn',
      message: 'Dropped 70 log entries produced while delivering other entries',
      timestamp,
    })
    expect(entries[52].message).toBe('next')
  })

  test('start reports errors from the error source until stopped', () => {
    const { service, entries, errorSource } = createRecordingService()

    errorSource.emit(new Error('before start'))
    expect(entries).toEqual([])
    expect(errorSource.subscribeSpy).not.toHaveBeenCalled()

    const stop = service.start()
    errorSource.emit(new Error('uncaught'), { source: 'window.error' })
    errorSource.emit('rejected', { source: 'unhandledrejection' })

    expect(entries).toEqual([
      {
        level: 'error',
        message: 'uncaught',
        timestamp,
        context: { source: 'window.error' },
        error: expect.objectContaining({ name: 'Error', message: 'uncaught' }),
      },
      {
        level: 'error',
        message: 'rejected',
        timestamp,
        context: { source: 'unhandledrejection' },
        error: { name: 'NonError', message: 'rejected' },
      },
    ])

    stop()
    errorSource.emit(new Error('after stop'))

    expect(entries).toHaveLength(2)
    expect(errorSource.unsubscribeSpy).toHaveBeenCalledTimes(1)
  })

  test('overlapping starts share one set of handlers', () => {
    const { service, entries, errorSource } = createRecordingService()

    const stopFirst = service.start()
    const stopSecond = service.start()
    expect(errorSource.subscribeSpy).toHaveBeenCalledTimes(1)

    errorSource.emit(new Error('once'))
    expect(entries).toHaveLength(1)

    stopFirst()
    stopFirst()
    expect(errorSource.unsubscribeSpy).not.toHaveBeenCalled()
    errorSource.emit(new Error('still listening'))
    expect(entries).toHaveLength(2)

    stopSecond()
    expect(errorSource.unsubscribeSpy).toHaveBeenCalledTimes(1)
    errorSource.emit(new Error('stopped'))
    expect(entries).toHaveLength(2)

    const stopThird = service.start()
    expect(errorSource.subscribeSpy).toHaveBeenCalledTimes(2)
    errorSource.emit(new Error('restarted'))
    expect(entries).toHaveLength(3)
    stopThird()
  })
})

describe('serializeError', () => {
  test('keeps name, message, and stack of Error subclasses', () => {
    class ValidationError extends Error {
      override name = 'ValidationError'
    }
    const error = new ValidationError('Invalid input')

    expect(serializeError(error)).toEqual({
      name: 'ValidationError',
      message: 'Invalid input',
      stack: error.stack,
    })
  })

  test('omits a missing stack and survives values that cannot be stringified', () => {
    const withoutStack = new Error('no stack')
    withoutStack.stack = undefined

    expect(serializeError(withoutStack)).toEqual({
      name: 'Error',
      message: 'no stack',
    })
    expect(serializeError(10n)).toEqual({ name: 'NonError', message: '10' })
    expect(serializeError(Object.create(null))).toEqual({
      name: 'NonError',
      message: '{}',
    })
    expect(serializeError(Symbol('token'))).toEqual({
      name: 'NonError',
      message: 'Symbol(token)',
    })
  })
})

describe('createNoopLogService', () => {
  test('accepts every call and returns callable cleanups', () => {
    const service = createNoopLogService()

    service.debug('a')
    service.info('b')
    service.warn('c')
    service.error('d')
    service.captureException(new Error('e'))

    expect(() => service.subscribe(() => {})()).not.toThrow()
    expect(() => service.start()()).not.toThrow()
  })
})

describe('createBoundaryErrorReporter', () => {
  test('captures the error with the source and component stack', () => {
    const { service, entries } = createRecordingService()
    const report = createBoundaryErrorReporter(service, 'error-boundary')
    const error = new Error('render failed')

    report(error, { componentStack: '\n    at Widget\n    at App' })
    report(error, { componentStack: null })
    report(error, {})

    expect(entries.map((entry) => entry.context)).toEqual([
      {
        source: 'error-boundary',
        componentStack: '\n    at Widget\n    at App',
      },
      { source: 'error-boundary' },
      { source: 'error-boundary' },
    ])
    expect(entries.every((entry) => entry.message === 'render failed')).toBe(
      true,
    )
  })
})
