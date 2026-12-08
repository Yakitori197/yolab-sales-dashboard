import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  addYears,
  daysBetweenInclusive,
  daysInMonth,
  endOfMonth,
  fromDayNumber,
  isoWeek,
  isoWeekday,
  isValidYmd,
  maxDate,
  minDate,
  startOfMonth,
  startOfWeek,
  toDayNumber,
} from '../date/civil';
import {
  detectSlashOrder,
  excelSerialToCivil,
  instantToCivil,
  isValidTimeZone,
  parseDate,
  toHalfWidth,
} from '../normalize/date';

const TPE = { timeZone: 'Asia/Taipei' };
const NY = { timeZone: 'America/New_York' };

describe('civil date arithmetic', () => {
  it('round-trips day numbers', () => {
    expect(toDayNumber('1970-01-01')).toBe(0);
    expect(fromDayNumber(0)).toBe('1970-01-01');
    expect(fromDayNumber(toDayNumber('2026-12-08'))).toBe('2026-12-08');
    expect(fromDayNumber(-1)).toBe('1969-12-31');
  });

  it('crosses month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('clamps month addition to the last day of the month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -13)).toBe('2024-12-15');
    expect(addYears('2024-02-29', -1)).toBe('2023-02-28');
  });

  it('knows leap years and month lengths', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(isValidYmd(2026, 2, 29)).toBe(false);
    expect(isValidYmd(2026, 13, 1)).toBe(false);
    expect(isValidYmd(999, 1, 1)).toBe(false);
    expect(isValidYmd(2026, 1, 1.5)).toBe(false);
  });

  it('computes ISO weekdays, weeks and month bounds', () => {
    expect(isoWeekday('2026-12-07')).toBe(1); // Monday
    expect(isoWeekday('2026-12-13')).toBe(7); // Sunday
    expect(isoWeekday('1969-12-29')).toBe(1);
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
    expect(isoWeek('2026-12-31')).toEqual({ year: 2026, week: 53 });
    expect(isoWeek('2027-01-03')).toEqual({ year: 2026, week: 53 });
    expect(isoWeek('2027-01-04')).toEqual({ year: 2027, week: 1 });
    expect(isoWeek('2024-12-30')).toEqual({ year: 2025, week: 1 });
    expect(startOfMonth('2026-02-17')).toBe('2026-02-01');
    expect(endOfMonth('2024-02-03')).toBe('2024-02-29');
    expect(daysBetweenInclusive('2026-01-01', '2026-01-31')).toBe(31);
    expect(minDate('2026-01-02', '2026-01-01')).toBe('2026-01-01');
    expect(maxDate('2026-01-02', '2026-01-01')).toBe('2026-01-02');
  });
});

describe('parseDate', () => {
  it('parses ISO and slash/dot/compact Y-M-D', () => {
    expect(parseDate('2026-12-08', TPE)).toBe('2026-12-08');
    expect(parseDate('2026-1-5', TPE)).toBe('2026-01-05');
    expect(parseDate('2026/12/8', TPE)).toBe('2026-12-08');
    expect(parseDate('2026.12.08', TPE)).toBe('2026-12-08');
    expect(parseDate('20261208', TPE)).toBe('2026-12-08');
    expect(parseDate(20261208, TPE)).toBe('2026-12-08');
    expect(parseDate('2026/12/08 23:59:59', TPE)).toBe('2026-12-08');
    expect(parseDate('  2026-12-08  ', TPE)).toBe('2026-12-08');
  });

  it('parses CJK and ROC (民國) dates', () => {
    expect(parseDate('2026年12月8日', TPE)).toBe('2026-12-08');
    expect(parseDate('民國115年12月8日', TPE)).toBe('2026-12-08');
    expect(parseDate('民国115年1月1日', TPE)).toBe('2026-01-01');
    expect(parseDate('115/12/08', TPE)).toBe('2026-12-08');
    expect(parseDate('99.1.5', TPE)).toBe('2010-01-05');
  });

  it('parses full-width digits', () => {
    expect(toHalfWidth('２０２６／１２／０８')).toBe('2026/12/08');
    expect(parseDate('２０２６\uFF0D１２\uFF0D０８', TPE)).toBe('2026-12-08');
  });

  it('resolves M/D/Y vs D/M/Y', () => {
    expect(parseDate('12/08/2026', TPE)).toBe('2026-12-08');
    expect(parseDate('12/08/2026', { ...TPE, slashOrder: 'dmy' })).toBe('2026-08-12');
    expect(parseDate('31/01/2026', TPE)).toBe('2026-01-31');
    expect(parseDate('01/31/2026', { ...TPE, slashOrder: 'dmy' })).toBe('2026-01-31');
    expect(detectSlashOrder(['31/01/2026', '02/03/2026', 5, '2026-01-01'])).toBe('dmy');
    expect(detectSlashOrder(['01/31/2026', '02/03/2026'])).toBe('mdy');
    expect(detectSlashOrder([])).toBe('mdy');
  });

  describe('time zones', () => {
    it('keeps wall-clock timestamps without an offset on the same day', () => {
      expect(parseDate('2026-12-31T23:30:00', TPE)).toBe('2026-12-31');
      expect(parseDate('2026-12-31 23:30', NY)).toBe('2026-12-31');
    });

    it('converts UTC instants into the report time zone', () => {
      // 2026-12-31 18:00 UTC is already 2027-01-01 02:00 in Taipei (UTC+8).
      expect(parseDate('2026-12-31T18:00:00Z', TPE)).toBe('2027-01-01');
      // …but still 2026-12-31 13:00 in New York (UTC−5).
      expect(parseDate('2026-12-31T18:00:00Z', NY)).toBe('2026-12-31');
      // Month boundary: 2026-02-28 16:30 UTC → 2026-03-01 00:30 in Taipei.
      expect(parseDate('2026-02-28T16:30:00.000Z', TPE)).toBe('2026-03-01');
    });

    it('honours explicit offsets', () => {
      expect(parseDate('2026-03-01T00:30:00+08:00', NY)).toBe('2026-02-28');
      expect(parseDate('2026-03-01T00:30:00+0800', TPE)).toBe('2026-03-01');
      expect(parseDate('2026-06-30T23:00:00-05:00', TPE)).toBe('2026-07-01');
    });

    it('handles daylight-saving transitions', () => {
      // US DST starts 2026-03-08 02:00 local; 06:59 UTC is 01:59 EST, 07:00 UTC is 03:00 EDT.
      expect(parseDate('2026-03-08T04:59:00Z', NY)).toBe('2026-03-07');
      expect(parseDate('2026-03-08T05:00:00Z', NY)).toBe('2026-03-08');
      expect(parseDate('2026-11-01T04:30:00Z', NY)).toBe('2026-11-01'); // 00:30 EDT
    });

    it('converts Date objects and validates zones', () => {
      expect(parseDate(new Date(Date.UTC(2026, 11, 31, 18)), TPE)).toBe('2027-01-01');
      expect(isValidTimeZone('Asia/Taipei')).toBe(true);
      expect(isValidTimeZone('Mars/Olympus')).toBe(false);
      expect(instantToCivil(Number.NaN, 'UTC')).toBeNull();
    });

    it('parses English month names', () => {
      expect(parseDate('Dec 8, 2026', TPE)).toBe('2026-12-08');
      expect(parseDate('8 December 2026', TPE)).toBe('2026-12-08');
      expect(parseDate('Thu, 31 Dec 2026 18:00:00 GMT', TPE)).toBe('2027-01-01');
      expect(parseDate('Someday 2026', TPE)).toBeNull();
    });
  });

  it('parses Excel serial dates (1900 and 1904 systems)', () => {
    expect(excelSerialToCivil(46364)).toBe('2026-12-08');
    expect(excelSerialToCivil(46364.75)).toBe('2026-12-08');
    expect(excelSerialToCivil(61)).toBe('1900-03-01');
    expect(excelSerialToCivil(59)).toBe('1900-02-28');
    expect(excelSerialToCivil(1)).toBe('1900-01-01');
    expect(excelSerialToCivil(60)).toBeNull();
    expect(excelSerialToCivil(0)).toBeNull();
    expect(excelSerialToCivil(Number.NaN)).toBeNull();
    expect(excelSerialToCivil(3e9)).toBeNull();
    expect(excelSerialToCivil(44902, true)).toBe('2026-12-08');
    expect(parseDate(46364, TPE)).toBe('2026-12-08');
    expect(parseDate('46364', TPE)).toBe('2026-12-08');
    expect(parseDate(44902, { ...TPE, date1904: true })).toBe('2026-12-08');
  });

  it('returns null for blanks and garbage', () => {
    for (const v of [null, undefined, '', '   ', 'abc', 'N/A', true, {}, 12, 150000, Number.POSITIVE_INFINITY]) {
      expect(parseDate(v, TPE)).toBeNull();
    }
  });

  it('rejects impossible dates instead of rolling them over', () => {
    expect(parseDate('2026-02-30', TPE)).toBeNull();
    expect(parseDate('2026/13/01', TPE)).toBeNull();
    expect(parseDate('2026-02-29', TPE)).toBeNull();
    expect(parseDate('2024-02-29', TPE)).toBe('2024-02-29');
    expect(parseDate('2026-01-01T25:00:00Z', TPE)).toBeNull();
    expect(parseDate('2026-01-01T10:00:00+99:99', TPE)).toBeNull();
    expect(parseDate('20261332', TPE)).toBeNull();
    expect(parseDate('12/08/26', TPE)).toBe('1923-08-26'); // short trailing year → ROC 12
    expect(parseDate('1/2/345', TPE)).toBeNull();
  });
});
