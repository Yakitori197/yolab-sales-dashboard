import { useCallback, useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  availability,
  coverage,
  previousPeriod,
  buildRecords,
  type CompareMode,
  type DateRange,
  daysBetweenInclusive,
  dimensionValues,
  type Granularity,
  guessMapping,
  type MappingConfig,
  type ParsedFile,
  type ParseErrorCode,
  samePeriodLastYear,
  startOfMonth,
} from '../core';

export type LoadState =
  | { status: 'idle' }
  | { status: 'loading'; name: string }
  | { status: 'error'; code: ParseErrorCode | 'demoFetch' | 'unknown' };

export type Preset = 'all' | 'last30' | 'thisMonth' | 'last3m' | 'ytd';

export interface ViewState {
  range: DateRange;
  channels: string[] | null;
  regions: string[] | null;
  items: string[] | null;
  granularity: Granularity;
  compare: CompareMode;
  mixDim: 'channel' | 'region';
}

const DEFAULT_TZ = 'Asia/Taipei';

export function defaultGranularity(range: DateRange): Granularity {
  const days = daysBetweenInclusive(range.start, range.end);
  if (days > 120) return 'month';
  if (days > 35) return 'week';
  return 'day';
}

export function presetRange(preset: Preset, data: DateRange): DateRange {
  const clamp = (r: DateRange): DateRange => ({ start: r.start < data.start ? data.start : r.start, end: data.end });
  switch (preset) {
    case 'last30':
      return clamp({ start: addDays(data.end, -29), end: data.end });
    case 'thisMonth':
      return clamp({ start: startOfMonth(data.end), end: data.end });
    case 'last3m':
      return clamp({ start: startOfMonth(addMonths(data.end, -2)), end: data.end });
    case 'ytd':
      return clamp({ start: `${data.end.slice(0, 4)}-01-01`, end: data.end });
    default:
      return data;
  }
}

/**
 * Opening view: year-to-date compared with the same period last year when the
 * data reaches back that far, otherwise the whole span vs. the previous period.
 */
export function initialView(data: DateRange, hasChannel: boolean): ViewState {
  const ytd = presetRange('ytd', data);
  const useYtd = samePeriodLastYear(ytd).start >= data.start && ytd.start > data.start;
  const range = useYtd ? ytd : data;
  return {
    range,
    channels: null,
    regions: null,
    items: null,
    granularity: defaultGranularity(range),
    compare: useYtd ? 'yoy' : coverage(previousPeriod(range), data) === 'none' ? 'none' : 'previous',
    mixDim: hasChannel ? 'channel' : 'region',
  };
}

export function useDataset() {
  const [load, setLoad] = useState<LoadState>({ status: 'idle' });
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [config, setConfig] = useState<MappingConfig | null>(null);
  const [timeZone, setTimeZone] = useState(DEFAULT_TZ);
  const [view, setView] = useState<ViewState | null>(null);

  const table = file?.sheets[sheetIndex] ?? null;
  const avail = useMemo(() => (config ? availability(config) : null), [config]);
  const built = useMemo(
    () => (table && config && avail?.canReport ? buildRecords(table, config, { timeZone }) : null),
    [table, config, avail, timeZone],
  );
  const options = useMemo(
    () =>
      built
        ? {
            channels: dimensionValues(built.records, 'channel'),
            regions: dimensionValues(built.records, 'region'),
            items: dimensionValues(built.records, 'item'),
          }
        : null,
    [built],
  );

  // Reset the view whenever the underlying records change shape.
  const [viewKey, setViewKey] = useState('');
  const key = built?.range ? `${file?.fileName}|${sheetIndex}|${JSON.stringify(config)}|${timeZone}|${built.range.start}|${built.range.end}` : '';
  if (key !== viewKey) {
    setViewKey(key);
    setView(built?.range && avail ? initialView(built.range, avail.features.channel.enabled) : null);
  }

  const openBytes = useCallback(async (name: string, bytes: Uint8Array) => {
    // SheetJS / PapaParse are loaded on first use to keep the first page light.
    const { parseFileBytes, ParseError } = await import('../core/parse/parseFile');
    try {
      const parsed = parseFileBytes(name, bytes);
      setFile(parsed);
      setSheetIndex(0);
      setConfig(guessMapping(parsed.sheets[0]!));
      setLoad({ status: 'idle' });
    } catch (err) {
      setLoad({ status: 'error', code: err instanceof ParseError ? err.code : 'unknown' });
    }
  }, []);

  /** Parses after the next paint so the "reading…" state is visible. */
  const openFile = useCallback(
    (f: File) => {
      setLoad({ status: 'loading', name: f.name });
      f.arrayBuffer()
        .then((buf) => new Promise<ArrayBuffer>((r) => setTimeout(() => r(buf), 16)))
        .then((buf) => openBytes(f.name, new Uint8Array(buf)))
        .catch(() => setLoad({ status: 'error', code: 'unknown' }));
    },
    [openBytes],
  );

  const openDemo = useCallback(
    (name: 'demo-sales.xlsx' | 'demo-missing-columns.csv') => {
      setLoad({ status: 'loading', name });
      fetch(`${import.meta.env.BASE_URL}samples/${name}`)
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.arrayBuffer();
        })
        .then((buf) => openBytes(name, new Uint8Array(buf)))
        .catch(() => setLoad({ status: 'error', code: 'demoFetch' }));
    },
    [openBytes],
  );

  const selectSheet = useCallback(
    (i: number) => {
      if (!file) return;
      setSheetIndex(i);
      setConfig(guessMapping(file.sheets[i]!));
    },
    [file],
  );

  const clear = useCallback(() => {
    setFile(null);
    setConfig(null);
    setView(null);
    setLoad({ status: 'idle' });
  }, []);

  return { load, file, sheetIndex, selectSheet, table, config, setConfig, avail, built, options, timeZone, setTimeZone, view, setView, openFile, openDemo, clear };
}

export type Dataset = ReturnType<typeof useDataset>;
