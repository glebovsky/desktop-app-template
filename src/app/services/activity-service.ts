export type ActivitySignal =
  | { readonly type: 'browser-blurred' }
  | { readonly type: 'browser-focused' }
  | { readonly type: 'browser-hidden' }
  | { readonly type: 'browser-visible' }
  | { readonly type: 'user-idle' }
  | { readonly type: 'window-blurred' }
  | { readonly type: 'window-focused' }
  | { readonly type: 'window-minimized' }
  | { readonly type: 'screen-locked' }
  | { readonly type: 'screen-unlocked' }
  | { readonly type: 'system-suspended' }
  | { readonly type: 'system-woke' }

export type ActivityListener = (signal: ActivitySignal) => void

export interface ActivitySource {
  subscribe(listener: ActivityListener): () => void
}

export interface ActivityService {
  subscribe(listener: ActivityListener): () => void
}

export function createActivityService(source: ActivitySource): ActivityService {
  const listeners = new Set<ActivityListener>()
  let unsubscribeSource: (() => void) | undefined

  const publish = (signal: ActivitySignal) => {
    for (const listener of listeners) listener(signal)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      if (unsubscribeSource === undefined) {
        try {
          unsubscribeSource = source.subscribe(publish)
        } catch (error) {
          listeners.delete(listener)
          throw error
        }
      }

      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        listeners.delete(listener)
        if (listeners.size !== 0 || unsubscribeSource === undefined) return
        const unsubscribe = unsubscribeSource
        try {
          unsubscribe()
        } finally {
          unsubscribeSource = undefined
        }
      }
    },
  }
}
