import fc from 'fast-check';

import {
  addDaysToCalendarDate,
  dayOfWeekFromCalendarDate,
  daysInMonth,
  daysSinceEpochFromCalendarDate,
  formatCalendarDate,
  getDuePeriods,
  getNextDuePeriod,
  monthBounds,
  parseCalendarDate,
} from '../src';

describe('calendar and recurrence unit tests', () => {
  test('clamps month-end days across 31-day, 30-day, and leap/non-leap February months', () => {
    const due = getDuePeriods({
      cadence: 'monthly',
      startDate: '2024-01-31',
      dayOfMonth: 31,
      asOfDate: '2024-05-31',
    });
    expect(due).toEqual([
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
      '2024-04-30',
      '2024-05-31',
    ]);

    const nonLeap = getDuePeriods({
      cadence: 'monthly',
      startDate: '2025-01-31',
      dayOfMonth: 31,
      asOfDate: '2025-03-31',
    });
    expect(nonLeap).toEqual(['2025-01-31', '2025-02-28', '2025-03-31']);
  });

  test('never backfills before startDate and skips materialized periods with 24-period cap', () => {
    const noBackfill = getDuePeriods({
      cadence: 'monthly',
      startDate: '2026-01-15',
      dayOfMonth: 10,
      asOfDate: '2026-03-15',
    });
    expect(noBackfill).toEqual(['2026-02-10', '2026-03-10']);

    const capped = getDuePeriods({
      cadence: 'monthly',
      startDate: '2023-01-01',
      dayOfMonth: 1,
      asOfDate: '2026-06-01',
      materializedPeriods: ['2023-01-01', '2023-02-01'],
    });
    expect(capped).toHaveLength(24);
    expect(capped[0]).toBe('2023-03-01');
    expect(capped[23]).toBe('2025-02-01');
  });

  test('weekly cadence stays on exact weekday across month and leap boundaries', () => {
    const due = getDuePeriods({
      cadence: 'weekly',
      startDate: '2024-02-25',
      asOfDate: '2024-03-17',
    });
    expect(due).toEqual(['2024-02-25', '2024-03-03', '2024-03-10', '2024-03-17']);
    for (const d of due) {
      expect(dayOfWeekFromCalendarDate(d)).toBe(0);
    }
  });

  test('monthBounds computes strict inclusive calendar boundaries', () => {
    expect(monthBounds('2024-02')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(monthBounds('2025-02')).toEqual({ start: '2025-02-01', end: '2025-02-28' });
    expect(monthBounds('2100-02')).toEqual({ start: '2100-02-01', end: '2100-02-28' });
    expect(monthBounds('2000-02')).toEqual({ start: '2000-02-01', end: '2000-02-29' });
  });

  test('getNextDuePeriod returns strictly future period on or after startDate', () => {
    expect(
      getNextDuePeriod({
        cadence: 'monthly',
        startDate: '2026-01-31',
        dayOfMonth: 31,
        afterDate: '2026-01-31',
      }),
    ).toBe('2026-02-28');
    expect(
      getNextDuePeriod({
        cadence: 'weekly',
        startDate: '2026-03-01',
        afterDate: '2026-03-01',
      }),
    ).toBe('2026-03-08');
  });
});

const calendarDateArb = fc
  .record({
    year: fc.integer({ min: 1990, max: 2060 }),
    month: fc.integer({ min: 1, max: 12 }),
    dayOffset: fc.integer({ min: 1, max: 31 }),
  })
  .map(({ year, month, dayOffset }) =>
    formatCalendarDate(year, month, Math.min(dayOffset, daysInMonth(year, month))),
  );

describe('calendar and recurrence property tests', () => {
  test('addDays and daysSinceEpoch are exact inverses', () => {
    fc.assert(
      fc.property(calendarDateArb, fc.integer({ min: -2000, max: 2000 }), (dateStr, delta) => {
        const shifted = addDaysToCalendarDate(dateStr, delta);
        expect(addDaysToCalendarDate(shifted, -delta)).toBe(dateStr);
        expect(
          daysSinceEpochFromCalendarDate(shifted) - daysSinceEpochFromCalendarDate(dateStr),
        ).toBe(delta);
      }),
      { numRuns: 150 },
    );
  });

  test('monthly recurrence is strictly monotonic, clamped, bounded, and never before startDate', () => {
    fc.assert(
      fc.property(
        calendarDateArb,
        calendarDateArb,
        fc.integer({ min: 1, max: 31 }),
        (d1, d2, dayOfMonth) => {
          const [startDate, asOfDate] = d1 <= d2 ? [d1, d2] : [d2, d1];
          const periods = getDuePeriods({
            cadence: 'monthly',
            startDate,
            dayOfMonth,
            asOfDate,
          });
          expect(periods.length).toBeLessThanOrEqual(24);
          for (let i = 0; i < periods.length; i += 1) {
            const p = periods[i];
            expect(p).toBeDefined();
            if (p === undefined) continue;
            expect(p >= startDate).toBe(true);
            expect(p <= asOfDate).toBe(true);
            const parts = parseCalendarDate(p);
            expect(parts.day).toBe(Math.min(dayOfMonth, daysInMonth(parts.year, parts.month)));
            if (i > 0) {
              const prev = periods[i - 1];
              expect(prev !== undefined && prev < p).toBe(true);
            }
          }
        },
      ),
      { numRuns: 150 },
    );
  });
});
