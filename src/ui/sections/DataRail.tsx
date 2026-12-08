import { useRef } from 'react';
import { FIELD_KEYS, type FieldKey, isValidTimeZone } from '../../core';
import { formatDate } from '../format';
import { useI18n } from '../i18n';
import type { Dataset } from '../useDataset';

const REQUIRED: FieldKey[] = ['date', 'amount'];

function timeZones(current: string): string[] {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const list = ['Asia/Taipei', local, 'UTC', 'Asia/Tokyo', 'Asia/Hong_Kong', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'America/Los_Angeles', current];
  return [...new Set(list.filter((z) => z && isValidTimeZone(z)))];
}

/** File, column mapping and data-quality notes. */
export function DataRail({ ds }: { ds: Dataset }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const { file, table, config, avail, built } = ds;
  if (!file || !table || !config || !avail) return null;

  const setField = (field: FieldKey, value: string) => {
    const col = value === '' ? null : Number(value);
    const mapping = { ...config.mapping };
    // A column feeds one field at a time.
    if (col !== null) for (const k of FIELD_KEYS) if (mapping[k] === col) mapping[k] = null;
    mapping[field] = col;
    ds.setConfig({ ...config, mapping });
  };

  const stats = built?.stats;
  const missing = avail.missingRequired.map((f) => t.fields[f]).join(t.listSep);

  return (
    <div className="rail__group">
      <section className="panel" aria-labelledby="file-title">
        <h2 id="file-title" className="panel__title">
          {t.import.file}
        </h2>
        <p className="file__name" title={file.fileName}>
          {file.fileName}
        </p>
        {stats && <p className="panel__note">{t.import.rows(stats.usedRows, stats.totalRows)}</p>}
        {file.sheets.length > 1 && (
          <label className="field">
            <span className="field__label">{t.import.sheet}</span>
            <select value={ds.sheetIndex} onChange={(e) => ds.selectSheet(Number(e.target.value))}>
              {file.sheets.map((s, i) => (
                <option key={s.sheetName} value={i}>
                  {s.sheetName}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="panel__actions">
          <button type="button" className="btn btn--small" onClick={() => input.current?.click()}>
            {t.import.replace}
          </button>
          <button type="button" className="btn btn--small btn--quiet" onClick={ds.clear}>
            {t.import.clear}
          </button>
          <input
            ref={input}
            type="file"
            accept=".csv,.xlsx,.txt"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="file-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) ds.openFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {ds.load.status === 'error' && (
          <p className="alert" role="alert">
            {t.errors[ds.load.code]}
          </p>
        )}
      </section>

      <details className="panel panel--fold" open={!avail.canReport || undefined}>
        <summary className="panel__title">{t.mapping.title}</summary>
        <p className="panel__note">{t.mapping.hint}</p>
        <div className="mapping">
          {FIELD_KEYS.map((field) => (
            <label key={field} className="field">
              <span className="field__label">
                {t.fields[field]}
                {REQUIRED.includes(field) && <span className="field__req"> {t.mapping.required}</span>}
              </span>
              <select value={config.mapping[field] ?? ''} onChange={(e) => setField(field, e.target.value)} aria-describedby={`help-${field}`}>
                <option value="">{t.mapping.none}</option>
                {table.headers.map((h, i) => (
                  <option key={`${h}-${i}`} value={i}>
                    {h}
                  </option>
                ))}
              </select>
              <span className="field__help" id={`help-${field}`}>
                {t.fieldHelp[field]}
              </span>
            </label>
          ))}
          {config.mapping.cost !== null && (
            <fieldset className="field field--radio">
              <legend className="field__label">{t.mapping.costMode}</legend>
              <label>
                <input type="radio" name="costMode" checked={config.costMode === 'total'} onChange={() => ds.setConfig({ ...config, costMode: 'total' })} /> {t.mapping.costTotal}
              </label>
              <label>
                <input type="radio" name="costMode" checked={config.costMode === 'unit'} onChange={() => ds.setConfig({ ...config, costMode: 'unit' })} /> {t.mapping.costUnit}
              </label>
            </fieldset>
          )}
          <label className="field">
            <span className="field__label">{t.mapping.timeZone}</span>
            <select value={ds.timeZone} onChange={(e) => ds.setTimeZone(e.target.value)} aria-describedby="help-tz">
              {timeZones(ds.timeZone).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <span className="field__help" id="help-tz">
              {t.mapping.timeZoneHint}
            </span>
          </label>
        </div>
      </details>
      {!avail.canReport && (
        <p className="alert" role="alert">
          {t.mapping.missingRequired(missing)}
        </p>
      )}

      {stats && built?.range && (
        <section className="panel" aria-labelledby="quality-title">
          <h2 id="quality-title" className="panel__title">
            {t.quality.title}
          </h2>
          <ul className="quality">
            <li>{t.quality.range(formatDate(built.range.start), formatDate(built.range.end))}</li>
            <li>{t.quality.used(stats.usedRows)}</li>
            {stats.invalidDate > 0 && <li className="warn">{t.quality.invalidDate(stats.invalidDate)}</li>}
            {stats.invalidAmount > 0 && <li className="warn">{t.quality.invalidAmount(stats.invalidAmount)}</li>}
            {stats.invalidQuantity > 0 && <li>{t.quality.invalidQuantity(stats.invalidQuantity)}</li>}
            {stats.missingCost > 0 && <li>{t.quality.missingCost(stats.missingCost)}</li>}
            {stats.returnRows > 0 && <li>{t.quality.returns(stats.returnRows)}</li>}
            {stats.droppedExamples.length > 0 && <li className="muted">{t.quality.examples(stats.droppedExamples.join(', '))}</li>}
          </ul>
        </section>
      )}
    </div>
  );
}
