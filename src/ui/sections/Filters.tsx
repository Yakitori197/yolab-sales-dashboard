import { useId, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { type Dataset, defaultGranularity, type Preset, presetRange, type ViewState } from '../useDataset';

interface MultiProps {
  label: string;
  values: string[];
  selected: string[] | null;
  onChange: (next: string[] | null) => void;
  searchable?: boolean;
  testId: string;
}

/** Checkbox list in a disclosure. `null` means "all" (no restriction). */
function MultiSelect({ label, values, selected, onChange, searchable, testId }: MultiProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const listId = useId();
  const chosen = useMemo(() => new Set(selected ?? values), [selected, values]);
  const shown = query ? values.filter((v) => (v || t.charts.blank).toLowerCase().includes(query.toLowerCase())) : values;
  const summary = selected === null ? t.filters.all : t.filters.selected(selected.length, values.length);

  const toggle = (v: string) => {
    const next = new Set(chosen);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    onChange(next.size === values.length ? null : values.filter((x) => next.has(x)));
  };

  return (
    <details className="multi" data-testid={testId}>
      <summary>
        <span className="multi__label">{label}</span>
        <span className="multi__summary">{summary}</span>
      </summary>
      <div className="multi__body">
        {searchable && values.length > 8 && (
          <input type="search" className="multi__search" placeholder={t.filters.search} aria-label={t.filters.search} value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        <div className="multi__bulk">
          <button type="button" className="link" onClick={() => onChange(null)}>
            {t.filters.selectAll}
          </button>
          <button type="button" className="link" onClick={() => onChange([])}>
            {t.filters.selectNone}
          </button>
        </div>
        <ul className="multi__list" id={listId} role="group" aria-label={label}>
          {shown.map((v) => (
            <li key={v}>
              <label>
                <input type="checkbox" checked={chosen.has(v)} onChange={() => toggle(v)} />
                <span>{v === '' ? t.charts.blank : v}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

const PRESETS: Preset[] = ['all', 'ytd', 'last3m', 'thisMonth', 'last30'];

export function Filters({ ds }: { ds: Dataset }) {
  const { t } = useI18n();
  const { view, built, options, avail } = ds;
  if (!view || !built?.range || !options || !avail) return null;
  const data = built.range;
  const set = (patch: Partial<ViewState>) => ds.setView({ ...view, ...patch });
  const setRange = (start: string, end: string) => {
    if (!start || !end) return;
    const range = start <= end ? { start, end } : { start: end, end: start };
    set({ range, granularity: defaultGranularity(range) });
  };
  const isPreset = (p: Preset) => {
    const r = presetRange(p, data);
    return r.start === view.range.start && r.end === view.range.end;
  };
  const filtered = view.channels !== null || view.regions !== null || view.items !== null || !isPreset('all');

  return (
    <section className="panel" aria-labelledby="filter-title">
      <h2 id="filter-title" className="panel__title">
        {t.filters.title}
      </h2>
      <fieldset className="period">
        <legend className="field__label">{t.filters.period}</legend>
        <div className="period__inputs">
          <label>
            <span className="visually-hidden">{t.filters.from}</span>
            <input type="date" min={data.start} max={data.end} value={view.range.start} onChange={(e) => setRange(e.target.value, view.range.end)} data-testid="range-start" />
          </label>
          <span aria-hidden="true">–</span>
          <label>
            <span className="visually-hidden">{t.filters.to}</span>
            <input type="date" min={data.start} max={data.end} value={view.range.end} onChange={(e) => setRange(view.range.start, e.target.value)} data-testid="range-end" />
          </label>
        </div>
        <div className="chips">
          {PRESETS.map((p) => (
            <button key={p} type="button" className="chip" aria-pressed={isPreset(p)} onClick={() => setRange(presetRange(p, data).start, presetRange(p, data).end)}>
              {t.filters.presets[p]}
            </button>
          ))}
        </div>
      </fieldset>

      {avail.features.channel.enabled ? (
        <MultiSelect testId="filter-channel" label={t.filters.channel} values={options.channels} selected={view.channels} onChange={(channels) => set({ channels })} />
      ) : (
        <p className="multi multi--off">
          <span className="multi__label">{t.filters.channel}</span>
          <span className="multi__summary">{t.filters.unavailable}</span>
        </p>
      )}
      {avail.features.region.enabled && (
        <MultiSelect testId="filter-region" label={t.filters.region} values={options.regions} selected={view.regions} onChange={(regions) => set({ regions })} />
      )}
      {avail.features.itemRanking.enabled ? (
        <MultiSelect testId="filter-item" label={t.filters.item} values={options.items} selected={view.items} onChange={(items) => set({ items })} searchable />
      ) : (
        <p className="multi multi--off">
          <span className="multi__label">{t.filters.item}</span>
          <span className="multi__summary">{t.filters.unavailable}</span>
        </p>
      )}
      {filtered && (
        <button
          type="button"
          className="btn btn--small btn--quiet"
          onClick={() => set({ range: data, channels: null, regions: null, items: null, granularity: defaultGranularity(data) })}
        >
          {t.filters.reset}
        </button>
      )}
    </section>
  );
}
