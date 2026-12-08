import { useEffect, useState } from 'react';
import type { Lang } from './i18n';

export type ThemePref = 'system' | 'light' | 'dark';

/** Only UI preferences are stored – never file contents or results. */
function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage may be disabled; preferences then last for the session */
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemePref>(() => read('yolab-dash-theme', ['system', 'light', 'dark'] as const, 'system'));
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    write('yolab-dash-theme', theme);
  }, [theme]);
  return [theme, setTheme] as const;
}

function initialLang(): Lang {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (fromUrl === 'en' || fromUrl === 'zh') return fromUrl;
  const stored = read<Lang | 'none'>('yolab-dash-lang', ['zh', 'en'] as const, 'none');
  if (stored !== 'none') return stored;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function useLang() {
  const [lang, setLang] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';
    document.title = lang === 'zh' ? 'YoLab 營運報表 · Sales Dashboard' : 'YoLab Sales Report';
    write('yolab-dash-lang', lang);
  }, [lang]);
  return [lang, setLang] as const;
}
