import { useAppServices } from '@app/providers'
import { checkExternalUrl } from '@app/services/external-url'
import type { ComponentPropsWithoutRef, MouseEvent } from 'react'

interface ExternalLinkProps
  extends Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'target' | 'rel'> {
  /** An `https:` or `mailto:` URL. Anything else renders without a link. */
  readonly href: string
}

/**
 * A link that leaves the app. It renders a real anchor, so the URL can be
 * copied and assistive technology announces a link. In the browser the anchor
 * opens a new tab by itself. On desktop a click or a middle click goes to
 * `platform.openExternal`, because the webview refuses to navigate away from
 * the app.
 *
 * A URL `openExternal` would refuse is rendered as an anchor without `href`,
 * which is plain text to the browser, so both platforms behave the same.
 */
export function ExternalLink({
  href,
  onClick,
  onAuxClick,
  children,
  ...props
}: ExternalLinkProps) {
  const { platform } = useAppServices()
  const check = checkExternalUrl(href)

  if (!check.ok) {
    return <a {...props}>{children}</a>
  }

  const openOnDesktop = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || platform.kind !== 'desktop') return

    event.preventDefault()
    void platform.openExternal(check.href)
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    openOnDesktop(event)
  }

  // A middle click fires `auxclick` and no `click`. In a browser it opens a
  // background tab. The desktop webview would drop it without this handler.
  const handleAuxClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onAuxClick?.(event)
    if (event.button === 1) openOnDesktop(event)
  }

  return (
    <a
      {...props}
      href={check.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      onAuxClick={handleAuxClick}
    >
      {children}
    </a>
  )
}
