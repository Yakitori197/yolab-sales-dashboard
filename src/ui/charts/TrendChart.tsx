import { type KeyboardEvent, type PointerEvent, useId, useState } from 'react';
import type { Granularity, TrendPoint } from '../../core';
import { bucketLabel, formatCompact, formatNumber, formatPct, niceTicks } from '../format';
import { useI18n } from '../i18n';

interface Props {
  width: number;
  points: TrendPoint[];
  previous: TrendPoint[] | null;
  granularity: Granularity;
}

const M = { top: 36, right: 16, bottom: 32, left: 56 };

/**
 * Revenue over time: current period as a line over a 10 % wash, comparison as
 * a dashed slate line aligned by position. Pointer and arrow keys move a
 * crosshair; the readout is announced through an aria-live region.
 */
export function TrendChart({ width, points, previous, granularity }: Props) {
  const { t, lang } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const descId = useId();
  const height = width < 520 ? 220 : 280;
  const innerW = width - M.left - M.right;
  const innerH = height - M.top - M.bottom;
  const n = points.length;

  const values = points.map((p) => p.revenue);
  const prevValues = previous ? previous.slice(0, n).map((p) => p.revenue) : [];
  const { lo, hi, ticks } = niceTicks(Math.min(...values, ...prevValues), Math.max(...values, ...prevValues), width < 520 ? 4 : 5);

  const x = (i: number) => M.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => M.top + innerH - ((v - lo) / (hi - lo)) * innerH;
  const line = (vals: number[]) => vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const area = n > 1 ? `${line(values)}L${x(n - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z` : '';

  // Thin x labels so they never collide (≈ 64px per label).
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(innerW / 64))));

  let maxI = 0;
  let minI = 0;
  values.forEach((v, i) => {
    if (v > values[maxI]!) maxI = i;
    if (v < values[minI]!) minI = i;
  });
  const summary = n
    ? t.charts.summaryTrend(
        n,
        formatNumber(values[maxI]!, lang),
        bucketLabel(points[maxI]!, granularity, lang),
        formatNumber(values[minI]!, lang),
        bucketLabel(points[minI]!, granularity, lang),
      )
    : '';

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const i = n <= 1 ? 0 : Math.round(((px - M.left) / innerW) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!n) return;
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (e.key in keys) {
      e.preventDefault();
      setActive((a) => Math.min(n - 1, Math.max(0, (a ?? (keys[e.key]! > 0 ? -1 : n)) + keys[e.key]!)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); // step the chart instead of scrolling the page
      setActive(e.key === 'Home' ? 0 : n - 1);
    } else if (e.key === 'Escape') setActive(null);
  };

  const a = active === null ? null : points[active]!;
  const ap = active === null || !previous ? null : (previous[active] ?? null);
  const change = a && ap && ap.revenue !== 0 ? (a.revenue - ap.revenue) / Math.abs(ap.revenue) : null;

  return (
    <div className="trend">
      <div className="trend__readout" aria-live="polite">
        {a ? (
          <>
            <strong>{bucketLabel(a, granularity, lang)}</strong>
            <span>
              {t.charts.current} <b className="num">{formatNumber(a.revenue, lang)}</b>
            </span>
            {ap && (
              <span>
                {t.charts.previous} <b className="num">{formatNumber(ap.revenue, lang)}</b>
                {change !== null && <em className={change < 0 ? 'neg' : 'pos'}> {formatPct(change, lang, true)}</em>}
              </span>
            )}
            <span>
              {t.charts.col.orders} <b className="num">{formatNumber(a.orders, lang)}</b>
            </span>
            {a.partial && <span className="muted">{t.charts.partial}</span>}
          </>
        ) : (
          <span className="muted">{t.charts.keyboardHint}</span>
        )}
      </div>
      <svg
        className="trend__svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={`${t.charts.trend}. ${summary}`}
        aria-describedby={descId}
        tabIndex={0}
        onPointerMove={onPointer}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <desc id={descId}>{t.charts.keyboardHint}</desc>
        <g className="legend" aria-hidden="true">
          <line className="trend__line" x1={M.left} x2={M.left + 18} y1={10} y2={10} />
          <text className="legend__text" x={M.left + 24} y={10} dominantBaseline="middle">
            {t.charts.current}
          </text>
          {previous && (
            <>
              <line className="trend__prev" x1={M.left + 110} x2={M.left + 128} y1={10} y2={10} />
              <text className="legend__text" x={M.left + 134} y={10} dominantBaseline="middle">
                {t.charts.previous}
              </text>
            </>
          )}
        </g>
        <g className="axis">
          {ticks.map((v) => (
            <g key={v}>
              <line className={v === 0 ? 'grid grid--zero' : 'grid'} x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} />
              <text className="tick" x={M.left - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">
                {formatCompact(v, lang)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i % every === 0 ? (
              <text key={p.key} className="tick" x={x(i)} y={height - 10} textAnchor={n === 1 ? 'middle' : i === 0 ? 'start' : x(i) > width - M.right - 24 ? 'end' : 'middle'}>
                {bucketLabel(p, granularity, lang, true)}
              </text>
            ) : null,
          )}
        </g>
        {area && <path className="trend__area" d={area} />}
        {previous && prevValues.length > 1 && <path className="trend__prev" d={line(prevValues)} />}
        {n > 1 && <path className="trend__line" d={line(values)} />}
        {n === 1 && <circle className="trend__dot" cx={x(0)} cy={y(values[0]!)} r={5} />}
        {active !== null && (
          <g data-export="skip">
            <line className="trend__cursor" x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + innerH} />
            {ap && active < prevValues.length && <circle className="trend__dot trend__dot--prev" cx={x(active)} cy={y(prevValues[active]!)} r={4} />}
            <circle className="trend__dot" cx={x(active)} cy={y(values[active]!)} r={5} />
          </g>
        )}
      </svg>
    </div>
  );
}
