import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  TOUCH_PRIMARY_MEDIA_QUERY,
  useIsTouchDevice,
} from './use-is-touch-device'

type ChangeListener = (event: MediaQueryListEvent) => void

interface MockMatchMediaController {
  readonly queries: string[]
  readonly mql: MediaQueryList
  readonly addEventListener: ReturnType<typeof vi.fn>
  readonly removeEventListener: ReturnType<typeof vi.fn>
  setMatches: (
    matches: boolean,
    options?: { omitEventMatches?: boolean },
  ) => void
}

function installMockMatchMedia(
  initialMatches: boolean,
): MockMatchMediaController {
  let currentMatches = initialMatches
  const queries: string[] = []
  const listeners = new Set<ChangeListener>()

  const addEventListener = vi.fn(
    (type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.add(listener as ChangeListener)
      }
    },
  )

  const removeEventListener = vi.fn(
    (type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'change' && typeof listener === 'function') {
        listeners.delete(listener as ChangeListener)
      }
    },
  )

  const mql = {
    get matches() {
      return currentMatches
    },
    media: TOUCH_PRIMARY_MEDIA_QUERY,
    onchange: null,
    addEventListener,
    removeEventListener,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList

  window.matchMedia = vi.fn((query: string) => {
    queries.push(query)
    return mql
  })

  return {
    queries,
    mql,
    addEventListener,
    removeEventListener,
    setMatches(matches, options) {
      currentMatches = matches
      const event = (
        options?.omitEventMatches
          ? { media: TOUCH_PRIMARY_MEDIA_QUERY }
          : { matches, media: TOUCH_PRIMARY_MEDIA_QUERY }
      ) as MediaQueryListEvent
      for (const listener of [...listeners]) {
        listener(event)
      }
    },
  }
}

const originalMatchMedia = window.matchMedia

afterEach(() => {
  window.matchMedia = originalMatchMedia
})

describe('useIsTouchDevice()', () => {
  test('returns false synchronously on a fine-pointer desktop', () => {
    const controller = installMockMatchMedia(false)
    const observedRenders: boolean[] = []

    const { result } = renderHook(() => {
      const value = useIsTouchDevice()
      observedRenders.push(value)
      return value
    })

    expect(result.current).toBe(false)
    expect(observedRenders).toEqual([false])
    expect(controller.queries).toContain(TOUCH_PRIMARY_MEDIA_QUERY)
    expect(TOUCH_PRIMARY_MEDIA_QUERY).toBe(
      '(pointer: coarse) and (hover: none)',
    )
  })

  test('returns true synchronously on a touch-primary mobile device', () => {
    const controller = installMockMatchMedia(true)
    const observedRenders: boolean[] = []

    const { result } = renderHook(() => {
      const value = useIsTouchDevice()
      observedRenders.push(value)
      return value
    })

    expect(result.current).toBe(true)
    expect(observedRenders).toEqual([true])
    expect(controller.queries).toContain(TOUCH_PRIMARY_MEDIA_QUERY)
  })

  test('updates reactively when the media query change event fires', () => {
    const controller = installMockMatchMedia(false)
    const { result } = renderHook(() => useIsTouchDevice())

    expect(result.current).toBe(false)

    act(() => {
      controller.setMatches(true)
    })
    expect(result.current).toBe(true)

    act(() => {
      controller.setMatches(false)
    })
    expect(result.current).toBe(false)

    act(() => {
      controller.setMatches(true, { omitEventMatches: true })
    })
    expect(result.current).toBe(true)
  })

  test('removes the change listener on unmount', () => {
    const controller = installMockMatchMedia(false)
    const { unmount } = renderHook(() => useIsTouchDevice())

    expect(controller.addEventListener).toHaveBeenCalledTimes(1)
    const [eventType, listener] = controller.addEventListener.mock.calls[0]
    expect(eventType).toBe('change')
    expect(typeof listener).toBe('function')

    unmount()

    expect(controller.removeEventListener).toHaveBeenCalledTimes(1)
    expect(controller.removeEventListener).toHaveBeenCalledWith(
      'change',
      listener,
    )
  })

  test('falls back to false when window.matchMedia is unavailable', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia

    const { result, unmount } = renderHook(() => useIsTouchDevice())

    expect(result.current).toBe(false)
    expect(() => unmount()).not.toThrow()
  })

  test('handles MediaQueryList instances without addEventListener safely', () => {
    window.matchMedia = vi.fn(
      (query: string) =>
        ({
          matches: true,
          media: query,
          onchange: null,
        }) as unknown as MediaQueryList,
    )

    const { result, unmount } = renderHook(() => useIsTouchDevice())

    expect(result.current).toBe(true)
    expect(() => unmount()).not.toThrow()
  })
})
