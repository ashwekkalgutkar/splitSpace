import {
  addDaysToCalendarDate,
  daysInMonth,
  formatCalendarDate,
  parseCalendarDate,
} from './calendar';
import { MAX_RECURRENCE_CATCHUP_PERIODS, type RecurrenceCadence } from './constants';
import { createValidationError } from './errors';

export interface RecurrenceScheduleInput {
  readonly cadence: RecurrenceCadence;
  readonly startDate: string;
  readonly dayOfMonth?: number | undefined;
  readonly asOfDate: string;
  readonly materializedPeriods?: ReadonlySet<string> | readonly string[] | undefined;
  readonly maxPeriods?: number | undefined;
}

export function monthlyDueDateForYearMonth(
  year: number,
  month: number,
  dayOfMonth: number,
): string {
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    throw createValidationError(`dayOfMonth must be between 1 and 31, got ${String(dayOfMonth)}`);
  }
  const clampedDay = Math.min(dayOfMonth, daysInMonth(year, month));
  return formatCalendarDate(year, month, clampedDay);
}

/**
 * Enumerates unmaterialized due periods (`YYYY-MM-DD`) in ascending chronological
 * order from `startDate` through `asOfDate`, never backfilling before `startDate`,
 * capped at `maxPeriods` (default 24). Uses pure calendar-string math (no Date day math).
 */
export function getDuePeriods(input: RecurrenceScheduleInput): string[] {
  parseCalendarDate(input.startDate);
  parseCalendarDate(input.asOfDate);

  const maxPeriods = input.maxPeriods ?? MAX_RECURRENCE_CATCHUP_PERIODS;
  if (!Number.isInteger(maxPeriods) || maxPeriods < 1) {
    throw createValidationError('maxPeriods must be a positive integer');
  }

  if (input.asOfDate < input.startDate) {
    return [];
  }

  const materialized =
    input.materializedPeriods instanceof Set
      ? input.materializedPeriods
      : new Set(input.materializedPeriods ?? []);

  const due: string[] = [];

  if (input.cadence === 'weekly') {
    let cursor = input.startDate;
    while (cursor <= input.asOfDate && due.length < maxPeriods) {
      if (!materialized.has(cursor)) {
        due.push(cursor);
      }
      cursor = addDaysToCalendarDate(cursor, 7);
    }
    return due;
  }

  const dayOfMonth = input.dayOfMonth;
  if (dayOfMonth === undefined) {
    throw createValidationError('dayOfMonth is required for monthly cadence');
  }

  const startParts = parseCalendarDate(input.startDate);
  let year = startParts.year;
  let month = startParts.month;

  while (due.length < maxPeriods) {
    const candidate = monthlyDueDateForYearMonth(year, month, dayOfMonth);
    if (candidate > input.asOfDate) {
      break;
    }
    if (candidate >= input.startDate && !materialized.has(candidate)) {
      due.push(candidate);
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }

  return due;
}

export function getNextDuePeriod(input: {
  readonly cadence: RecurrenceCadence;
  readonly startDate: string;
  readonly dayOfMonth?: number | undefined;
  readonly afterDate: string;
}): string {
  parseCalendarDate(input.startDate);
  parseCalendarDate(input.afterDate);

  if (input.cadence === 'weekly') {
    let cursor = input.startDate;
    while (cursor <= input.afterDate) {
      cursor = addDaysToCalendarDate(cursor, 7);
    }
    return cursor;
  }

  const dayOfMonth = input.dayOfMonth;
  if (dayOfMonth === undefined) {
    throw createValidationError('dayOfMonth is required for monthly cadence');
  }

  const startParts = parseCalendarDate(input.startDate);
  const afterParts = parseCalendarDate(input.afterDate);

  // Jump directly to max(startDate, afterDate) month so old startDates stay O(1).
  let year =
    input.afterDate > input.startDate ? afterParts.year : startParts.year;
  let month =
    input.afterDate > input.startDate ? afterParts.month : startParts.month;

  for (;;) {
    const candidate = monthlyDueDateForYearMonth(year, month, dayOfMonth);
    if (candidate >= input.startDate && candidate > input.afterDate) {
      return candidate;
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}
