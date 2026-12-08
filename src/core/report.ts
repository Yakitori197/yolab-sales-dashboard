import { breakdown, type BreakdownRow, computeKpis, filterRecords, type KpiOptions, type Kpis, trend, type TrendPoint } from './aggregate';
import { compareKpis, type ComparedKpi, comparisonRange, coverage, type Coverage, type Delta } from './compare';
import type { Availability } from './mapping/guess';
import type { CompareMode, DateRange, Granularity, RecordFilter, SaleRecord } from './types';

export interface ReportOptions {
  filter: RecordFilter;
  granularity: Granularity;
  compare: CompareMode;
  availability: Availability;
  /** Full date span of the loaded data (to judge comparison coverage). */
  dataRange: DateRange | null;
  topN?: number;
}

export interface ComparisonResult {
  mode: Exclude<CompareMode, 'none'>;
  range: DateRange;
  coverage: Coverage;
  kpis: Kpis;
  deltas: Record<ComparedKpi, Delta>;
  /** Comparison series aligned to the current buckets by position. */
  trend: TrendPoint[];
}

/**
 * Aggregate-only report. Nothing in here references an individual source
 * row, so it is safe to export or print.
 */
export interface Report {
  filter: RecordFilter;
  granularity: Granularity;
  kpis: Kpis;
  trend: TrendPoint[];
  comparison: ComparisonResult | null;
  items: BreakdownRow[] | null;
  channels: BreakdownRow[] | null;
  regions: BreakdownRow[] | null;
}

export function kpiOptions(a: Availability): KpiOptions {
  return {
    hasQuantity: a.features.quantity.enabled,
    hasCost: a.features.grossProfit.enabled,
    distinctOrders: a.features.distinctOrders.enabled,
  };
}

export function buildReport(records: readonly SaleRecord[], opts: ReportOptions): Report {
  const ko = kpiOptions(opts.availability);
  const current = filterRecords(records, opts.filter);
  const topN = opts.topN ?? 10;
  const kpis = computeKpis(current, ko);

  let comparison: ComparisonResult | null = null;
  const cmpRange = opts.compare === 'none' ? null : comparisonRange(opts.filter.range, opts.compare);
  if (cmpRange && opts.compare !== 'none') {
    const prev = filterRecords(records, { ...opts.filter, range: cmpRange });
    const prevKpis = computeKpis(prev, ko);
    comparison = {
      mode: opts.compare,
      range: cmpRange,
      coverage: coverage(cmpRange, opts.dataRange),
      kpis: prevKpis,
      deltas: compareKpis(kpis, prevKpis),
      trend: trend(prev, cmpRange, opts.granularity, ko),
    };
  }

  const f = opts.availability.features;
  return {
    filter: opts.filter,
    granularity: opts.granularity,
    kpis,
    trend: trend(current, opts.filter.range, opts.granularity, ko),
    comparison,
    items: f.itemRanking.enabled ? breakdown(current, 'item', { ...ko, limit: topN }) : null,
    channels: f.channel.enabled ? breakdown(current, 'channel', { ...ko, limit: 8 }) : null,
    regions: f.region.enabled ? breakdown(current, 'region', { ...ko, limit: 8 }) : null,
  };
}
