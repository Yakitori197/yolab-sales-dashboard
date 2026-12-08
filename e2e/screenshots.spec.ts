import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { loadDemo, MISSING, openRail } from './helpers';

/** README screenshots, taken from the real production build with synthetic data only. */
test('capture README screenshots', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Screenshots use fixed viewports from the desktop project.');
  test.setTimeout(60_000);
  await mkdir('docs/screenshots', { recursive: true });
  const shot = (name: string) => page.screenshot({ path: `docs/screenshots/${name}.png`, animations: 'disabled' });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await expect(page.getByRole('button', { name: '載入示範資料' })).toBeVisible();
  await shot('home');

  await loadDemo(page);
  await page.setViewportSize({ width: 1440, height: 1500 });
  await shot('report-light');

  await page.getByTestId('theme-select').selectOption('dark');
  await shot('report-dark');
  await page.getByTestId('theme-select').selectOption('light');

  await page.goto('./');
  await page.setViewportSize({ width: 1440, height: 1100 });
  await openRail(page);
  await page.getByTestId('file-input').first().setInputFiles(MISSING);
  await expect(page.getByTestId('kpi-gross-profit')).toHaveText('—');
  await shot('missing-columns');

  await page.setViewportSize({ width: 390, height: 1400 });
  await page.goto('./');
  await loadDemo(page);
  await shot('mobile');
});
