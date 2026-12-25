const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/i

const DEFAULT_DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}

interface IsoDateParts {
  readonly year: number
  readonly month: number
  readonly day: number
}

function parseIsoDateParts(
  raw: string | null | undefined,
): IsoDateParts | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  const match = ISO_DATE_PATTERN.exec(trimmed)
  if (!match) return undefined

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined
  }
  return { year, month, day }
}

/**
 * Strictly parses a calendar date (`YYYY-MM-DD`) into a local `Date` at local
 * midnight without UTC timezone drift, rejecting impossible rolled-over dates
 * such as `2026-02-31` or `2025-02-29`.
 */
export function parseIsoDateLocal(
  raw: string | null | undefined,
): Date | undefined {
  const parts = parseIsoDateParts(raw)
  if (!parts) return undefined

  const { year, month, day } = parts
  const date = new Date(year, month - 1, day)
  if (year < 100) {
    date.setFullYear(year, month - 1, day)
  }
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined
  }
  return date
}

/**
 * Strictly parses a calendar date (`YYYY-MM-DD`) into a UTC midnight `Date`,
 * rejecting impossible rolled-over dates.
 */
export function parseIsoDateUtc(
  raw: string | null | undefined,
): Date | undefined {
  const parts = parseIsoDateParts(raw)
  if (!parts) return undefined

  const { year, month, day } = parts
  const date = new Date(Date.UTC(year, month - 1, day))
  if (year < 100) {
    date.setUTCFullYear(year, month - 1, day)
  }
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined
  }
  return date
}

/**
 * Serializes a local `Date` to `YYYY-MM-DD` using local calendar fields
 * (`getFullYear`, `getMonth`, `getDate`) so timezones never shift the day.
 * Returns `""` for null, undefined, or invalid dates.
 */
export function toIsoDateString(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return ''
  const fullYear = date.getFullYear()
  if (fullYear < 0 || fullYear > 9999) return ''

  const year = String(fullYear).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Formats a `Date` instance via `Intl.DateTimeFormat`.
 * Returns `""` for null, undefined, or invalid dates.
 */
export function formatDate(
  date: Date | null | undefined,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  if (!date || Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(
    locale,
    options ?? DEFAULT_DATE_FORMAT_OPTIONS,
  ).format(date)
}

/**
 * Formats an ISO calendar date (`YYYY-MM-DD`) without timezone drift, or an
 * ISO timestamp string. Returns `""` for empty input and falls back safely to
 * the trimmed input for unparseable or impossible rolled-over dates.
 */
export function formatIsoDate(
  value: string | null | undefined,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  if (!value) return ''
  const trimmed = value.trim()
  if (!trimmed) return ''

  if (ISO_DATE_PATTERN.test(trimmed)) {
    const utcDate = parseIsoDateUtc(trimmed)
    return utcDate
      ? formatDate(
          utcDate,
          { ...(options ?? DEFAULT_DATE_FORMAT_OPTIONS), timeZone: 'UTC' },
          locale,
        )
      : trimmed
  }

  const timestampMatch = ISO_TIMESTAMP_PATTERN.exec(trimmed)
  if (!timestampMatch) return trimmed

  const datePart = timestampMatch[1]
  if (!parseIsoDateLocal(datePart)) return trimmed

  const normalized = trimmed
    .toUpperCase()
    .replace(' ', 'T')
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return trimmed

  return formatDate(parsed, options, locale)
}
