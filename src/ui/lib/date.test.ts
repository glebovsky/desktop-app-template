import { describe, expect, test } from 'vitest'

import {
  formatDate,
  formatIsoDate,
  parseIsoDateLocal,
  parseIsoDateUtc,
  toIsoDateString,
} from './date'

describe('date helpers', () => {
  describe('parseIsoDateLocal', () => {
    test('parses valid calendar dates into local midnight without UTC drift', () => {
      const date = parseIsoDateLocal('2026-04-15')
      expect(date).toBeInstanceOf(Date)
      expect(date?.getFullYear()).toBe(2026)
      expect(date?.getMonth()).toBe(3)
      expect(date?.getDate()).toBe(15)
      expect(date?.getHours()).toBe(0)
      expect(date?.getMinutes()).toBe(0)
      expect(date?.getSeconds()).toBe(0)

      const trimmed = parseIsoDateLocal('  2026-01-01  ')
      expect(trimmed?.getFullYear()).toBe(2026)
      expect(trimmed?.getMonth()).toBe(0)
      expect(trimmed?.getDate()).toBe(1)

      const yearEnd = parseIsoDateLocal('2026-12-31')
      expect(yearEnd?.getFullYear()).toBe(2026)
      expect(yearEnd?.getMonth()).toBe(11)
      expect(yearEnd?.getDate()).toBe(31)
    })

    test('handles leap years and boundary years accurately', () => {
      const leap2024 = parseIsoDateLocal('2024-02-29')
      expect(leap2024?.getFullYear()).toBe(2024)
      expect(leap2024?.getMonth()).toBe(1)
      expect(leap2024?.getDate()).toBe(29)

      const leap2000 = parseIsoDateLocal('2000-02-29')
      expect(leap2000?.getFullYear()).toBe(2000)
      expect(leap2000?.getMonth()).toBe(1)
      expect(leap2000?.getDate()).toBe(29)

      const earlyYear = parseIsoDateLocal('0050-06-15')
      expect(earlyYear?.getFullYear()).toBe(50)
      expect(earlyYear?.getMonth()).toBe(5)
      expect(earlyYear?.getDate()).toBe(15)

      const yearOne = parseIsoDateLocal('0001-01-01')
      expect(yearOne?.getFullYear()).toBe(1)
      expect(yearOne?.getMonth()).toBe(0)
      expect(yearOne?.getDate()).toBe(1)

      const maxYear = parseIsoDateLocal('9999-12-31')
      expect(maxYear?.getFullYear()).toBe(9999)
      expect(maxYear?.getMonth()).toBe(11)
      expect(maxYear?.getDate()).toBe(31)
    })

    test('rejects impossible rolled-over dates and out-of-range components', () => {
      for (const invalid of [
        '2026-02-31',
        '2026-02-29',
        '2025-02-29',
        '1900-02-29',
        '0099-02-29',
        '2026-04-31',
        '2026-06-31',
        '2026-09-31',
        '2026-11-31',
        '2026-00-15',
        '2026-13-01',
        '2026-01-00',
        '2026-01-32',
      ]) {
        expect(parseIsoDateLocal(invalid), invalid).toBeUndefined()
      }
    })

    test('returns undefined for empty, whitespace, null, undefined, or non-ISO strings', () => {
      for (const input of [
        null,
        undefined,
        '',
        '   ',
        '2026-4-5',
        '26-04-05',
        '2026/04/15',
        '2026-04-15T00:00:00Z',
        'not-a-date',
      ]) {
        expect(parseIsoDateLocal(input), String(input)).toBeUndefined()
      }
    })
  })

  describe('parseIsoDateUtc', () => {
    test('parses valid calendar dates into UTC midnight', () => {
      const date = parseIsoDateUtc('2026-04-15')
      expect(date?.toISOString()).toBe('2026-04-15T00:00:00.000Z')

      const leap = parseIsoDateUtc('2024-02-29')
      expect(leap?.toISOString()).toBe('2024-02-29T00:00:00.000Z')

      const earlyLeap = parseIsoDateUtc('0004-02-29')
      expect(earlyLeap?.getUTCFullYear()).toBe(4)
      expect(earlyLeap?.getUTCMonth()).toBe(1)
      expect(earlyLeap?.getUTCDate()).toBe(29)
      expect(earlyLeap?.getUTCHours()).toBe(0)
    })

    test('rejects rolled-over, malformed, and empty values', () => {
      for (const invalid of [
        null,
        undefined,
        '',
        '   ',
        '2026-02-31',
        '2025-02-29',
        '1900-02-29',
        '2026-04-31',
        '2026-13-01',
        '2026-01-00',
        '2026-04-15T00:00:00Z',
      ]) {
        expect(parseIsoDateUtc(invalid), String(invalid)).toBeUndefined()
      }
    })
  })

  describe('toIsoDateString', () => {
    test('serializes local Date fields without UTC day-shift bugs', () => {
      const earlyMorning = new Date(2026, 0, 5, 0, 5, 0)
      const lateNight = new Date(2026, 0, 5, 23, 55, 0)
      expect(toIsoDateString(earlyMorning)).toBe('2026-01-05')
      expect(toIsoDateString(lateNight)).toBe('2026-01-05')

      const boundary = new Date(2024, 1, 29, 12, 0, 0)
      expect(toIsoDateString(boundary)).toBe('2024-02-29')

      const earlyYear = new Date(0)
      earlyYear.setHours(0, 0, 0, 0)
      earlyYear.setFullYear(50, 2, 7)
      expect(toIsoDateString(earlyYear)).toBe('0050-03-07')
    })

    test('round-trips cleanly with parseIsoDateLocal', () => {
      for (const iso of [
        '1900-01-01',
        '2000-02-29',
        '2024-02-29',
        '2026-01-01',
        '2026-12-31',
      ]) {
        expect(toIsoDateString(parseIsoDateLocal(iso))).toBe(iso)
      }
    })

    test('returns empty string for null, undefined, or invalid dates', () => {
      expect(toIsoDateString(null)).toBe('')
      expect(toIsoDateString(undefined)).toBe('')
      expect(toIsoDateString(new Date('invalid'))).toBe('')

      const bce = new Date(0)
      bce.setFullYear(-5, 0, 1)
      expect(toIsoDateString(bce)).toBe('')
    })
  })

  describe('formatDate', () => {
    test('formats Date instances with default and custom locale/options', () => {
      const date = new Date(2026, 3, 15)
      expect(formatDate(date, undefined, 'en-US')).toBe('Apr 15, 2026')
      expect(formatDate(date, undefined, 'en-GB')).toBe('15 Apr 2026')
      expect(
        formatDate(
          date,
          { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' },
          'en-US',
        ),
      ).toBe('Wed, April 15, 2026')

      const defaultFormatted = formatDate(date)
      expect(defaultFormatted).toContain('2026')
      expect(defaultFormatted).toContain('15')
    })

    test('returns empty string for null, undefined, or invalid dates', () => {
      expect(formatDate(null)).toBe('')
      expect(formatDate(undefined)).toBe('')
      expect(formatDate(new Date(Number.NaN))).toBe('')
    })
  })

  describe('formatIsoDate', () => {
    test('formats YYYY-MM-DD strings without timezone shift even when options.timeZone is set', () => {
      expect(formatIsoDate('2026-04-15', undefined, 'en-US')).toBe(
        'Apr 15, 2026',
      )
      expect(formatIsoDate(' 2024-02-29 ', undefined, 'en-US')).toBe(
        'Feb 29, 2024',
      )
      expect(formatIsoDate('2026-01-01', { dateStyle: 'long' }, 'en-GB')).toBe(
        '1 January 2026',
      )
      expect(
        formatIsoDate(
          '2026-04-15',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')
      expect(
        formatIsoDate(
          '2026-04-15',
          {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'America/Los_Angeles',
          },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')
    })

    test('formats ISO timestamp strings including lowercase t/z markers', () => {
      expect(
        formatIsoDate(
          '2026-04-15T14:30:00Z',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')

      expect(
        formatIsoDate(
          '2026-04-15 14:30:00+0000',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')

      expect(
        formatIsoDate(
          '2026-04-15T14:30:00z',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')

      expect(
        formatIsoDate(
          '2026-04-15t14:30:00z',
          { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
          'en-US',
        ),
      ).toBe('Apr 15, 2026')
    })

    test('returns empty string for empty or whitespace inputs', () => {
      expect(formatIsoDate(null)).toBe('')
      expect(formatIsoDate(undefined)).toBe('')
      expect(formatIsoDate('')).toBe('')
      expect(formatIsoDate('   ')).toBe('')
    })

    test('falls back safely for unparseable or impossible rolled-over date strings', () => {
      expect(formatIsoDate('2026-02-31', undefined, 'en-US')).toBe('2026-02-31')
      expect(formatIsoDate('2025-02-29', undefined, 'en-US')).toBe('2025-02-29')
      expect(formatIsoDate('2026-04-31', undefined, 'en-US')).toBe('2026-04-31')
      expect(formatIsoDate('2026-02-31T10:00:00Z', undefined, 'en-US')).toBe(
        '2026-02-31T10:00:00Z',
      )
      expect(formatIsoDate('not-a-date', undefined, 'en-US')).toBe('not-a-date')
      expect(formatIsoDate('  hello 1  ', undefined, 'en-US')).toBe('hello 1')
    })
  })
})
