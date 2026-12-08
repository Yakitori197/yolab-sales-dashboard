import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { availability, guessMapping } from '../mapping/guess';
import { parseFileBytes } from '../parse/parseFile';
import { buildRecords } from '../records';
import { buildReport } from '../report';

const load = (name: string) => {
  const bytes = new Uint8Array(readFileSync(join(process.cwd(), 'public', 'samples', name)));
  return parseFileBytes(name, bytes);
};

describe('synthetic demo files', () => {
  it('maps every field of demo-sales.xlsx and builds a full report', () => {
    const file = load('demo-sales.xlsx');
    expect(file.sheets.map((s) => s.sheetName)).toEqual(['訂單明細']);
    const table = file.sheets[0]!;
    const config = guessMapping(table);
    expect(config.mapping).toEqual({ orderId: 0, date: 1, channel: 2, region: 3, item: 4, quantity: 5, unitPrice: 6, amount: 7, cost: 8 });
    const avail = availability(config);
    expect(Object.values(avail.features).every((f) => f.enabled)).toBe(true);

    const { records, stats, range } = buildRecords(table, config, { timeZone: 'Asia/Taipei' });
    expect(stats.invalidDate + stats.invalidAmount).toBe(0);
    expect(stats.returnRows).toBeGreaterThan(50);
    expect(range).toEqual({ start: '2025-01-01', end: '2026-11-30' });

    const report = buildReport(records, {
      filter: { range: { start: '2026-01-01', end: '2026-11-30' }, channels: null, regions: null, items: null },
      granularity: 'month',
      compare: 'yoy',
      availability: avail,
      dataRange: range,
    });
    expect(report.trend).toHaveLength(11);
    expect(report.comparison!.coverage).toBe('full');
    expect(report.comparison!.deltas.revenue.pct!).toBeGreaterThan(0); // synthetic growth
    expect(report.kpis.grossMargin!).toBeGreaterThan(0.4);
    expect(report.kpis.grossMargin!).toBeLessThan(0.7);
    expect(report.items).toHaveLength(11); // top 10 + others
    expect(report.channels!.map((c) => c.key)).toContain('官網');
  });

  it('degrades gracefully for demo-missing-columns.csv', () => {
    const file = load('demo-missing-columns.csv');
    expect(file.encoding).toBe('utf-8');
    const table = file.sheets[0]!;
    const config = guessMapping(table);
    expect(config.mapping.date).toBe(0);
    expect(config.mapping.amount).toBe(1);
    expect(config.mapping.item).toBe(2);
    const avail = availability(config);
    expect(avail.canReport).toBe(true);
    expect(avail.features.grossProfit.enabled).toBe(false);
    expect(avail.features.channel.enabled).toBe(false);
    expect(avail.features.region.enabled).toBe(false);
    expect(avail.features.quantity.enabled).toBe(false);

    const { records, stats, range } = buildRecords(table, config, { timeZone: 'Asia/Taipei' });
    expect(stats.invalidDate).toBe(2); // "待確認" and 2026/02/30
    expect(stats.invalidAmount).toBe(1); // blank amount
    expect(stats.returnRows).toBeGreaterThan(0);
    expect(range).toEqual({ start: '2026-06-01', end: '2026-11-30' });
    // ROC, CJK and slash dates all normalise to the same calendar.
    expect(new Set(records.map((r) => r.date.slice(0, 7)))).toEqual(
      new Set(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']),
    );

    const report = buildReport(records, {
      filter: { range: range!, channels: null, regions: null, items: null },
      granularity: 'week',
      compare: 'yoy',
      availability: avail,
      dataRange: range,
    });
    expect(report.comparison!.coverage).toBe('none');
    expect(report.channels).toBeNull();
    expect(report.kpis.grossProfit).toBeNull();
  });
});
