export type ConnectivityListener = (online: boolean) => void

export interface ConnectivitySource {
  isOnline(): boolean
  subscribe(listener: ConnectivityListener): () => void
}

export interface ConnectivityService {
  isOnline(): boolean
  subscribe(listener: ConnectivityListener): () => void
}

export function createConnectivityService(
  source: ConnectivitySource,
): ConnectivityService {
  const listeners = new Set<ConnectivityListener>()
  let unsubscribeSource: (() => void) | undefined
  let lastOnline: boolean | undefined

  const publish = (online: boolean) => {
    if (lastOnline === online) return
    lastOnline = online
    for (const listener of listeners) listener(online)
  }

  return {
    isOnline() {
      return source.isOnline()
    },
    subscribe(listener) {
      listeners.add(listener)
      if (unsubscribeSource === undefined) {
        lastOnline = source.isOnline()
        try {
          unsubscribeSource = source.subscribe(publish)
        } catch (error) {
          listeners.delete(listener)
          lastOnline = undefined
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
          lastOnline = undefined
        }
      }
    },
  }
}

export function createNoopConnectivityService(
  online = true,
): ConnectivityService {
  return {
    isOnline: () => online,
    subscribe: () => () => {},
  }
}
