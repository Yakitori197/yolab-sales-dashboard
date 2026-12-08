import { type ReactNode, useId, useState } from 'react';
import { useWidth } from './useWidth';
import { chartsToPng, downloadBlob } from '../exportFiles';
import { useI18n } from '../i18n';

interface ChartFrameProps {
  id: string;
  title: string;
  subtitle?: string;
  /** Extra controls shown next to the title (granularity, dimension…). */
  controls?: ReactNode;
  table: ReactNode;
  pngName: string;
  children: (width: number) => ReactNode;
  disabled?: string | null;
}

/**
 * A chart section: title, optional controls, chart ⇄ table toggle and a PNG
 * download. The table is the text alternative for every chart.
 */
export function ChartFrame({ id, title, subtitle, controls, table, pngName, children, disabled }: ChartFrameProps) {
  const { t } = useI18n();
  const [showTable, setShowTable] = useState(false);
  const [bodyRef, width] = useWidth<HTMLDivElement>();
  const headingId = useId();

  const savePng = async () => {
    const svg = bodyRef.current?.querySelector('svg');
    if (!svg) return;
    const blob = await chartsToPng([{ title, subtitle, svg }], `${t.appName} · ${t.privacyShort}`);
    downloadBlob(blob, pngName);
  };

  return (
    <section className="chart" id={id} aria-labelledby={headingId} data-chart={id}>
      <header className="chart__head">
        <div>
          <h3 id={headingId} className="chart__title">
            {title}
          </h3>
          {subtitle && <p className="chart__subtitle">{subtitle}</p>}
        </div>
        {!disabled && (
          <div className="chart__tools">
            {controls}
            <button type="button" className="btn btn--quiet" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>
              {showTable ? t.charts.hideTable : t.charts.showTable}
            </button>
            <button type="button" className="btn btn--quiet no-print" onClick={savePng} disabled={showTable}>
              {t.charts.savePng}
            </button>
          </div>
        )}
      </header>
      <div className="chart__body" ref={bodyRef}>
        {disabled ? <p className="chart__disabled">{disabled}</p> : showTable ? table : children(width)}
      </div>
    </section>
  );
}
