import { TIMEZONE } from './constants';
import { createValidationError } from './errors';

const CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_MONTH_REGEX = /^(\d{4})-(\d{2})$/;

export interface CalendarDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      throw createValidationError(`Invalid month: ${String(month)}`);
  }
}

export function parseCalendarDate(dateStr: string): CalendarDateParts {
  const match = CALENDAR_DATE_REGEX.exec(dateStr);
  if (!match) {
    throw createValidationError(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) {
    throw createValidationError(`Invalid month in date: ${dateStr}`);
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    throw createValidationError(`Invalid day in date: ${dateStr}`);
  }

  return { year, month, day };
}

export function isValidCalendarDate(dateStr: string): boolean {
  const match = CALENDAR_DATE_REGEX.exec(dateStr);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseYearMonth(yearMonth: string): { year: number; month: number } {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match) {
    throw createValidationError(`Invalid YYYY-MM month: ${yearMonth}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw createValidationError(`Invalid month in YYYY-MM: ${yearMonth}`);
  }
  return { year, month };
}

export function isValidYearMonth(yearMonth: string): boolean {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match) {
    return false;
  }
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function formatCalendarDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  const formatted = `${y}-${m}-${d}`;
  parseCalendarDate(formatted);
  return formatted;
}

export function compareCalendarDates(a: string, b: string): -1 | 0 | 1 {
  parseCalendarDate(a);
  parseCalendarDate(b);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// Howard Hinnant's civil-from-days / days-from-civil integer algorithms (days since 1970-01-01).
// Pure integer math avoids Date timezone and DST pitfalls completely.
export function daysSinceEpochFromCalendarDate(dateStr: string): number {
  const { year, month, day } = parseCalendarDate(dateStr);
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

export function calendarDateFromDaysSinceEpoch(days: number): string {
  if (!Number.isSafeInteger(days)) {
    throw createValidationError('Day offset must be a safe integer');
  }
  const shifted = days + 719_468;
  const era = Math.floor(shifted / 146_097);
  const dayOfEra = shifted - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1_460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const yearBase = yearOfEra + era * 400;
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const mp = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = yearBase + (month <= 2 ? 1 : 0);
  return formatCalendarDate(year, month, day);
}

export function addDaysToCalendarDate(dateStr: string, deltaDays: number): string {
  if (!Number.isSafeInteger(deltaDays)) {
    throw createValidationError('deltaDays must be a safe integer');
  }
  return calendarDateFromDaysSinceEpoch(daysSinceEpochFromCalendarDate(dateStr) + deltaDays);
}

// 0 = Sunday .. 6 = Saturday (1970-01-01 was Thursday = 4).
export function dayOfWeekFromCalendarDate(dateStr: string): number {
  const days = daysSinceEpochFromCalendarDate(dateStr);
  return (((days + 4) % 7) + 7) % 7;
}

export function monthBounds(yearMonth: string): { start: string; end: string } {
  const { year, month } = parseYearMonth(yearMonth);
  const lastDay = daysInMonth(year, month);
  return {
    start: formatCalendarDate(year, month, 1),
    end: formatCalendarDate(year, month, lastDay),
  };
}

export function todayInKolkata(instant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}
