import { useEffect, useState } from 'react'

/**
 * Media query matching touch-primary devices (phones and tablets with a coarse
 * primary pointer and no hover capability), rather than narrow desktop windows.
 */
export const TOUCH_PRIMARY_MEDIA_QUERY = '(pointer: coarse) and (hover: none)'

function readIsTouchPrimary(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false
  }
  return window.matchMedia(TOUCH_PRIMARY_MEDIA_QUERY).matches
}

/**
 * Returns `true` when the primary input device is touch-only
 * (`(pointer: coarse) and (hover: none)`), and updates when media capabilities
 * change.
 *
 * Use `useIsTouchDevice` for input-capability decisions such as mobile camera
 * capture vs desktop drag-and-drop. Use `useIsMobile` from
 * `@ui/hooks/use-mobile` for narrow viewport layout breakpoints.
 */
export function useIsTouchDevice(): boolean {
  const [isTouchDevice, setIsTouchDevice] =
    useState<boolean>(readIsTouchPrimary)

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }

    const mql = window.matchMedia(TOUCH_PRIMARY_MEDIA_QUERY)
    setIsTouchDevice(mql.matches)

    if (typeof mql.addEventListener !== 'function') {
      return
    }

    const onChange = (event: MediaQueryListEvent) => {
      setIsTouchDevice(
        typeof event?.matches === 'boolean' ? event.matches : mql.matches,
      )
    }

    mql.addEventListener('change', onChange)
    return () => {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', onChange)
      }
    }
  }, [])

  return isTouchDevice
}
