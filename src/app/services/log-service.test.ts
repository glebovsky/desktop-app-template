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

  test('drops entries logged while another entry is being delivered', () => {
    const entries: LogEntry[] = []
    const errorSource = createControlledErrorSource()
    const service = createLogService(
      [
        (entry) => {
          entries.push(entry)
          service.error('logged from inside a sink')
        },
      ],
      errorSource.source,
      { now: fixedNow },
    )
    service.subscribe(() => service.warn('logged from inside a listener'))

    service.info('first')
    service.info('second')

    expect(entries.map((entry) => entry.message)).toEqual(['first', 'second'])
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
