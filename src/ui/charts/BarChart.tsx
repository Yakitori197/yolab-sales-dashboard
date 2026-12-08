import { useState } from 'react';
import type { BreakdownRow } from '../../core';
import { formatCompact, formatNumber, formatPct } from '../format';
import { useI18n } from '../i18n';
import { roundedEnd } from './geometry';

interface Props {
  width: number;
  rows: BreakdownRow[];
  label: (row: BreakdownRow) => string;
}

const ROW = 30;
const BAR = 16;

/** Horizontal ranking bars with the value printed at the end of each bar. */
export function BarChart({ width, rows, label }: Props) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const labelW = Math.min(180, Math.round(width * 0.36));
  const valueW = 72;
  const barX = labelW + 12;
  const barMax = Math.max(40, width - barX - valueW);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.revenue)));
  const height = rows.length * ROW + 4;
  const top = rows[0];
  const summary = top ? t.charts.summaryBars(label(top), formatNumber(top.revenue, lang), formatPct(top.share, lang)) : '';

  // Truncate long names by character count (no DOM measuring needed for export).
  const maxChars = Math.max(4, Math.floor(labelW / 13));
  const clip = (s: string) => (s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s);

  return (
    <svg className="bars" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`${t.charts.items}. ${summary}`}>
      {rows.map((r, i) => {
        const w = Math.max(r.revenue > 0 ? 2 : 0, (Math.abs(r.revenue) / max) * barMax);
        const y = i * ROW + (ROW - BAR) / 2;
        const name = label(r);
        const neg = r.revenue < 0;
        return (
          <g key={`${r.isOther}-${r.key}`} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} className={hover === i ? 'is-hover' : undefined}>
            <title>{`${name}: ${formatNumber(r.revenue, lang)} (${formatPct(r.share, lang)})`}</title>
            <rect className="bars__hit" x={0} y={i * ROW} width={width} height={ROW} />
            <text className={r.isOther ? 'bars__label bars__label--other' : 'bars__label'} x={labelW} y={y + BAR / 2} textAnchor="end" dominantBaseline="middle">
              {clip(name)}
            </text>
            <path
              className={r.isOther ? 'bars__bar bars__bar--other' : neg ? 'bars__bar bars__bar--neg' : 'bars__bar'}
              d={roundedEnd(barX, y, w, BAR, 4)}
            />
            <text className="bars__value" x={barX + w + 6} y={y + BAR / 2} dominantBaseline="middle">
              {formatCompact(r.revenue, lang)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
