import type { LogService } from './log-service'

/**
 * URL protocols `PlatformService.openExternal` hands to the browser or the
 * system. The Rust `desktop_open_external` command allows the same two.
 */
export const EXTERNAL_URL_PROTOCOLS: readonly string[] = ['https:', 'mailto:']

/**
 * Longest URL `openExternal` accepts, in UTF-8 bytes. It applies to the string
 * passed in and to the normalized URL, which can be longer. A longer URL is
 * rejected, never cut. `MAX_EXTERNAL_URL_BYTES` in
 * `src-tauri/src/desktop_open_external.rs` is the same number.
 */
export const MAX_EXTERNAL_URL_BYTES = 2048

export type ExternalUrlCheck =
  | {
      readonly ok: true
      /** The URL as the parser normalized it. This is the string to open. */
      readonly href: string
    }
  | { readonly ok: false; readonly reason: 'malformed' | 'too-long' }
  | {
      readonly ok: false
      readonly reason: 'protocol-not-allowed'
      readonly protocol: string
    }

function exceedsByteLimit(value: string): boolean {
  // A string has at least one byte per UTF-16 code unit, and at most three.
  if (value.length > MAX_EXTERNAL_URL_BYTES) return true
  if (value.length * 3 <= MAX_EXTERNAL_URL_BYTES) return false
  return new TextEncoder().encode(value).length > MAX_EXTERNAL_URL_BYTES
}

/**
 * Parses `url` and accepts it only when it is an `https:` or `mailto:` URL of
 * at most `MAX_EXTERNAL_URL_BYTES` bytes.
 */
export function checkExternalUrl(url: string): ExternalUrlCheck {
  // Checked before parsing, so an oversized string is never parsed.
  if (typeof url === 'string' && exceedsByteLimit(url)) {
    return { ok: false, reason: 'too-long' }
  }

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

  // Normalizing percent-encodes some characters, so the result can outgrow an
  // input that was within the limit. `href` is ASCII: one byte per code unit.
  if (parsed.href.length > MAX_EXTERNAL_URL_BYTES) {
    return { ok: false, reason: 'too-long' }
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
 * `warn` entry) when the URL is rejected or `open` throws or rejects. It
 * never throws. `true` means `open` returned, which is as much as the
 * platform reports. See `PlatformService.openExternal`.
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
