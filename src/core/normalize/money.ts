import { toHalfWidth } from './date';

/**
 * Normalises amounts typed or exported by humans into plain numbers.
 *
 * Handles: thousands separators (`1,234`, `1，234`, `1 234`), currency symbols
 * and codes (`NT$`, `$`, `US$`, `¥`, `€`, `£`, `₩`, `TWD`, `元`, `円` …),
 * full-width digits, negatives written as `-1,200`, `−1200`, `1200-`,
 * accounting parentheses `(1,200)`, and European decimals `1.234,56`.
 * Returns `null` for blanks and anything that is not a number.
 */

const CURRENCY =
  /(?:NT\$|US\$|HK\$|S\$|A\$|C\$|NTD|TWD|USD|HKD|JPY|CNY|RMB|EUR|GBP|KRW|SGD|新台幣|新臺幣|台幣|臺幣|人民幣|元|円|圓|[$¥€£₩￥＄])/gi;

const RE_EUROPEAN = /^\d{1,3}(?:\.\d{3})+,\d+$|^\d+,\d{1,2}$/;
const RE_PLAIN = /^\d+(?:\.\d+)?$|^\.\d+$/;
const RE_GROUPED = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

export function parseAmount(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  let text = toHalfWidth(value)
    .replace(/[\uFF0C]/g, ',')
    .replace(/[\u2212\u2012\u2013\uFE63\uFF0D]/g, '-')
    .trim();
  if (text === '') return null;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  text = text.replace(CURRENCY, '').replace(/[\s\u00A0\u202F']/g, '');
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.endsWith('-')) {
    negative = !negative;
    text = text.slice(0, -1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  }
  // A currency symbol may sit between the sign and the digits: "-$1,200".
  text = text.replace(CURRENCY, '');
  if (text === '') return null;

  let normalized: string;
  if (RE_PLAIN.test(text)) normalized = text;
  else if (RE_GROUPED.test(text)) normalized = text.replace(/,/g, '');
  else if (RE_EUROPEAN.test(text)) normalized = text.replace(/\./g, '').replace(',', '.');
  else return null;

  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** Rounds to 2 decimals without the classic 1.005 → 1.00 binary artefact. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
