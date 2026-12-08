import type { BreakdownRow, Kpis, TrendPoint } from '../aggregate';
import { round2 } from '../normalize/money';
import type { Report } from '../report';

/**
 * Aggregate-only CSV export.
 *
 * The input is a `Report`, which by construction contains only totals per
 * period / dimension value – never a source row, order id or row number.
 * Text cells that a spreadsheet would treat as a formula (= + - @ tab CR) are
 * prefixed with an apostrophe (OWASP CSV-injection guidance).
 */

export type CsvCell = string | number | null;

export function escapeCsvCell(value: CsvCell): string {
  if (value === null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(round2(value)) : '';
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: CsvCell[][]): string {
  // BOM so Excel opens UTF-8 (Chinese) correctly; CRLF per RFC 4180.
  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}

export interface CsvLabels {
  section: { meta: string; kpis: string; trend: string; items: string; channels: string; regions: string };
  meta: { range: string; compareRange: string; granularity: string; channels: string; regions: string; items: string; all: string; timeZone: string; generatedAt: string };
  kpi: Record<'revenue' | 'grossSales' | 'returns' | 'orderCount' | 'averageOrderValue' | 'quantity' | 'cost' | 'grossProfit' | 'grossMargin', string>;
  col: { metric: string; current: string; previous: string; change: string; changePct: string; period: string; start: string; end: string; revenue: string; orders: string; grossProfit: string; previousRevenue: string; name: string; share: string; quantity: string; partial: string };
  blank: string;
  others: string;
  granularity: Record<'day' | 'week' | 'month', string>;
}

export interface CsvContext {
  timeZone: string;
  generatedAt: string;
}

const KPI_ORDER = ['revenue', 'grossSales', 'returns', 'orderCount', 'averageOrderValue', 'quantity', 'cost', 'grossProfit', 'grossMargin'] as const;

function kpiValue(k: Kpis, key: (typeof KPI_ORDER)[number]): number | null {
  return k[key];
}

type Column<T> = [label: string, value: (row: T, index: number) => CsvCell];

/** Header row + data rows for the given columns. */
function grid<T>(columns: Column<T>[], data: readonly T[]): CsvCell[][] {
  return [columns.map(([label]) => label), ...data.map((row, i) => columns.map(([, value]) => value(row, i)))];
}

function breakdownRows(title: string, rows: BreakdownRow[] | null, L: CsvLabels, has: { qty: boolean; gp: boolean }): CsvCell[][] {
  if (!rows) return [];
  const columns: Column<BreakdownRow>[] = [
    [L.col.name, (r) => (r.isOther ? L.others : r.key === '' ? L.blank : r.key)],
    [L.col.revenue, (r) => r.revenue],
    [L.col.share, (r) => (r.share === null ? null : r.share * 100)],
    ...(has.qty ? [[L.col.quantity, (r: BreakdownRow) => r.quantity] as Column<BreakdownRow>] : []),
    [L.col.orders, (r) => r.orders],
    ...(has.gp ? [[L.col.grossProfit, (r: BreakdownRow) => r.grossProfit] as Column<BreakdownRow>] : []),
  ];
  return [[], [title], ...grid(columns, rows)];
}

export function reportToCsv(report: Report, L: CsvLabels, ctx: CsvContext): string {
  const f = report.filter;
  const list = (v: string[] | null) => (v === null ? L.meta.all : v.map((x) => (x === '' ? L.blank : x)).join(' | '));
  const cmp = report.comparison;

  const rows: CsvCell[][] = [
    [L.section.meta],
    [L.meta.range, f.range.start, f.range.end],
    ...(cmp ? [[L.meta.compareRange, cmp.range.start, cmp.range.end] as CsvCell[]] : []),
    [L.meta.granularity, L.granularity[report.granularity]],
    [L.meta.channels, list(f.channels)],
    [L.meta.regions, list(f.regions)],
    [L.meta.items, list(f.items)],
    [L.meta.timeZone, ctx.timeZone],
    [L.meta.generatedAt, ctx.generatedAt],
    [],
    [L.section.kpis],
    [L.col.metric, L.col.current, L.col.previous, L.col.change, L.col.changePct],
  ];

  for (const key of KPI_ORDER) {
    const cur = kpiValue(report.kpis, key);
    const prev = cmp ? kpiValue(cmp.kpis, key) : null;
    if (cur === null && prev === null) continue;
    const isMargin = key === 'grossMargin';
    const scale = (v: number | null) => (v === null ? null : isMargin ? v * 100 : v);
    const change = cur !== null && prev !== null ? scale(cur - prev) : null;
    const pct = cur !== null && prev !== null && prev !== 0 && !isMargin ? ((cur - prev) / Math.abs(prev)) * 100 : null;
    rows.push([L.kpi[key], scale(cur), scale(prev), change, pct]);
  }

  // Columns for fields that were never mapped are left out entirely.
  const has = { qty: report.kpis.quantity !== null, gp: report.kpis.grossProfit !== null };
  const trendColumns: Column<TrendPoint>[] = [
    [L.col.period, (p) => p.key],
    [L.col.start, (p) => p.start],
    [L.col.end, (p) => p.end],
    [L.col.revenue, (p) => p.revenue],
    [L.col.orders, (p) => p.orders],
    ...(has.gp ? [[L.col.grossProfit, (p: TrendPoint) => p.grossProfit] as Column<TrendPoint>] : []),
    ...(cmp ? [[L.col.previousRevenue, (_p: TrendPoint, i: number) => cmp.trend[i]?.revenue ?? null] as Column<TrendPoint>] : []),
    [L.col.partial, (p) => (p.partial ? 'Y' : '')],
  ];
  rows.push([], [L.section.trend], ...grid(trendColumns, report.trend));
  rows.push(...breakdownRows(L.section.items, report.items, L, has));
  rows.push(...breakdownRows(L.section.channels, report.channels, L, has));
  rows.push(...breakdownRows(L.section.regions, report.regions, L, has));
  return toCsv(rows);
}
