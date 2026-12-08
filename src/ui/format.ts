import type { Granularity, TrendBucket } from '../core';
import type { Lang } from './i18n';

const locale = (lang: Lang) => (lang === 'zh' ? 'zh-TW' : 'en-US');

/** Whole numbers with separators; up to 2 decimals for small values. */
export function formatNumber(n: number | null, lang: Lang): string {
  if (n === null || !Number.isFinite(n)) return '—';
  const digits = Math.abs(n) < 100 && !Number.isInteger(n) ? 2 : 0;
  return n.toLocaleString(locale(lang), { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** Short axis / label form: 1.2萬 / 3.4億 in Chinese, 12K / 3.4M in English. */
export function formatCompact(n: number, lang: Lang): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const fmt = (v: number) => v.toLocaleString(locale(lang), { maximumFractionDigits: v < 10 ? 1 : 0 });
  if (lang === 'zh') {
    if (abs >= 1e8) return `${sign}${fmt(abs / 1e8)}億`;
    if (abs >= 1e4) return `${sign}${fmt(abs / 1e4)}萬`;
    return `${sign}${fmt(abs)}`;
  }
  if (abs >= 1e9) return `${sign}${fmt(abs / 1e9)}B`;
  if (abs >= 1e6) return `${sign}${fmt(abs / 1e6)}M`;
  if (abs >= 1e3) return `${sign}${fmt(abs / 1e3)}K`;
  return `${sign}${fmt(abs)}`;
}

export function formatPct(ratio: number | null, lang: Lang, signed = false): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  const s = (Math.abs(ratio) * 100).toLocaleString(locale(lang), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  if (!signed) return `${ratio < 0 ? '-' : ''}${s}%`;
  return `${ratio > 0 ? '+' : ratio < 0 ? '−' : '±'}${s}%`;
}

export function formatDate(d: string): string {
  return d.replace(/-/g, '/');
}

/** Bucket label for axes: 12/08, W50, 2026/12. */
export function bucketLabel(b: TrendBucket, g: Granularity, lang: Lang, short = false): string {
  if (g === 'month') {
    const [y, m] = b.key.split('-');
    return short ? (lang === 'zh' ? `${Number(m)}月` : new Date(Date.UTC(Number(y), Number(m) - 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' })) : `${y}/${m}`;
  }
  if (g === 'week') {
    const week = b.key.split('-W')[1];
    return short ? `W${week}` : `${b.key.slice(0, 4)} W${week}（${formatDate(b.start).slice(5)}–${formatDate(b.end).slice(5)}）`;
  }
  return short ? formatDate(b.start).slice(5) : formatDate(b.start);
}

/** "Nice" axis ticks covering [min, max] (always includes 0). */
export function niceTicks(min: number, max: number, count = 5): { lo: number; hi: number; ticks: number[] } {
  let lo = Math.min(0, min);
  let hi = Math.max(0, max);
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return { lo, hi, ticks };
}
