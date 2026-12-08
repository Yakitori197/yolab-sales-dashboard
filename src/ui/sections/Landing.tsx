import { type DragEvent, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import type { Dataset } from '../useDataset';

/** Empty state: the drop zone is the hero, demo data one click away. */
export function Landing({ ds }: { ds: Dataset }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const loading = ds.load.status === 'loading';

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) ds.openFile(f);
  };

  return (
    <main id="main" className="landing">
      <div className="landing__intro">
        <h1 className="landing__title">{t.tagline}</h1>
        <p className="landing__privacy">{t.privacy}</p>
      </div>

      <section
        className={`drop${over ? ' is-over' : ''}`}
        aria-labelledby="import-title"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        aria-busy={loading}
      >
        <h2 id="import-title" className="drop__title">
          {t.import.title}
        </h2>
        <p className="drop__hint">{loading ? t.import.loading : t.import.drop}</p>
        <div className="drop__actions">
          <button type="button" className="btn btn--primary" onClick={() => input.current?.click()} disabled={loading}>
            {t.import.choose}
          </button>
          <button type="button" className="btn" onClick={() => ds.openDemo('demo-sales.xlsx')} disabled={loading}>
            {t.import.demo}
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => ds.openDemo('demo-missing-columns.csv')} disabled={loading}>
            {t.import.demoMissing}
          </button>
        </div>
        <input
          ref={input}
          type="file"
          accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
        {ds.load.status === 'error' && (
          <p className="alert" role="alert">
            {t.errors[ds.load.code]}
          </p>
        )}
        <p className="drop__formats">{t.import.formats}</p>
        <p className="drop__formats">{t.import.demoNote}</p>
      </section>

      <section className="how" aria-labelledby="how-title">
        <h2 id="how-title" className="how__title">
          {t.how.title}
        </h2>
        <ol className="how__steps">
          {t.how.steps.map(([title, body]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
