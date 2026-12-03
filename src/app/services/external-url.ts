import type { LogService } from './log-service'

/**
 * URL protocols `PlatformService.openExternal` hands to the browser or the
 * system. The Rust `desktop_open_external` command allows the same two.
 */
export const EXTERNAL_URL_PROTOCOLS: readonly string[] = ['https:', 'mailto:']

export type ExternalUrlCheck =
  | {
      readonly ok: true
      /** The URL as the parser normalized it. This is the string to open. */
      readonly href: string
    }
  | { readonly ok: false; readonly reason: 'malformed' }
  | {
      readonly ok: false
      readonly reason: 'protocol-not-allowed'
      readonly protocol: string
    }

/** Parses `url` and accepts it only when it is an `https:` or `mailto:` URL. */
export function checkExternalUrl(url: string): ExternalUrlCheck {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { ok: false, reason: 'malformed' }
  }

  if (!EXTERNAL_URL_PROTOCOLS.includes(parsed.protocol)) {
    return {
      ok: false,
      reason: 'protocol-not-allowed',
      protocol: parsed.protocol,
    }
  }

  return { ok: true, href: parsed.href }
}

export type ExternalUrlLog = Pick<LogService, 'warn'>

function describeFailure(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message
  }
  return typeof error === 'string' ? error : 'Unknown error'
}

/**
 * Shared body of `PlatformService.openExternal`: validates `url`, hands the
 * normalized URL to the platform's `open`, and resolves `false` (after a
 * `warn` entry) when the URL is rejected or `open` fails. It never throws.
 *
 * The log entries leave the URL out, because it can carry a token.
 */
export async function openCheckedExternalUrl(
  url: string,
  open: (href: string) => void | Promise<void>,
  log?: ExternalUrlLog,
): Promise<boolean> {
  const check = checkExternalUrl(url)

  if (!check.ok) {
    log?.warn('Refused to open an external URL', {
      reason: check.reason,
      ...(check.reason === 'protocol-not-allowed'
        ? { protocol: check.protocol }
        : {}),
    })
    return false
  }

  try {
    await open(check.href)
    return true
  } catch (error) {
    log?.warn('Could not open an external URL', {
      cause: describeFailure(error),
    })
    return false
  }
}
