/**
 * Civil (calendar) dates without a time zone.
 *
 * Sales reports group by the calendar day on which a sale happened in the
 * business's own time zone. Using JS `Date` objects for that is error-prone
 * (a UTC midnight silently becomes the previous day in UTC−x zones), so the
 * core represents every day as an ISO `YYYY-MM-DD` string plus an integer day
 * number (days since 1970-01-01). All arithmetic is done on day numbers with
 * UTC-only helpers, which never depend on the machine's local time zone.
 */

export type CivilDate = string; // 'YYYY-MM-DD'

const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidYmd(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    year >= 1000 &&
    year <= 9999 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatYmd(year: number, month: number, day: number): CivilDate {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseCivil(date: CivilDate): { year: number; month: number; day: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { year: y!, month: m!, day: d! };
}

export function toDayNumber(date: CivilDate): number {
  const { year, month, day } = parseCivil(date);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function fromDayNumber(dayNumber: number): CivilDate {
  const d = new Date(dayNumber * MS_PER_DAY);
  return formatYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Adds calendar months, clamping the day (Jan 31 + 1 month → Feb 28/29). */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const { year, month, day } = parseCivil(date);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return formatYmd(y, m, Math.min(day, daysInMonth(y, m)));
}

export function addYears(date: CivilDate, years: number): CivilDate {
  return addMonths(date, years * 12);
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(date: CivilDate): number {
  // 1970-01-01 was a Thursday (4).
  const n = toDayNumber(date);
  return ((((n + 3) % 7) + 7) % 7) + 1;
}

export function startOfWeek(date: CivilDate): CivilDate {
  return addDays(date, 1 - isoWeekday(date));
}

export function startOfMonth(date: CivilDate): CivilDate {
  const { year, month } = parseCivil(date);
  return formatYmd(year, month, 1);
}

export function endOfMonth(date: CivilDate): CivilDate {
  const { year, month } = parseCivil(date);
  return formatYmd(year, month, daysInMonth(year, month));
}

/** ISO-8601 week-numbering year and week, e.g. 2026-W01. */
export function isoWeek(date: CivilDate): { year: number; week: number } {
  const thursday = addDays(date, 4 - isoWeekday(date));
  const { year } = parseCivil(thursday);
  const jan1 = toDayNumber(formatYmd(year, 1, 1));
  return { year, week: Math.floor((toDayNumber(thursday) - jan1) / 7) + 1 };
}

/** Inclusive number of days between two civil dates. */
export function daysBetweenInclusive(start: CivilDate, end: CivilDate): number {
  return toDayNumber(end) - toDayNumber(start) + 1;
}

export function minDate(a: CivilDate, b: CivilDate): CivilDate {
  return a <= b ? a : b;
}

export function maxDate(a: CivilDate, b: CivilDate): CivilDate {
  return a >= b ? a : b;
}
