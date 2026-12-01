const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

interface BrowserViewTransition {
  readonly finished: Promise<unknown>
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => BrowserViewTransition
}

function getViewTransitionDocument(): ViewTransitionDocument {
  return document as ViewTransitionDocument
}

export function canStartBrowserViewTransition(): boolean {
  return (
    typeof getViewTransitionDocument().startViewTransition === 'function' &&
    !window.matchMedia(reducedMotionQuery).matches
  )
}

export function startBrowserViewTransition(
  update: () => void,
): BrowserViewTransition | undefined {
  if (!canStartBrowserViewTransition()) {
    update()
    return undefined
  }

  const viewTransitionDocument = getViewTransitionDocument()
  const startViewTransition = viewTransitionDocument.startViewTransition
  if (!startViewTransition) {
    update()
    return undefined
  }

  try {
    return startViewTransition.call(viewTransitionDocument, update)
  } catch {
    update()
    return undefined
  }
}
