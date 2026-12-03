import { createLogService, type LogEntry } from '@app/services/log-service'
import { describe, expect, test, vi } from 'vitest'

import { createNativeBrowserConsoleLogSink } from './native-browser-console-log-sink'
import {
  createNativeBrowserErrorSource,
  type NativeBrowserErrorTarget,
} from './native-browser-error-source'

const timestamp = '2026-12-02T10:00:00.000Z'

function createConsoleSpy() {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }
}

describe('createNativeBrowserConsoleLogSink', () => {
  test('writes each level to the matching console method', () => {
    const target = createConsoleSpy()
    const sink = createNativeBrowserConsoleLogSink(target)

    for (const level of ['debug', 'info', 'warn', 'error'] as const) {
      sink({ level, message: `${level} message`, timestamp })
    }

    expect(target.debug.mock.calls).toEqual([['debug message']])
    expect(target.info.mock.calls).toEqual([['info message']])
    expect(target.warn.mock.calls).toEqual([['warn message']])
    expect(target.error.mock.calls).toEqual([['error message']])
  })

  test('passes context and the serialized error as one details argument', () => {
    const target = createConsoleSpy()
    const sink = createNativeBrowserConsoleLogSink(target)
    const error = { name: 'Error', message: 'boom', stack: 'Error: boom' }

    sink({
      level: 'error',
      message: 'boom',
      timestamp,
      context: { source: 'window.error' },
      error,
    })
    sink({ level: 'warn', message: 'slow', timestamp, context: { ms: 900 } })

    expect(target.error.mock.calls).toEqual([
      ['boom', { context: { source: 'window.error' }, error }],
    ])
    expect(target.warn.mock.calls).toEqual([['slow', { context: { ms: 900 } }]])
  })
})

describe('createNativeBrowserErrorSource', () => {
  test('reports uncaught window errors with their location', () => {
    const listener = vi.fn()
    const unsubscribe = createNativeBrowserErrorSource().subscribe(listener)
    const error = new Error('uncaught')

    try {
      window.dispatchEvent(
        new ErrorEvent('error', {
          error,
          message: 'Uncaught Error: uncaught',
          filename: 'http://localhost/assets/index.js',
          lineno: 12,
          colno: 34,
        }),
      )
    } finally {
      unsubscribe()
    }

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(error, {
      source: 'window.error',
      filename: 'http://localhost/assets/index.js',
      lineno: 12,
      colno: 34,
    })
  })

  test('falls back to the event message when the error object is missing', () => {
    const listener = vi.fn()
    const unsubscribe = createNativeBrowserErrorSource().subscribe(listener)

    try {
      window.dispatchEvent(
        new ErrorEvent('error', { message: 'Script error.' }),
      )
      window.dispatchEvent(new ErrorEvent('error'))
    } finally {
      unsubscribe()
    }

    expect(listener.mock.calls).toEqual([
      ['Script error.', { source: 'window.error' }],
      ['Unknown error', { source: 'window.error' }],
    ])
  })

  test('reports unhandled promise rejections with their reason', () => {
    const listener = vi.fn()
    const unsubscribe = createNativeBrowserErrorSource().subscribe(listener)
    const reason = new Error('rejected')

    try {
      const event = new Event('unhandledrejection')
      Object.defineProperty(event, 'reason', { value: reason })
      window.dispatchEvent(event)
    } finally {
      unsubscribe()
    }

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(reason, {
      source: 'unhandledrejection',
    })
  })

  test('removes both listeners on unsubscribe and tolerates a second call', () => {
    const target: NativeBrowserErrorTarget = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    const unsubscribe = createNativeBrowserErrorSource(target).subscribe(
      () => {},
    )
    unsubscribe()
    unsubscribe()

    expect(vi.mocked(target.addEventListener).mock.calls).toEqual([
      ['error', expect.any(Function)],
      ['unhandledrejection', expect.any(Function)],
    ])
    expect(vi.mocked(target.removeEventListener).mock.calls).toEqual(
      vi.mocked(target.addEventListener).mock.calls,
    )
  })

  test('stops reporting window events after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = createNativeBrowserErrorSource().subscribe(listener)
    unsubscribe()

    window.dispatchEvent(new ErrorEvent('error', { message: 'late' }))
    window.dispatchEvent(new Event('unhandledrejection'))

    expect(listener).not.toHaveBeenCalled()
  })
})

describe('browser log service', () => {
  test('writes one console error entry per uncaught error and unhandled rejection', () => {
    const target = createConsoleSpy()
    const entries: LogEntry[] = []
    const service = createLogService(
      [createNativeBrowserConsoleLogSink(target)],
      createNativeBrowserErrorSource(),
    )
    service.subscribe((entry) => entries.push(entry))
    const stop = service.start()

    try {
      window.dispatchEvent(
        new ErrorEvent('error', { error: new TypeError('uncaught failure') }),
      )
      const rejection = new Event('unhandledrejection')
      Object.defineProperty(rejection, 'reason', {
        value: new Error('rejected promise'),
      })
      window.dispatchEvent(rejection)
    } finally {
      stop()
    }

    expect(entries.map((entry) => [entry.level, entry.message])).toEqual([
      ['error', 'uncaught failure'],
      ['error', 'rejected promise'],
    ])
    expect(target.error).toHaveBeenCalledTimes(2)
    expect(target.error.mock.calls[0]).toEqual([
      'uncaught failure',
      {
        context: { source: 'window.error' },
        error: expect.objectContaining({
          name: 'TypeError',
          message: 'uncaught failure',
        }),
      },
    ])
    expect(target.error.mock.calls[1]).toEqual([
      'rejected promise',
      {
        context: { source: 'unhandledrejection' },
        error: expect.objectContaining({ message: 'rejected promise' }),
      },
    ])
  })
})
