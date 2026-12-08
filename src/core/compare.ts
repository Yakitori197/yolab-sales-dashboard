import { addDays, addMonths, addYears, daysBetweenInclusive, endOfMonth, startOfMonth, toDayNumber } from './date/civil';
import type { Kpis } from './aggregate';
import type { CompareMode, DateRange } from './types';

const isWholeMonths = (r: DateRange) => r.start === startOfMonth(r.start) && r.end === endOfMonth(r.end);

function monthSpan(r: DateRange): number {
  const [sy, sm] = r.start.split('-').map(Number) as [number, number];
  const [ey, em] = r.end.split('-').map(Number) as [number, number];
  return (ey - sy) * 12 + (em - sm) + 1;
}

/**
 * The period right before `range`, of equal length. Whole-month ranges shift
 * by whole months (Mar 1–31 → Feb 1–28), everything else by day count.
 */
export function previousPeriod(range: DateRange): DateRange {
  if (isWholeMonths(range)) {
    const months = monthSpan(range);
    const start = addMonths(range.start, -months);
    return { start, end: endOfMonth(addMonths(range.end, -months)) };
  }
  const days = daysBetweenInclusive(range.start, range.end);
  return { start: addDays(range.start, -days), end: addDays(range.start, -1) };
}

/** Same calendar dates one year earlier (month-end stays month-end). */
export function samePeriodLastYear(range: DateRange): DateRange {
  const start = addYears(range.start, -1);
  const end = range.end === endOfMonth(range.end) ? endOfMonth(addYears(range.end, -1)) : addYears(range.end, -1);
  return { start, end };
}

export function comparisonRange(range: DateRange, mode: CompareMode): DateRange | null {
  if (mode === 'previous') return previousPeriod(range);
  if (mode === 'yoy') return samePeriodLastYear(range);
  return null;
}

export type Coverage = 'full' | 'partial' | 'none';

/** How much of `target` is covered by the data's date span. */
export function coverage(target: DateRange, data: DateRange | null): Coverage {
  if (!data || target.end < data.start || target.start > data.end) return 'none';
  return target.start >= data.start && target.end <= data.end ? 'full' : 'partial';
}

export interface Delta {
  current: number | null;
  previous: number | null;
  change: number | null;
  /** Relative change (0.1 = +10 %); null when the base is 0 or unknown. */
  pct: number | null;
}

export function delta(current: number | null, previous: number | null): Delta {
  if (current === null || previous === null) return { current, previous, change: null, pct: null };
  const change = current - previous;
  return { current, previous, change, pct: previous === 0 ? null : change / Math.abs(previous) };
}

export type ComparedKpi = 'revenue' | 'grossProfit' | 'orderCount' | 'averageOrderValue' | 'quantity' | 'grossMargin';

export function compareKpis(current: Kpis, previous: Kpis): Record<ComparedKpi, Delta> {
  return {
    revenue: delta(current.revenue, previous.revenue),
    grossProfit: delta(current.grossProfit, previous.grossProfit),
    orderCount: delta(current.orderCount, previous.orderCount),
    averageOrderValue: delta(current.averageOrderValue, previous.averageOrderValue),
    quantity: delta(current.quantity, previous.quantity),
    grossMargin: delta(current.grossMargin, previous.grossMargin),
  };
}

/** Day offset between a period and its comparison period (for aligning charts). */
export function offsetDays(range: DateRange, other: DateRange): number {
  return toDayNumber(range.start) - toDayNumber(other.start);
}
