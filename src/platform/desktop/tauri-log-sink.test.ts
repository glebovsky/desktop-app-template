import {
  type CapturedErrorListener,
  createLogService,
  type LogEntry,
} from '@app/services/log-service'
import { describe, expect, test, vi } from 'vitest'

import {
  createTauriLogSink,
  DESKTOP_LOG_MAX_MESSAGE_LENGTH,
  formatDesktopLogMessage,
  type TauriLogInvoke,
} from './tauri-log-sink'

const timestamp = '2026-12-02T10:00:00.000Z'

async function flushAsyncWork(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('formatDesktopLogMessage', () => {
  test('returns the bare message when there is nothing else to add', () => {
    expect(
      formatDesktopLogMessage({ level: 'info', message: 'Saved', timestamp }),
    ).toBe('Saved')
  })

  test('appends the error and context as single-line JSON', () => {
    const message = formatDesktopLogMessage({
      level: 'error',
      message: 'boom',
      timestamp,
      context: { source: 'error-boundary', componentStack: '\n    at App' },
      error: { name: 'Error', message: 'boom', stack: 'Error: boom\n    at x' },
    })

    expect(message).toBe(
      'boom error={"name":"Error","message":"boom","stack":"Error: boom\\n    at x"} context={"source":"error-boundary","componentStack":"\\n    at App"}',
    )
    expect(message).not.toContain('\n')
  })

  test('survives context that cannot be serialized', () => {
    const circular: Record<string, unknown> = {}
    circular.self = circular

    expect(
      formatDesktopLogMessage({
        level: 'warn',
        message: 'odd',
        timestamp,
        context: circular,
        error: { name: 'Error', message: 'odd' },
      }),
    ).toBe(
      'odd error={"name":"Error","message":"odd"} context=[unserializable]',
    )
    expect(
      formatDesktopLogMessage({
        level: 'warn',
        message: 'big',
        timestamp,
        context: { count: 10n },
      }),
    ).toBe('big context=[unserializable]')
  })

  test('caps the message length without splitting a surrogate pair', () => {
    const long = formatDesktopLogMessage({
      level: 'info',
      message: 'x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH + 500),
      timestamp,
    })
    expect(long).toBe('x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH))

    // The emoji straddles the limit, so the cut drops it whole.
    const straddling = formatDesktopLogMessage({
      level: 'info',
      message: `${'x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH - 1)}🚀tail`,
      timestamp,
    })
    expect(straddling).toBe('x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH - 1))

    const fitting = formatDesktopLogMessage({
      level: 'info',
      message: `${'x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH - 2)}🚀tail`,
      timestamp,
    })
    expect(fitting).toBe(`${'x'.repeat(DESKTOP_LOG_MAX_MESSAGE_LENGTH - 2)}🚀`)
  })
})

describe('createTauriLogSink', () => {
  test('invokes desktop_log with the level and formatted message', () => {
    const invoke = vi.fn<TauriLogInvoke>(async () => {})
    const sink = createTauriLogSink({ invoke })

    sink({ level: 'debug', message: 'route changed', timestamp })
    sink({
      level: 'error',
      message: 'boom',
      timestamp,
      context: { source: 'window.error' },
      error: { name: 'TypeError', message: 'boom' },
    })

    expect(invoke.mock.calls).toEqual([
      ['desktop_log', { level: 'debug', message: 'route changed' }],
      [
        'desktop_log',
        {
          level: 'error',
          message:
            'boom error={"name":"TypeError","message":"boom"} context={"source":"window.error"}',
        },
      ],
    ])
  })

  test('never sends more than the length cap over IPC', () => {
    const invoke = vi.fn<TauriLogInvoke>(async () => {})
    const sink = createTauriLogSink({ invoke })

    sink({
      level: 'error',
      message: 'x'.repeat(1_000_000),
      timestamp,
      context: { payload: 'y'.repeat(1_000_000) },
      error: { name: 'Error', message: 'z'.repeat(1_000_000) },
    })

    expect(invoke).toHaveBeenCalledTimes(1)
    expect(invoke.mock.calls[0][1].message).toHaveLength(
      DESKTOP_LOG_MAX_MESSAGE_LENGTH,
    )
  })

  test('swallows a rejected invoke without an unhandled rejection', async () => {
    const onUnhandledRejection = vi.fn()
    process.on('unhandledRejection', onUnhandledRejection)

    try {
      const invoke = vi.fn<TauriLogInvoke>(async () => {
        throw new Error('desktop_log not allowed')
      })
      const sink = createTauriLogSink({ invoke })

      expect(() =>
        sink({ level: 'error', message: 'boom', timestamp }),
      ).not.toThrow()
      await flushAsyncWork()

      expect(invoke).toHaveBeenCalledTimes(1)
      expect(onUnhandledRejection).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', onUnhandledRejection)
    }
  })

  test('swallows an invoke that throws synchronously', () => {
    const invoke = vi.fn<TauriLogInvoke>(() => {
      throw new Error('IPC unavailable')
    })
    const sink = createTauriLogSink({ invoke })

    expect(() =>
      sink({ level: 'error', message: 'boom', timestamp }),
    ).not.toThrow()
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  test('a failing invoke never re-enters the logger or blocks other sinks', async () => {
    const errorListeners = new Set<CapturedErrorListener>()
    const invoke = vi.fn<TauriLogInvoke>(async () => {
      throw new Error('IPC rejected')
    })
    const consoleEntries: LogEntry[] = []
    const service = createLogService(
      [(entry) => consoleEntries.push(entry), createTauriLogSink({ invoke })],
      {
        subscribe(listener) {
          errorListeners.add(listener)
          return () => errorListeners.delete(listener)
        },
      },
    )
    const stop = service.start()

    for (const listener of errorListeners) {
      listener(new Error('render crashed'), { source: 'window.error' })
    }
    await flushAsyncWork()
    stop()

    expect(invoke).toHaveBeenCalledTimes(1)
    expect(consoleEntries.map((entry) => entry.message)).toEqual([
      'render crashed',
    ])
  })
})
