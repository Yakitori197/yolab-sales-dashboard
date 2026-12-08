import { describe, expect, it } from 'vitest';
import { breakdown, buckets, computeKpis, countOrders, dimensionValues, filterRecords, inRange, trend } from '../aggregate';
import { compareKpis, comparisonRange, coverage, delta, offsetDays, previousPeriod, samePeriodLastYear } from '../compare';
import { escapeCsvCell, reportToCsv, toCsv, type CsvLabels } from '../export/csv';
import { availability, emptyMapping } from '../mapping/guess';
import { buildRecords } from '../records';
import { buildReport } from '../report';
import type { MappingConfig, RawTable, RecordFilter, SaleRecord } from '../types';

const TZ = { timeZone: 'Asia/Taipei' };

function rec(p: Partial<SaleRecord> & Pick<SaleRecord, 'date' | 'amount'>): SaleRecord {
  return { quantity: null, item: '', channel: '', region: '', cost: null, orderId: null, ...p };
}

const ALL = { hasQuantity: true, hasCost: true, distinctOrders: true };

/* -------------------------------------------------------------- records -- */

describe('buildRecords', () => {
  const headers = ['單號', '日期', '品項', '通路', '地區', '數量', '金額', '成本'];
  const mapping: MappingConfig = {
    mapping: { ...emptyMapping(), orderId: 0, date: 1, item: 2, channel: 3, region: 4, quantity: 5, amount: 6, cost: 7 },
    costMode: 'total',
  };

  it('normalises values, keeps returns and counts problems', () => {
    const table: RawTable = {
      sheetName: 'S',
      headers,
      rows: [
        ['A1', '2026/01/31', ' 綠茶 ', '官網', '北部', '2', 'NT$1,200', '700'],
        ['A1', '2026-01-31T17:00:00Z', '紅茶', '官網', '北部', 1, 300, null], // 01:00 Taipei on Feb 1
        ['R1', '2026/02/03', '綠茶', '官網', '北部', 1, '(600)', 350], // return
        ['X', '', '綠茶', '', '', 1, 100, 1], // blank date
        ['Y', '2026/02/30', '綠茶', '', '', 1, 100, 1], // impossible date
        ['Z', '2026/02/04', '綠茶', '', '', 'n/a', 'free', 1], // bad amount
        [null, '2026/02/05', null, null, null, 'x', 50, 'abc'],
      ],
    };
    const { records, stats, range } = buildRecords(table, mapping, TZ);
    expect(records).toHaveLength(4);
    expect(records[0]).toEqual({ date: '2026-01-31', amount: 1200, quantity: 2, item: '綠茶', channel: '官網', region: '北部', cost: 700, orderId: 'A1' });
    expect(records[1]!.date).toBe('2026-02-01');
    expect(records[1]!.cost).toBeNull();
    expect(records[2]).toMatchObject({ amount: -600, quantity: -1, cost: -350 });
    expect(records[3]).toMatchObject({ item: '', orderId: null, quantity: null, cost: null });
    expect(stats).toEqual({
      totalRows: 7,
      usedRows: 4,
      invalidDate: 2,
      invalidAmount: 1,
      invalidQuantity: 2,
      missingCost: 2,
      returnRows: 1,
      droppedExamples: [4, 5, 6],
    });
    expect(range).toEqual({ start: '2026-01-31', end: '2026-02-05' });
  });

  it('derives amount from quantity × unit price and unit cost × quantity', () => {
    const table: RawTable = {
      sheetName: 'S',
      headers: ['d', 'q', 'p', 'c'],
      rows: [
        ['2026-01-01', 3, 'NT$50', 20],
        ['2026-01-02', -1, 50, 20],
        ['2026-01-03', null, 50, 20],
      ],
    };
    const cfg: MappingConfig = { mapping: { ...emptyMapping(), date: 0, quantity: 1, unitPrice: 2, cost: 3 }, costMode: 'unit' };
    const { records, stats } = buildRecords(table, cfg, TZ);
    expect(records.map((r) => [r.amount, r.quantity, r.cost])).toEqual([
      [150, 3, 60],
      [-50, -1, -20],
    ]);
    expect(stats.invalidAmount).toBe(1);
    expect(stats.invalidQuantity).toBe(1);
  });

  it('detects D/M/Y columns and handles an unmapped date', () => {
    const table: RawTable = { sheetName: 'S', headers: ['d', 'a'], rows: [['31/01/2026', 1], ['02/03/2026', 1]] };
    const cfg: MappingConfig = { mapping: { ...emptyMapping(), date: 0, amount: 1 }, costMode: 'total' };
    expect(buildRecords(table, cfg, TZ).records.map((r) => r.date)).toEqual(['2026-01-31', '2026-03-02']);
    const none = buildRecords(table, { ...cfg, mapping: { ...cfg.mapping, date: null } }, TZ);
    expect(none.records).toHaveLength(0);
    expect(none.range).toBeNull();
    expect(none.stats.invalidDate).toBe(2);
  });

  it('applies the configured time zone to UTC timestamps', () => {
    const table: RawTable = { sheetName: 'S', headers: ['d', 'a'], rows: [['2026-03-31T20:00:00Z', 1]] };
    const cfg: MappingConfig = { mapping: { ...emptyMapping(), date: 0, amount: 1 }, costMode: 'total' };
    expect(buildRecords(table, cfg, { timeZone: 'Asia/Taipei' }).records[0]!.date).toBe('2026-04-01');
    expect(buildRecords(table, cfg, { timeZone: 'America/Los_Angeles' }).records[0]!.date).toBe('2026-03-31');
  });
});

/* ------------------------------------------------------------ aggregate -- */

const sample: SaleRecord[] = [
  rec({ date: '2026-01-30', amount: 1000, quantity: 2, item: 'A', channel: 'web', region: 'N', cost: 600, orderId: 'o1' }),
  rec({ date: '2026-01-30', amount: 500, quantity: 1, item: 'B', channel: 'web', region: 'N', cost: 200, orderId: 'o1' }),
  rec({ date: '2026-02-01', amount: 800, quantity: 1, item: 'A', channel: 'shop', region: 'S', cost: null, orderId: 'o2' }),
  rec({ date: '2026-02-02', amount: -500, quantity: -1, item: 'B', channel: 'web', region: 'N', cost: -200, orderId: 'o1' }),
  rec({ date: '2026-02-03', amount: 300, quantity: 3, item: '', channel: 'shop', region: '', cost: 100, orderId: null }),
];

describe('computeKpis', () => {
  it('computes net revenue, returns, distinct orders and gross profit', () => {
    const k = computeKpis(sample, ALL);
    expect(k.revenue).toBe(2100);
    expect(k.grossSales).toBe(2600);
    expect(k.returns).toBe(500);
    expect(k.returnLines).toBe(1);
    expect(k.orderCount).toBe(3); // o1, o2, + one id-less line
    expect(k.averageOrderValue).toBe(700);
    expect(k.quantity).toBe(6);
    expect(k.cost).toBe(700);
    // Lines with cost: 1000 + 500 − 500 + 300 = 1300; 1300 − 700 = 600
    expect(k.grossProfit).toBe(600);
    expect(k.grossMargin).toBeCloseTo(600 / 1300);
    expect(k.costCoverage).toBeCloseTo(1300 / 2100);
  });

  it('counts each sales line when order ids are unavailable', () => {
    expect(countOrders(sample, false)).toBe(4);
    const k = computeKpis(sample, { hasQuantity: false, hasCost: false, distinctOrders: false });
    expect(k.quantity).toBeNull();
    expect(k.cost).toBeNull();
    expect(k.grossProfit).toBeNull();
    expect(k.grossMargin).toBeNull();
    expect(k.costCoverage).toBeNull();
  });

  it('handles empty input and return-only periods', () => {
    const empty = computeKpis([], ALL);
    expect(empty).toMatchObject({ revenue: 0, orderCount: 0, averageOrderValue: null, grossMargin: null, costCoverage: null });
    const refunds = computeKpis([rec({ date: '2026-01-01', amount: -100, cost: -40 })], ALL);
    expect(refunds).toMatchObject({ revenue: -100, orderCount: 0, averageOrderValue: null, grossProfit: -60, costCoverage: 1 });
    const zero = computeKpis([rec({ date: '2026-01-01', amount: 100, cost: 0 }), rec({ date: '2026-01-02', amount: -100 })], ALL);
    expect(zero.costCoverage).toBe(1);
  });
});

describe('filterRecords / dimensionValues', () => {
  const base: RecordFilter = { range: { start: '2026-01-01', end: '2026-12-31' }, channels: null, regions: null, items: null };

  it('filters by range and dimensions, including blank values', () => {
    expect(inRange('2026-02-01', { start: '2026-02-01', end: '2026-02-01' })).toBe(true);
    expect(filterRecords(sample, { ...base, range: { start: '2026-02-01', end: '2026-02-02' } })).toHaveLength(2);
    expect(filterRecords(sample, { ...base, channels: ['shop'] })).toHaveLength(2);
    expect(filterRecords(sample, { ...base, items: [''] })).toHaveLength(1);
    expect(filterRecords(sample, { ...base, regions: ['N'], items: ['B'] })).toHaveLength(2);
    expect(filterRecords(sample, { ...base, channels: [] })).toHaveLength(0);
  });

  it('orders dimension values by revenue', () => {
    expect(dimensionValues(sample, 'item')).toEqual(['A', '', 'B']);
    expect(dimensionValues(sample, 'channel')).toEqual(['shop', 'web']);
  });
});

describe('buckets and trend', () => {
  it('zero-fills days across a month boundary', () => {
    const pts = trend(sample, { start: '2026-01-30', end: '2026-02-03' }, 'day', ALL);
    expect(pts.map((p) => [p.key, p.revenue])).toEqual([
      ['2026-01-30', 1500],
      ['2026-01-31', 0],
      ['2026-02-01', 800],
      ['2026-02-02', -500],
      ['2026-02-03', 300],
    ]);
    expect(pts[0]!.orders).toBe(1);
    expect(pts[1]!.grossProfit).toBe(0);
  });

  it('builds ISO weeks and flags partial buckets', () => {
    const b = buckets({ start: '2026-01-30', end: '2026-02-10' }, 'week');
    expect(b).toEqual([
      { key: '2026-W05', start: '2026-01-30', end: '2026-02-01', partial: true },
      { key: '2026-W06', start: '2026-02-02', end: '2026-02-08', partial: false },
      { key: '2026-W07', start: '2026-02-09', end: '2026-02-10', partial: true },
    ]);
    const pts = trend(sample, { start: '2026-01-30', end: '2026-02-10' }, 'week', { ...ALL, hasCost: false });
    expect(pts.map((p) => p.revenue)).toEqual([2300, -200, 0]);
    expect(pts[2]!.grossProfit).toBeNull();
  });

  it('builds months across a year boundary', () => {
    const b = buckets({ start: '2025-12-15', end: '2026-02-28' }, 'month');
    expect(b.map((x) => [x.key, x.start, x.end, x.partial])).toEqual([
      ['2025-12', '2025-12-15', '2025-12-31', true],
      ['2026-01', '2026-01-01', '2026-01-31', false],
      ['2026-02', '2026-02-01', '2026-02-28', false],
    ]);
    const pts = trend(sample, { start: '2026-01-01', end: '2026-02-28' }, 'month', ALL);
    expect(pts.map((p) => p.revenue)).toEqual([1500, 600]);
  });
});

describe('breakdown', () => {
  it('ranks values, computes share and rolls up others', () => {
    const rows = breakdown(sample, 'item', { ...ALL, limit: 1 });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ key: 'A', isOther: false, revenue: 1800, quantity: 3, orders: 2 });
    expect(rows[0]!.share).toBeCloseTo(1800 / 2100);
    expect(rows[1]).toMatchObject({ key: '', isOther: true, revenue: 300 });
    expect(breakdown(sample, 'channel', ALL).map((r) => r.key)).toEqual(['shop', 'web']);
  });

  it('returns null shares when total revenue is not positive', () => {
    const rows = breakdown([rec({ date: '2026-01-01', amount: -5, channel: 'x' })], 'channel', ALL);
    expect(rows[0]!.share).toBeNull();
  });
});

/* -------------------------------------------------------------- compare -- */

describe('period comparison', () => {
  it('shifts whole months by whole months', () => {
    expect(previousPeriod({ start: '2026-03-01', end: '2026-03-31' })).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(previousPeriod({ start: '2026-01-01', end: '2026-03-31' })).toEqual({ start: '2025-10-01', end: '2025-12-31' });
    expect(previousPeriod({ start: '2024-03-01', end: '2024-03-31' })).toEqual({ start: '2024-02-01', end: '2024-02-29' });
  });

  it('shifts arbitrary ranges by day count', () => {
    expect(previousPeriod({ start: '2026-03-10', end: '2026-03-16' })).toEqual({ start: '2026-03-03', end: '2026-03-09' });
    expect(previousPeriod({ start: '2026-03-01', end: '2026-03-15' })).toEqual({ start: '2026-02-14', end: '2026-02-28' });
  });

  it('computes same period last year, keeping month ends', () => {
    expect(samePeriodLastYear({ start: '2026-02-01', end: '2026-02-28' })).toEqual({ start: '2025-02-01', end: '2025-02-28' });
    expect(samePeriodLastYear({ start: '2025-02-01', end: '2025-02-28' })).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(samePeriodLastYear({ start: '2024-02-10', end: '2024-02-29' })).toEqual({ start: '2023-02-10', end: '2023-02-28' });
    expect(samePeriodLastYear({ start: '2026-03-10', end: '2026-03-20' })).toEqual({ start: '2025-03-10', end: '2025-03-20' });
    expect(comparisonRange({ start: '2026-03-10', end: '2026-03-20' }, 'none')).toBeNull();
    expect(comparisonRange({ start: '2026-03-10', end: '2026-03-20' }, 'yoy')!.start).toBe('2025-03-10');
    expect(comparisonRange({ start: '2026-03-10', end: '2026-03-20' }, 'previous')!.start).toBe('2026-02-27');
    expect(offsetDays({ start: '2026-03-10', end: '2026-03-20' }, { start: '2026-02-28', end: '2026-03-09' })).toBe(10);
  });

  it('reports data coverage', () => {
    const data = { start: '2026-01-01', end: '2026-06-30' };
    expect(coverage({ start: '2026-02-01', end: '2026-02-28' }, data)).toBe('full');
    expect(coverage({ start: '2025-12-15', end: '2026-01-14' }, data)).toBe('partial');
    expect(coverage({ start: '2025-01-01', end: '2025-06-30' }, data)).toBe('none');
    expect(coverage({ start: '2026-07-01', end: '2026-07-31' }, data)).toBe('none');
    expect(coverage({ start: '2026-01-01', end: '2026-01-31' }, null)).toBe('none');
  });

  it('computes deltas with safe percentages', () => {
    expect(delta(120, 100)).toEqual({ current: 120, previous: 100, change: 20, pct: 0.2 });
    expect(delta(50, -100)).toEqual({ current: 50, previous: -100, change: 150, pct: 1.5 });
    expect(delta(10, 0).pct).toBeNull();
    expect(delta(null, 5)).toEqual({ current: null, previous: 5, change: null, pct: null });
    const d = compareKpis(computeKpis(sample, ALL), computeKpis(sample.slice(0, 2), ALL));
    expect(d.revenue.pct).toBeCloseTo(600 / 1500);
    expect(d.orderCount.change).toBe(2);
  });
});

/* ---------------------------------------------------------- report/CSV -- */

const LABELS: CsvLabels = {
  section: { meta: 'Report', kpis: 'KPIs', trend: 'Trend', items: 'Items', channels: 'Channels', regions: 'Regions' },
  meta: { range: 'Range', compareRange: 'Compared with', granularity: 'Granularity', channels: 'Channels', regions: 'Regions', items: 'Items', all: 'All', timeZone: 'Time zone', generatedAt: 'Generated' },
  kpi: { revenue: 'Revenue', grossSales: 'Gross sales', returns: 'Returns', orderCount: 'Orders', averageOrderValue: 'AOV', quantity: 'Quantity', cost: 'Cost', grossProfit: 'Gross profit', grossMargin: 'Gross margin %' },
  col: { metric: 'Metric', current: 'Current', previous: 'Previous', change: 'Change', changePct: 'Change %', period: 'Period', start: 'Start', end: 'End', revenue: 'Revenue', orders: 'Orders', grossProfit: 'Gross profit', previousRevenue: 'Previous revenue', name: 'Name', share: 'Share %', quantity: 'Quantity', partial: 'Partial' },
  blank: '(blank)',
  others: 'Others',
  granularity: { day: 'Day', week: 'Week', month: 'Month' },
};

describe('buildReport + reportToCsv', () => {
  const fullMapping = { ...emptyMapping(), date: 0, amount: 1, quantity: 2, item: 3, channel: 4, region: 5, cost: 6, orderId: 7 };
  const avail = availability({ mapping: fullMapping, costMode: 'total' });
  const filter: RecordFilter = { range: { start: '2026-02-01', end: '2026-02-28' }, channels: null, regions: null, items: null };

  it('builds an aggregate-only report with comparison', () => {
    const report = buildReport(sample, { filter, granularity: 'week', compare: 'previous', availability: avail, dataRange: { start: '2026-01-30', end: '2026-02-03' } });
    expect(report.kpis.revenue).toBe(600);
    expect(report.comparison!.range).toEqual({ start: '2026-01-01', end: '2026-01-31' });
    expect(report.comparison!.coverage).toBe('partial');
    expect(report.comparison!.deltas.revenue.pct).toBeCloseTo(-0.6);
    expect(report.items!.length).toBeGreaterThan(0);
    expect(report.channels).not.toBeNull();
    expect(report.regions).not.toBeNull();

    const noCompare = buildReport(sample, { filter, granularity: 'day', compare: 'none', availability: avail, dataRange: null, topN: 1 });
    expect(noCompare.comparison).toBeNull();
    expect(noCompare.items!.at(-1)!.isOther).toBe(true);
  });

  it('hides breakdowns whose fields are missing', () => {
    const minimal = availability({ mapping: { ...emptyMapping(), date: 0, amount: 1 }, costMode: 'total' });
    const report = buildReport(sample, { filter, granularity: 'month', compare: 'yoy', availability: minimal, dataRange: null });
    expect(report.items).toBeNull();
    expect(report.channels).toBeNull();
    expect(report.regions).toBeNull();
    expect(report.kpis.grossProfit).toBeNull();
    expect(report.comparison!.coverage).toBe('none');
  });

  it('exports CSV without any source-row identifiers', () => {
    const secret: SaleRecord[] = sample.map((r, i) => ({ ...r, orderId: `SECRET-ORDER-${i}` }));
    const report = buildReport(secret, { filter: { ...filter, channels: ['web', 'shop'], items: ['A', ''] }, granularity: 'week', compare: 'previous', availability: avail, dataRange: null });
    const csv = reportToCsv(report, LABELS, { timeZone: 'Asia/Taipei', generatedAt: '2026-12-08T10:00:00+08:00' });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).not.toContain('SECRET-ORDER');
    expect(csv).toContain('Range,2026-02-01,2026-02-28');
    expect(csv).toContain('Compared with,2026-01-01,2026-01-31');
    expect(csv).toContain('Channels,web | shop');
    expect(csv).toContain('Items,A | (blank)');
    expect(csv).toContain('Revenue,1100,1000,100,10');
    expect(csv).toContain('Gross margin %,');
    expect(csv).toContain('2026-W05,2026-02-01,2026-02-01,800,1,0,0,Y');
    expect(csv.split('\r\n').length).toBeGreaterThan(20);
  });

  it('omits metrics that are unavailable in both periods', () => {
    const minimal = availability({ mapping: { ...emptyMapping(), date: 0, amount: 1 }, costMode: 'total' });
    const report = buildReport(sample, { filter, granularity: 'month', compare: 'none', availability: minimal, dataRange: null });
    const csv = reportToCsv(report, LABELS, { timeZone: 'UTC', generatedAt: 'now' });
    expect(csv).not.toContain('Gross profit,');
    expect(csv).not.toContain('Compared with');
    expect(csv).toContain('Revenue,600,,,');
    expect(csv).toContain('Channels,All');
  });
});

describe('CSV escaping', () => {
  it('quotes and neutralises formula-like text', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(1.005)).toBe('1.01');
    expect(escapeCsvCell(Number.NaN)).toBe('');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('-cmd')).toBe("'-cmd");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('\tx')).toBe("'\tx");
    expect(escapeCsvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(toCsv([['a', 1], []])).toBe('\uFEFFa,1\r\n\r\n');
  });
});
