import {
  addDays,
  addMonths,
  type CivilDate,
  endOfMonth,
  isoWeek,
  maxDate,
  minDate,
  startOfMonth,
  startOfWeek,
} from './date/civil';
import type { DateRange, Dimension, Granularity, RecordFilter, SaleRecord } from './types';

/* --------------------------------------------------------------- filter -- */

export function inRange(date: CivilDate, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export function filterRecords(records: readonly SaleRecord[], filter: RecordFilter): SaleRecord[] {
  const channels = filter.channels ? new Set(filter.channels) : null;
  const regions = filter.regions ? new Set(filter.regions) : null;
  const items = filter.items ? new Set(filter.items) : null;
  return records.filter(
    (r) =>
      inRange(r.date, filter.range) &&
      (!channels || channels.has(r.channel)) &&
      (!regions || regions.has(r.region)) &&
      (!items || items.has(r.item)),
  );
}

/** Distinct values of a dimension, ordered by net revenue (desc). */
export function dimensionValues(records: readonly SaleRecord[], dim: Dimension): string[] {
  const totals = new Map<string, number>();
  for (const r of records) totals.set(r[dim], (totals.get(r[dim]) ?? 0) + r.amount);
  return [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
}

/* ----------------------------------------------------------------- KPIs -- */

export interface Kpis {
  rowCount: number;
  /** Net revenue: sales minus returns. */
  revenue: number;
  grossSales: number;
  /** Sum of negative lines as a positive number. */
  returns: number;
  returnLines: number;
  /** Distinct order ids among sales lines, or number of sales lines. */
  orderCount: number;
  /** Net revenue ÷ orders; null with no orders. */
  averageOrderValue: number | null;
  quantity: number | null;
  /** Cost / gross profit cover only lines with a known cost. */
  cost: number | null;
  grossProfit: number | null;
  grossMargin: number | null;
  /** Share of net revenue that has a known cost (0–1). */
  costCoverage: number | null;
}

export interface KpiOptions {
  hasQuantity: boolean;
  hasCost: boolean;
  distinctOrders: boolean;
}

/** Counts orders: distinct ids among positive lines; id-less lines count once each. */
export function countOrders(records: readonly SaleRecord[], distinctOrders: boolean): number {
  const ids = new Set<string>();
  let anonymous = 0;
  for (const r of records) {
    if (r.amount <= 0) continue;
    if (distinctOrders && r.orderId !== null) ids.add(r.orderId);
    else anonymous++;
  }
  return ids.size + anonymous;
}

export function computeKpis(records: readonly SaleRecord[], opts: KpiOptions): Kpis {
  let revenue = 0;
  let grossSales = 0;
  let returns = 0;
  let returnLines = 0;
  let quantity = 0;
  let cost = 0;
  let revenueWithCost = 0;
  for (const r of records) {
    revenue += r.amount;
    if (r.amount < 0) {
      returns -= r.amount;
      returnLines++;
    } else {
      grossSales += r.amount;
    }
    if (r.quantity !== null) quantity += r.quantity;
    if (r.cost !== null) {
      cost += r.cost;
      revenueWithCost += r.amount;
    }
  }
  const orderCount = countOrders(records, opts.distinctOrders);
  const grossProfit = opts.hasCost ? revenueWithCost - cost : null;
  return {
    rowCount: records.length,
    revenue,
    grossSales,
    returns,
    returnLines,
    orderCount,
    averageOrderValue: orderCount > 0 ? revenue / orderCount : null,
    quantity: opts.hasQuantity ? quantity : null,
    cost: opts.hasCost ? cost : null,
    grossProfit,
    grossMargin: grossProfit !== null && revenueWithCost !== 0 ? grossProfit / revenueWithCost : null,
    costCoverage: opts.hasCost ? (revenue !== 0 ? revenueWithCost / revenue : records.length === 0 ? null : 1) : null,
  };
}

/* ---------------------------------------------------------------- trend -- */

export interface TrendBucket {
  /** Stable key: 2026-12-08, 2026-W50, 2026-12. */
  key: string;
  start: CivilDate;
  end: CivilDate;
  /** True when the bucket is cut by the selected range (e.g. a partial week). */
  partial: boolean;
}

export interface TrendPoint extends TrendBucket {
  revenue: number;
  orders: number;
  grossProfit: number | null;
}

function bucketStart(date: CivilDate, g: Granularity): CivilDate {
  if (g === 'week') return startOfWeek(date);
  if (g === 'month') return startOfMonth(date);
  return date;
}

function bucketKey(start: CivilDate, g: Granularity): string {
  if (g === 'week') {
    const { year, week } = isoWeek(start);
    return `${year}-W${String(week).padStart(2, '0')}`;
  }
  if (g === 'month') return start.slice(0, 7);
  return start;
}

function nextBucket(start: CivilDate, g: Granularity): CivilDate {
  if (g === 'week') return addDays(start, 7);
  if (g === 'month') return addMonths(start, 1);
  return addDays(start, 1);
}

/** Every bucket touching `range`, including empty ones (no gaps in charts). */
export function buckets(range: DateRange, g: Granularity): TrendBucket[] {
  const out: TrendBucket[] = [];
  for (let s = bucketStart(range.start, g); s <= range.end; s = nextBucket(s, g)) {
    const fullEnd = g === 'month' ? endOfMonth(s) : addDays(nextBucket(s, g), -1);
    const start = maxDate(s, range.start);
    const end = minDate(fullEnd, range.end);
    out.push({ key: bucketKey(s, g), start, end, partial: start !== s || end !== fullEnd });
  }
  return out;
}

export function trend(records: readonly SaleRecord[], range: DateRange, g: Granularity, opts: KpiOptions): TrendPoint[] {
  const points = buckets(range, g).map<TrendPoint>((b) => ({ ...b, revenue: 0, orders: 0, grossProfit: opts.hasCost ? 0 : null }));
  const index = new Map(points.map((p, i) => [p.key, i]));
  const grouped = new Map<number, SaleRecord[]>();
  for (const r of records) {
    if (!inRange(r.date, range)) continue;
    const i = index.get(bucketKey(bucketStart(r.date, g), g))!;
    const list = grouped.get(i) ?? [];
    list.push(r);
    grouped.set(i, list);
  }
  for (const [i, list] of grouped) {
    const k = computeKpis(list, opts);
    const p = points[i]!;
    p.revenue = k.revenue;
    p.orders = k.orderCount;
    p.grossProfit = k.grossProfit;
  }
  return points;
}

/* ------------------------------------------------------------ breakdown -- */

export interface BreakdownRow {
  key: string;
  /** True for the "others" roll-up row. */
  isOther: boolean;
  revenue: number;
  /** Share of total net revenue (0–1); null if total is not positive. */
  share: number | null;
  quantity: number | null;
  orders: number;
  grossProfit: number | null;
}

/** Revenue per dimension value, top `limit` plus an optional "others" row. */
export function breakdown(
  records: readonly SaleRecord[],
  dim: Dimension,
  opts: KpiOptions & { limit?: number },
): BreakdownRow[] {
  const groups = new Map<string, SaleRecord[]>();
  for (const r of records) {
    const list = groups.get(r[dim]) ?? [];
    list.push(r);
    groups.set(r[dim], list);
  }
  const total = records.reduce((s, r) => s + r.amount, 0);
  const rows = [...groups.entries()].map(([key, list]) => {
    const k = computeKpis(list, opts);
    return { key, list, revenue: k.revenue, quantity: k.quantity, orders: k.orderCount, grossProfit: k.grossProfit };
  });
  rows.sort((a, b) => b.revenue - a.revenue || a.key.localeCompare(b.key));

  const share = (v: number) => (total > 0 ? v / total : null);
  const limit = opts.limit ?? rows.length;
  const top: BreakdownRow[] = rows.slice(0, limit).map((r) => ({
    key: r.key,
    isOther: false,
    revenue: r.revenue,
    share: share(r.revenue),
    quantity: r.quantity,
    orders: r.orders,
    grossProfit: r.grossProfit,
  }));
  const rest = rows.slice(limit);
  if (rest.length > 0) {
    const k = computeKpis(rest.flatMap((r) => r.list), opts);
    top.push({
      key: '',
      isOther: true,
      revenue: k.revenue,
      share: share(k.revenue),
      quantity: k.quantity,
      orders: k.orderCount,
      grossProfit: k.grossProfit,
    });
  }
  return top;
}
