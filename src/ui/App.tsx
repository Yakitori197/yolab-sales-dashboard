import { useMemo, useState } from 'react';
import { DICTS, I18nContext } from './i18n';
import { DataRail } from './sections/DataRail';
import { Filters } from './sections/Filters';
import { Landing } from './sections/Landing';
import { Report } from './sections/Report';
import { type ThemePref, useLang, useTheme } from './theme';
import { useDataset } from './useDataset';

const REPO = 'https://github.com/Yakitori197/yolab-sales-dashboard';
const AUDITOR = 'https://yakitori197.github.io/yolab-excel-auditor/';

function Mark() {
  return (
    <svg className="brand__mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" />
      <path d="M7 23h18M9 20v-5M14 20V9M19 20v-8M24 20v-3" />
    </svg>
  );
}

export function App() {
  const [lang, setLang] = useLang();
  const [theme, setTheme] = useTheme();
  const t = DICTS[lang];
  const ctx = useMemo(() => ({ lang, t }), [lang, t]);
  const ds = useDataset();
  const [railOpen, setRailOpen] = useState(false);
  const loaded = ds.file !== null;

  return (
    <I18nContext.Provider value={ctx}>
      <a className="skip" href="#main">
        {lang === 'zh' ? '跳到主要內容' : 'Skip to content'}
      </a>
      <header className="topbar">
        <div className="brand">
          <Mark />
          <span className="brand__name">{t.appName}</span>
        </div>
        <p className="topbar__privacy">
          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 1.5 3 3.5v4c0 3.1 2.1 5.9 5 7 2.9-1.1 5-3.9 5-7v-4z" />
          </svg>
          {t.privacyShort}
        </p>
        <div className="topbar__tools">
          <label className="theme-select">
            <span className="visually-hidden">{t.theme.label}</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value as ThemePref)} data-testid="theme-select">
              {(['system', 'light', 'dark'] as const).map((v) => (
                <option key={v} value={v}>
                  {t.theme[v]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn--small" lang={lang === 'zh' ? 'en' : 'zh-Hant'} aria-label={t.langSwitchLabel} onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
            {t.langSwitch}
          </button>
        </div>
      </header>

      {!loaded ? (
        <Landing ds={ds} />
      ) : (
        <div className="workspace">
          <aside className={`rail${railOpen ? ' is-open' : ''}`} aria-label={`${t.mapping.title} / ${t.filters.title}`}>
            <button type="button" className="rail__toggle btn" aria-expanded={railOpen} aria-controls="rail-body" onClick={() => setRailOpen((v) => !v)}>
              {[t.import.file, t.mapping.title, t.filters.title].join(t.listSep)}
            </button>
            <div className="rail__body" id="rail-body">
              <DataRail ds={ds} />
              <Filters ds={ds} />
            </div>
          </aside>
          <main id="main" className="workspace__main">
            {ds.avail?.canReport ? (
              <Report ds={ds} />
            ) : ds.avail ? (
              <p className="notice notice--empty" role="status">
                {t.mapping.missingRequired(ds.avail.missingRequired.map((f) => t.fields[f]).join(t.listSep))}
              </p>
            ) : null}
          </main>
        </div>
      )}

      <footer className="site-footer">
        <ul>
          <li>© 2026 {t.footer.by}</li>
          <li>MIT License</li>
          <li>
            <a href={REPO}>{t.footer.source}</a>
          </li>
          <li>
            <a href={AUDITOR}>{t.footer.pair}</a>
          </li>
        </ul>
      </footer>
    </I18nContext.Provider>
  );
}
