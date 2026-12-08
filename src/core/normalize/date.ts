import { type CivilDate, formatYmd, fromDayNumber, isValidYmd } from '../date/civil';

/**
 * Converts the many shapes a "date" cell takes in small-business exports into
 * a civil date (`YYYY-MM-DD`) in the report's time zone.
 *
 * Supported inputs (see README → 支援格式):
 * - ISO dates `2026-12-08`; ISO date-times with or without an offset
 *   (`2026-12-07T18:30:00Z` is converted into `timeZone` before taking the day)
 * - `2026/12/8`, `2026.12.8`, `20261208`, optional trailing time
 * - `2026年12月8日`, ROC (民國) dates `115/12/08`, `民國115年12月8日`
 * - `12/08/2026` (M/D/Y) or `08/12/2026` (D/M/Y), see `slashOrder`
 * - Excel serial numbers (1900 and 1904 date systems)
 *
 * A timestamp **without** an offset is a wall-clock time and is never shifted.
 */
export interface DateParseOptions {
  /** IANA time zone used for timestamps that carry an offset. */
  timeZone: string;
  /** Interpretation of `a/b/YYYY` when both a and b are ≤ 12. */
  slashOrder?: 'mdy' | 'dmy';
  /** Workbook uses the 1904 date system (old Mac Excel). */
  date1904?: boolean;
}

const FULL_WIDTH = /[０-９／\uFF0D．：]/g;

/** Converts full-width digits and separators (０-９／－．：) to ASCII. */
export function toHalfWidth(text: string): string {
  return text.replace(FULL_WIDTH, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Civil date of an instant (epoch milliseconds) as seen in `timeZone`. */
export function instantToCivil(epochMs: number, timeZone: string): CivilDate | null {
  if (!Number.isFinite(epochMs)) return null;
  const parts = formatterFor(timeZone).formatToParts(new Date(epochMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const y = get('year');
  const m = get('month');
  const d = get('day');
  return isValidYmd(y, m, d) ? formatYmd(y, m, d) : null;
}

/** Excel serial date → civil date. Time fractions are wall-clock and dropped. */
export function excelSerialToCivil(serial: number, date1904 = false): CivilDate | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  let whole = Math.floor(serial);
  if (date1904) {
    whole += 1462;
  } else if (whole === 60) {
    return null; // Lotus/Excel phantom 1900-02-29
  } else if (whole < 60) {
    whole += 1; // days before the phantom leap day are shifted by one
  }
  const result = fromDayNumber(whole - 25569);
  return result >= '1000-01-01' && result <= '9999-12-31' ? result : null;
}

/** Plausible serial range for a bare number in a date column (1954 – 2119). */
const SERIAL_MIN = 20_000;
const SERIAL_MAX = 80_000;

function ymd(y: number, m: number, d: number): CivilDate | null {
  return isValidYmd(y, m, d) ? formatYmd(y, m, d) : null;
}

function parseOffsetMinutes(zone: string): number {
  if (zone === 'Z' || zone === 'z') return 0;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(zone)!;
  if (Number(m[2]) > 14 || Number(m[3]) > 59) return Number.NaN;
  const minutes = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === '-' ? -minutes : minutes;
}

const RE_ISO =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|z|[+-]\d{2}:?\d{2})?)?$/;
const RE_ROC_TEXT = /^(?:民國|民国)\s*(\d{1,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/;
const RE_CJK = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/;
const RE_SEP = /^(\d{1,4})([/.-])(\d{1,2})\2(\d{1,4})(?:[ T,].*)?$/;
const RE_COMPACT = /^(\d{4})(\d{2})(\d{2})$/;
const RE_MONTH_NAME = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?=[\s,\d]|$)/i;
const RE_INT = /^\d+(?:\.\d+)?$/;

function parseDateString(raw: string, opts: DateParseOptions): CivilDate | null {
  const text = toHalfWidth(raw).trim().replace(/\s+/g, ' ');
  if (text === '') return null;

  let m = RE_ISO.exec(text);
  if (m) {
    const [, y, mo, d, hh, mi, ss, zone] = m;
    const date = ymd(Number(y), Number(mo), Number(d));
    if (!date || zone === undefined) return date;
    const offset = parseOffsetMinutes(zone);
    const h = Number(hh);
    const min = Number(mi);
    const s = Number(ss ?? 0);
    if (h > 23 || min > 59 || s > 59 || Number.isNaN(offset)) return null;
    const utc = Date.UTC(Number(y), Number(mo) - 1, Number(d), h, min, s) - offset * 60_000;
    return instantToCivil(utc, opts.timeZone);
  }

  m = RE_ROC_TEXT.exec(text);
  if (m) return ymd(Number(m[1]) + 1911, Number(m[2]), Number(m[3]));

  m = RE_CJK.exec(text);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

  m = RE_SEP.exec(text);
  if (m) {
    const [, a, , b, c] = m as unknown as [string, string, string, string, string];
    if (a.length === 4) return ymd(Number(a), Number(b), Number(c));
    if (c.length === 4) {
      const first = Number(a);
      const second = Number(b);
      if (first > 12) return ymd(Number(c), second, first);
      if (second > 12) return ymd(Number(c), first, second);
      return opts.slashOrder === 'dmy' ? ymd(Number(c), second, first) : ymd(Number(c), first, second);
    }
    // 1–3 digit leading year with a short tail → ROC year (e.g. 115/12/08).
    if (c.length <= 2 && Number(a) >= 1) return ymd(Number(a) + 1911, Number(b), Number(c));
    return null;
  }

  m = RE_COMPACT.exec(text);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

  if (RE_INT.test(text)) return parseDateNumber(Number(text), opts);

  // Last resort: RFC 2822 / English month names ("8 Dec 2026", "Dec 8, 2026").
  if (RE_MONTH_NAME.test(text) && /\d{4}/.test(text)) {
    const hasZone = /(?:GMT|UTC|Z|[+-]\d{2}:?\d{2})\b/i.test(text);
    const probe = hasZone ? text : `${text} UTC`;
    const ms = Date.parse(probe);
    if (Number.isFinite(ms)) return hasZone ? instantToCivil(ms, opts.timeZone) : instantToCivil(ms, 'UTC');
  }
  return null;
}

function parseDateNumber(n: number, opts: DateParseOptions): CivilDate | null {
  if (!Number.isFinite(n)) return null;
  if (Number.isInteger(n) && n >= 10_000_000 && n <= 99_991_231) {
    return ymd(Math.floor(n / 10_000), Math.floor(n / 100) % 100, n % 100);
  }
  if (n >= SERIAL_MIN && n <= SERIAL_MAX) return excelSerialToCivil(n, opts.date1904);
  return null;
}

export function parseDate(value: unknown, opts: DateParseOptions): CivilDate | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return parseDateNumber(value, opts);
  if (typeof value === 'string') return parseDateString(value, opts);
  if (value instanceof Date) return instantToCivil(value.getTime(), opts.timeZone);
  return null;
}

/**
 * Picks M/D/Y or D/M/Y for a column by looking for unambiguous samples
 * (a leading part > 12 proves D/M/Y; a middle part > 12 proves M/D/Y).
 */
export function detectSlashOrder(values: readonly unknown[]): 'mdy' | 'dmy' {
  let dmy = 0;
  let mdy = 0;
  for (const v of values) {
    if (typeof v !== 'string') continue;
    const m = RE_SEP.exec(toHalfWidth(v).trim());
    if (!m || m[4]!.length !== 4) continue;
    if (Number(m[1]) > 12) dmy++;
    else if (Number(m[3]) > 12) mdy++;
  }
  return dmy > mdy ? 'dmy' : 'mdy';
}
