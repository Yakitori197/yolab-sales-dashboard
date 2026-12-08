import { useMemo, useState } from 'react';
import { type BreakdownRow, buildReport, type CompareMode, type Delta, type Granularity, type Report as ReportData, reportToCsv } from '../../core';
import { BarChart } from '../charts/BarChart';
import { ChartFrame } from '../charts/ChartFrame';
import { MixChart } from '../charts/MixChart';
import { TrendChart } from '../charts/TrendChart';
import { chartsToPng, downloadBlob } from '../exportFiles';
import { bucketLabel, formatDate, formatNumber, formatPct } from '../format';
import { csvLabels, type Dict, useI18n } from '../i18n';
import type { Dataset } from '../useDataset';

const stamp = () => new Date().toISOString().slice(0, 10);

function DeltaLine({ d }: { d: Delta | undefined }) {
  const { t, lang } = useI18n();
  if (!d) return null;
  if (d.pct === null) return <span className="kpi__delta muted">{t.kpi.noDelta}</span>;
  const dir = d.pct > 0 ? 'pos' : d.pct < 0 ? 'neg' : 'flat';
  return (
    <span className={`kpi__delta ${dir}`}>
      <span aria-hidden="true">{dir === 'pos' ? '▲' : dir === 'neg' ? '▼' : '■'}</span> {formatPct(d.pct, lang, true)}
      <span className="kpi__vs">
        {' '}
        {t.kpi.vs} {formatNumber(d.previous, lang)}
      </span>
    </span>
  );
}

function Kpis({ report, distinctOrders }: { report: ReportData; distinctOrders: boolean }) {
  const { t, lang } = useI18n();
  const k = report.kpis;
  const d = report.comparison?.coverage === 'none' ? undefined : report.comparison?.deltas;
  return (
    <dl className="kpis" aria-label="KPI">
      <div className="kpi kpi--lead">
        <dt>{t.kpi.revenue}</dt>
        <dd className="kpi__value" data-testid="kpi-revenue">
          {formatNumber(k.revenue, lang)}
        </dd>
        <dd className="kpi__note">{k.returns > 0 ? t.kpi.returns(formatNumber(k.returns, lang)) : t.kpi.revenueNote}</dd>
        <dd>
          <DeltaLine d={d?.revenue} />
        </dd>
      </div>
      <div className={`kpi${k.grossProfit === null ? ' kpi--off' : ''}`}>
        <dt>{t.kpi.grossProfit}</dt>
        <dd className="kpi__value" data-testid="kpi-gross-profit">
          {k.grossProfit === null ? '—' : formatNumber(k.grossProfit, lang)}
        </dd>
        <dd className="kpi__note">
          {k.grossProfit === null
            ? t.kpi.disabled
            : k.costCoverage !== null && k.costCoverage < 0.995
              ? t.kpi.coverage(formatPct(k.costCoverage, lang))
              : t.kpi.margin(formatPct(k.grossMargin, lang))}
        </dd>
        {k.grossProfit !== null && (
          <dd>
            <DeltaLine d={d?.grossProfit} />
          </dd>
        )}
      </div>
      <div className="kpi">
        <dt>{t.kpi.orders}</dt>
        <dd className="kpi__value" data-testid="kpi-orders">
          {formatNumber(k.orderCount, lang)}
        </dd>
        <dd className="kpi__note">{distinctOrders ? t.kpi.ordersById : t.kpi.ordersByRow}</dd>
        <dd>
          <DeltaLine d={d?.orderCount} />
        </dd>
      </div>
      <div className="kpi">
        <dt>{t.kpi.aov}</dt>
        <dd className="kpi__value" data-testid="kpi-aov">
          {formatNumber(k.averageOrderValue === null ? null : Math.round(k.averageOrderValue), lang)}
        </dd>
        <dd className="kpi__note">{t.kpi.aovNote}</dd>
        <dd>
          <DeltaLine d={d?.averageOrderValue} />
        </dd>
      </div>
    </dl>
  );
}

function trendTable(report: ReportData, t: Dict, lang: 'zh' | 'en') {
  const cmp = report.comparison;
  return (
    <div className="table-wrap" tabIndex={0}>
      <table>
        <caption className="visually-hidden">{t.charts.trend}</caption>
        <thead>
          <tr>
            <th scope="col">{t.charts.col.period}</th>
            <th scope="col">{t.charts.col.revenue}</th>
            {cmp && <th scope="col">{t.charts.col.previous}</th>}
            <th scope="col">{t.charts.col.orders}</th>
            {report.kpis.grossProfit !== null && <th scope="col">{t.charts.col.grossProfit}</th>}
          </tr>
        </thead>
        <tbody>
          {report.trend.map((p, i) => (
            <tr key={p.key}>
              <th scope="row">
                {bucketLabel(p, report.granularity, lang)}
                {p.partial && <span className="muted"> *</span>}
              </th>
              <td>{formatNumber(p.revenue, lang)}</td>
              {cmp && <td>{formatNumber(cmp.trend[i]?.revenue ?? null, lang)}</td>}
              <td>{formatNumber(p.orders, lang)}</td>
              {report.kpis.grossProfit !== null && <td>{formatNumber(p.grossProfit, lang)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function breakdownTable(rows: BreakdownRow[], caption: string, label: (r: BreakdownRow) => string, t: Dict, lang: 'zh' | 'en', hasQty: boolean) {
  return (
    <div className="table-wrap" tabIndex={0}>
      <table>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.charts.col.name}</th>
            <th scope="col">{t.charts.col.revenue}</th>
            <th scope="col">{t.charts.col.share}</th>
            {hasQty && <th scope="col">{t.charts.col.quantity}</th>}
            <th scope="col">{t.charts.col.orders}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.isOther}-${r.key}`}>
              <th scope="row">{label(r)}</th>
              <td>{formatNumber(r.revenue, lang)}</td>
              <td>{formatPct(r.share, lang)}</td>
              {hasQty && <td>{formatNumber(r.quantity, lang)}</td>}
              <td>{formatNumber(r.orders, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Report({ ds }: { ds: Dataset }) {
  const { t, lang } = useI18n();
  const { view, built, avail, options } = ds;
  const [busy, setBusy] = useState(false);

  const report = useMemo(
    () =>
      view && built && avail
        ? buildReport(built.records, {
            filter: { range: view.range, channels: view.channels, regions: view.regions, items: view.items },
            granularity: view.granularity,
            compare: view.compare,
            availability: avail,
            dataRange: built.range,
          })
        : null,
    [view, built, avail],
  );
  if (!view || !report || !avail || !options) return null;

  const set = (patch: Partial<typeof view>) => ds.setView({ ...view, ...patch });
  const label = (r: BreakdownRow) => (r.isOther ? t.charts.others : r.key === '' ? t.charts.blank : r.key);
  const mixDim = view.mixDim === 'channel' && avail.features.channel.enabled ? 'channel' : avail.features.region.enabled ? 'region' : 'channel';
  const mixRows = mixDim === 'channel' ? report.channels : report.regions;
  const mixOrder = mixDim === 'channel' ? options.channels : options.regions;
  const slotOf = (r: BreakdownRow) => {
    const i = mixOrder.indexOf(r.key);
    return i >= 0 && i < 8 ? i + 1 : 'ext';
  };
  const cmp = report.comparison;
  const empty = report.kpis.rowCount === 0;
  const hasQty = report.kpis.quantity !== null;
  const granularityName = t.report.granularity[view.granularity];

  const downloadCsv = () => {
    const csv = reportToCsv(report, csvLabels(t), { timeZone: ds.timeZone, generatedAt: new Date().toISOString() });
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `sales-summary-${view.range.start}_${view.range.end}.csv`);
  };

  const downloadAllPng = async () => {
    setBusy(true);
    try {
      const panels = [...document.querySelectorAll<HTMLElement>('[data-chart]')]
        .map((el) => ({ el, svg: el.querySelector<SVGSVGElement>('.chart__body svg') }))
        .filter((p): p is { el: HTMLElement; svg: SVGSVGElement } => p.svg !== null)
        .map(({ el, svg }) => ({
          title: el.querySelector('.chart__title')?.textContent ?? '',
          subtitle: el.querySelector('.chart__subtitle')?.textContent ?? undefined,
          svg,
        }));
      if (panels.length === 0) return;
      const period = t.report.period(formatDate(view.range.start), formatDate(view.range.end));
      const blob = await chartsToPng(panels, `${t.appName} · ${period}`);
      downloadBlob(blob, `sales-charts-${stamp()}.png`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="sheet" aria-labelledby="report-title">
      <header className="sheet__head">
        <div>
          <h1 id="report-title" className="sheet__title">
            {t.report.title}
          </h1>
          <p className="sheet__period">
            <span data-testid="report-period">{t.report.period(formatDate(view.range.start), formatDate(view.range.end))}</span>
            {cmp && cmp.coverage !== 'none' && <span className="sheet__compare">{t.report.compareWith(formatDate(cmp.range.start), formatDate(cmp.range.end))}</span>}
          </p>
        </div>
        <label className="field field--inline no-print">
          <span className="field__label">{t.report.compare}</span>
          <select value={view.compare} onChange={(e) => set({ compare: e.target.value as CompareMode })} data-testid="compare-mode">
            {(['previous', 'yoy', 'none'] as const).map((m) => (
              <option key={m} value={m}>
                {t.report.compareModes[m]}
              </option>
            ))}
          </select>
        </label>
      </header>

      {cmp?.coverage === 'partial' && <p className="notice">{t.report.coveragePartial}</p>}
      {cmp?.coverage === 'none' && <p className="notice">{t.report.coverageNone}</p>}

      {empty ? (
        <p className="notice notice--empty" role="status">
          {t.report.noData}
        </p>
      ) : (
        <>
          <Kpis report={report} distinctOrders={avail.features.distinctOrders.enabled} />

          <ChartFrame
            id="chart-trend"
            title={t.charts.trend}
            subtitle={t.charts.trendDesc(granularityName)}
            pngName={`sales-trend-${stamp()}.png`}
            table={trendTable(report, t, lang)}
            controls={
              <div className="segmented" role="group" aria-label={t.charts.trend}>
                {(['day', 'week', 'month'] as Granularity[]).map((g) => (
                  <button key={g} type="button" aria-pressed={view.granularity === g} onClick={() => set({ granularity: g })}>
                    {t.report.granularity[g]}
                  </button>
                ))}
              </div>
            }
          >
            {(w) => <TrendChart width={w} points={report.trend} previous={cmp && cmp.coverage !== 'none' ? cmp.trend : null} granularity={view.granularity} />}
          </ChartFrame>

          <div className="sheet__split">
            <ChartFrame
              id="chart-items"
              title={t.charts.items}
              subtitle={t.charts.itemsDesc}
              pngName={`sales-items-${stamp()}.png`}
              disabled={report.items ? null : t.charts.disabledItems}
              table={report.items ? breakdownTable(report.items, t.charts.items, label, t, lang, hasQty) : null}
            >
              {(w) => report.items && <BarChart width={w} rows={report.items} label={label} />}
            </ChartFrame>

            <ChartFrame
              id="chart-mix"
              title={t.charts.distribution}
              subtitle={mixDim === 'channel' ? t.charts.byChannel : t.charts.byRegion}
              pngName={`sales-mix-${stamp()}.png`}
              disabled={mixRows ? null : t.charts.disabledDist}
              table={mixRows ? breakdownTable(mixRows, t.charts.distribution, label, t, lang, hasQty) : null}
              controls={
                avail.features.channel.enabled && avail.features.region.enabled ? (
                  <div className="segmented" role="group" aria-label={t.charts.distribution}>
                    <button type="button" aria-pressed={mixDim === 'channel'} onClick={() => set({ mixDim: 'channel' })}>
                      {t.filters.channel}
                    </button>
                    <button type="button" aria-pressed={mixDim === 'region'} onClick={() => set({ mixDim: 'region' })}>
                      {t.filters.region}
                    </button>
                  </div>
                ) : undefined
              }
            >
              {(w) => mixRows && <MixChart width={w} rows={mixRows} label={label} slotOf={slotOf} />}
            </ChartFrame>
          </div>

          <footer className="exports no-print" aria-labelledby="export-title">
            <h2 id="export-title" className="exports__title">
              {t.exp.title}
            </h2>
            <div className="exports__actions">
              <button type="button" className="btn btn--primary" onClick={downloadCsv}>
                {t.exp.csv}
              </button>
              <button type="button" className="btn" onClick={downloadAllPng} disabled={busy}>
                {t.exp.png}
              </button>
              <button type="button" className="btn" onClick={() => window.print()}>
                {t.exp.print}
              </button>
            </div>
            <p className="exports__note muted">{t.exp.note}</p>
          </footer>
        </>
      )}
    </article>
  );
}
