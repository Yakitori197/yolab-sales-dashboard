import type { BreakdownRow } from '../../core';
import { formatNumber, formatPct } from '../format';
import { useI18n } from '../i18n';

interface Props {
  width: number;
  rows: BreakdownRow[];
  label: (row: BreakdownRow) => string;
  /** Stable colour slot per value, so a filter never repaints survivors. */
  slotOf: (row: BreakdownRow) => number | 'ext';
}

const BAR_H = 28;
const ROW = 26;
/** Slots light enough that white text would fall below 3:1. */
const DARK_LABEL = new Set<number | string>([2, 3, 4, 5, 'other', 'ext']);

/**
 * Share of revenue as one tall segmented bar plus a legend that lists every
 * part with its amount and share. Negative parts (net returns) stay in the
 * legend but cannot be drawn as a share of a whole.
 */
export function MixChart({ width, rows, label, slotOf }: Props) {
  const { t, lang } = useI18n();
  const positive = rows.filter((r) => r.revenue > 0);
  const total = positive.reduce((s, r) => s + r.revenue, 0);
  const gap = 2;
  const usable = width - gap * Math.max(0, positive.length - 1);
  const widths = positive.map((r) => (total > 0 ? (r.revenue / total) * usable : 0));
  const segments = positive.map((row, i) => ({
    row,
    w: widths[i]!,
    x: widths.slice(0, i).reduce((s, w) => s + w + gap, 0),
  }));
  const legendTop = BAR_H + 18;
  const height = legendTop + rows.length * ROW;
  const valueX = width - 64;
  const top = rows[0];
  const summary = top ? t.charts.summaryBars(label(top), formatNumber(top.revenue, lang), formatPct(top.share, lang)) : '';

  return (
    <svg className="mix" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`${t.charts.distribution}. ${summary}`}>
      {segments.map(({ row, x, w }) => (
        <g key={`${row.isOther}-${row.key}`}>
          <title>{`${label(row)}: ${formatNumber(row.revenue, lang)} (${formatPct(row.share, lang)})`}</title>
          <rect className={`mix__seg slot-${row.isOther ? 'other' : slotOf(row)}`} x={x} y={0} width={Math.max(0, w)} height={BAR_H} rx={4} />
          {w > 44 && (
            <text className={`mix__inlabel${DARK_LABEL.has(row.isOther ? 'other' : slotOf(row)) ? ' mix__inlabel--dark' : ''}`} x={x + 8} y={BAR_H / 2} dominantBaseline="middle">
              {formatPct(row.share, lang)}
            </text>
          )}
        </g>
      ))}
      {rows.map((r, i) => {
        const y = legendTop + i * ROW;
        return (
          <g key={`l-${r.isOther}-${r.key}`}>
            <rect className={`mix__swatch slot-${r.isOther ? 'other' : slotOf(r)}`} x={0} y={y + 5} width={12} height={12} rx={3} opacity={r.revenue > 0 ? 1 : 0.25} />
            <text className="mix__name" x={20} y={y + 11} dominantBaseline="middle">
              {label(r)}
            </text>
            <text className="mix__value" x={valueX} y={y + 11} textAnchor="end" dominantBaseline="middle">
              {formatNumber(r.revenue, lang)}
            </text>
            <text className="mix__share" x={width} y={y + 11} textAnchor="end" dominantBaseline="middle">
              {formatPct(r.share, lang)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
