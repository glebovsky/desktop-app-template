export type CloseGuardListener = () => void
export type CloseRequestedListener = () => void

export interface CloseGuardAdapter {
  setActive(active: boolean): void
  subscribeCloseRequested?(listener: CloseRequestedListener): () => void
  confirmClose?(): Promise<void>
  cancelClose?(): void
}

export interface CloseGuardService {
  register(): () => void
  hasActiveGuards(): boolean
  subscribe(listener: CloseGuardListener): () => void
  subscribeCloseRequested(listener: CloseRequestedListener): () => void
  confirmClose(): Promise<void>
  cancelClose(): void
}

export function createCloseGuardService(
  adapter: CloseGuardAdapter,
): CloseGuardService {
  let activeCount = 0
  const listeners = new Set<CloseGuardListener>()
  const closeRequestedListeners = new Set<CloseRequestedListener>()
  let unsubscribeAdapterCloseRequested: (() => void) | undefined

  const notifyListeners = () => {
    for (const listener of [...listeners]) {
      listener()
    }
  }

  const notifyCloseRequested = () => {
    for (const listener of [...closeRequestedListeners]) {
      listener()
    }
  }

  return {
    register() {
      const wasActive = activeCount > 0
      activeCount += 1

      if (!wasActive) {
        try {
          adapter.setActive(true)
        } catch (error) {
          activeCount -= 1
          throw error
        }
        notifyListeners()
      }

      let released = false
      return () => {
        if (released) return
        released = true
        activeCount = Math.max(0, activeCount - 1)
        if (activeCount === 0) {
          try {
            adapter.setActive(false)
          } finally {
            notifyListeners()
          }
        }
      }
    },

    hasActiveGuards() {
      return activeCount > 0
    },

    subscribe(listener) {
      listeners.add(listener)
      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        listeners.delete(listener)
      }
    },

    subscribeCloseRequested(listener) {
      closeRequestedListeners.add(listener)
      if (
        unsubscribeAdapterCloseRequested === undefined &&
        adapter.subscribeCloseRequested !== undefined
      ) {
        try {
          unsubscribeAdapterCloseRequested =
            adapter.subscribeCloseRequested(notifyCloseRequested)
        } catch (error) {
          closeRequestedListeners.delete(listener)
          throw error
        }
      }

      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        closeRequestedListeners.delete(listener)
        if (
          closeRequestedListeners.size !== 0 ||
          unsubscribeAdapterCloseRequested === undefined
        ) {
          return
        }
        const unsubscribe = unsubscribeAdapterCloseRequested
        try {
          unsubscribe()
        } finally {
          unsubscribeAdapterCloseRequested = undefined
        }
      }
    },

    async confirmClose() {
      await adapter.confirmClose?.()
    },

    cancelClose() {
      adapter.cancelClose?.()
    },
  }
}

export function createNoopCloseGuardService(): CloseGuardService {
  return createCloseGuardService({
    setActive: () => {},
  })
}
