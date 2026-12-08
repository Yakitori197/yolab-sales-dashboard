import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { BASE_URL } from '../playwright.config';
import { DEMO, expectedReport, fmt, loadDemo, MISSING, openRail, uploadFile } from './helpers';

const ORIGIN = new URL(BASE_URL).origin;

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('demo data → report matches the calculation core', async ({ page }) => {
  await loadDemo(page);
  // Opening view is year-to-date vs. the same period last year.
  const ytd = { start: '2026-01-01', end: '2026-11-30' };
  const expected = expectedReport(DEMO, { range: ytd });
  await expect(page.getByTestId('report-period')).toHaveText('2026/01/01 至 2026/11/30');
  await expect(page.getByTestId('compare-mode')).toHaveValue('yoy');
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(expected.kpis.revenue));
  await expect(page.getByTestId('kpi-gross-profit')).toHaveText(fmt(expected.kpis.grossProfit!));
  await expect(page.getByTestId('kpi-orders')).toHaveText(fmt(expected.kpis.orderCount));
  await expect(page.getByTestId('kpi-aov')).toHaveText(fmt(expected.kpis.averageOrderValue!));
  await expect(page.locator('.kpi__delta').first()).toContainText('%');

  // Every chart has a text alternative and a table view.
  await expect(page.getByRole('img', { name: /營收趨勢.*共 11 期/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /品項排行.*第一名/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /分布.*第一名/ })).toBeVisible();
  const trend = page.locator('#chart-trend');
  await trend.getByRole('button', { name: '以表格檢視' }).click();
  await expect(trend.locator('tbody tr')).toHaveCount(11);
  await trend.getByRole('button', { name: '以圖表檢視' }).click();

  // Granularity switch re-buckets the trend.
  await trend.getByRole('button', { name: '週', exact: true }).click();
  await expect(page.getByRole('img', { name: /營收趨勢.*共 49 期/ })).toBeVisible();
});

test('file with missing columns hides the affected reports and explains why', async ({ page }) => {
  await openRail(page);
  await uploadFile(page, MISSING);
  await expect(page.getByRole('heading', { name: '營運報表', level: 1, exact: true })).toBeVisible();
  await openRail(page);
  await expect(page.locator('.file__name')).toHaveText('demo-missing-columns.csv');
  await expect(page.getByTestId('kpi-gross-profit')).toHaveText('—');
  await expect(page.locator('.kpi--off')).toContainText('需要成本欄');
  await expect(page.locator('#chart-mix')).toContainText('沒有對應「通路」或「地區」欄');
  await expect(page.locator('.quality')).toContainText('2 列日期空白或無法辨識，已略過');
  await expect(page.locator('.quality')).toContainText('1 列金額空白或不是數字，已略過');
  await expect(page.locator('.multi--off').first()).toContainText('未對應欄位');
  // No comparison data exists before June 2026, so none is selected by default.
  await expect(page.getByTestId('compare-mode')).toHaveValue('none');
  const expected = expectedReport(MISSING);
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(expected.kpis.revenue));
  await expect(page.getByTestId('kpi-orders')).toHaveText(fmt(expected.kpis.orderCount));

  // Unmapping the amount column stops the report and says what is missing.
  await page.locator('.panel--fold > summary').click();
  await page.getByLabel(/^金額/).selectOption('');
  await expect(page.locator('.workspace__main')).toContainText('缺少 金額，無法產生報表');
});

test('filters by period, channel and item', async ({ page }) => {
  await loadDemo(page);
  await openRail(page);
  const all = { start: '2025-01-01', end: '2026-11-30' };
  await page.getByRole('button', { name: '全部', exact: true }).click();
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(expectedReport(DEMO, { range: all }).kpis.revenue));

  // Channel: keep only 官網.
  const channel = page.getByTestId('filter-channel');
  await channel.locator('summary').click();
  await channel.getByRole('button', { name: '全不選' }).click();
  await channel.getByLabel('官網').check();
  await expect(channel.locator('.multi__summary')).toHaveText('已選 1 / 5');
  const web = expectedReport(DEMO, { range: all, channels: ['官網'] });
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(web.kpis.revenue));

  // Item: search and keep one product.
  const item = page.getByTestId('filter-item');
  await item.locator('summary').click();
  await item.getByRole('button', { name: '全不選' }).click();
  await item.getByRole('searchbox').fill('烏龍');
  await item.getByLabel('高山烏龍 150g').check();
  const oneItem = expectedReport(DEMO, { range: all, channels: ['官網'], items: ['高山烏龍 150g'] });
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(oneItem.kpis.revenue));

  // Period: type a custom range.
  await page.getByTestId('range-start').fill('2026-03-01');
  await page.getByTestId('range-end').fill('2026-03-31');
  await expect(page.getByTestId('report-period')).toHaveText('2026/03/01 至 2026/03/31');
  const march = expectedReport(DEMO, { range: { start: '2026-03-01', end: '2026-03-31' }, channels: ['官網'], items: ['高山烏龍 150g'] });
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(march.kpis.revenue));

  await page.getByRole('button', { name: '重設篩選' }).click();
  await expect(page.getByTestId('kpi-revenue')).toHaveText(fmt(expectedReport(DEMO, { range: all }).kpis.revenue));
});

test('exports contain aggregates only', async ({ page }) => {
  await loadDemo(page);

  const csvDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載彙總 CSV' }).click();
  const csvFile = await csvDownload;
  expect(csvFile.suggestedFilename()).toBe('sales-summary-2026-01-01_2026-11-30.csv');
  const csv = await readFile((await csvFile.path())!, 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('期間,2026-01-01,2026-11-30');
  expect(csv).toContain('比較,2025-01-01,2025-11-30');
  expect(csv).toMatch(/\r\n營收,\d+,\d+,/);
  // No order ids, row numbers or other line-level values from the source.
  expect(csv).not.toMatch(/MH-\d{6}/);
  expect(csv.split('\r\n').length).toBeLessThan(80);

  const pngDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載全部圖表 PNG' }).click();
  const png = await readFile((await (await pngDownload).path())!);
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(png.byteLength).toBeGreaterThan(20_000);

  const single = page.waitForEvent('download');
  await page.locator('#chart-items').getByRole('button', { name: '下載 PNG' }).click();
  expect((await single).suggestedFilename()).toMatch(/^sales-items-\d{4}-\d{2}-\d{2}\.png$/);

  // Print layout drops the controls and the side rail.
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.exports')).toBeHidden();
  await expect(page.getByTestId('kpi-revenue')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
});

test('stays local: no off-origin or upload requests, nothing kept after reload', async ({ page }) => {
  const offOrigin: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).origin !== ORIGIN) offOrigin.push(`${r.method()} ${r.url()}`);
  });
  const marker = 'PRIVATE_SYNTHETIC_ORDER_7c1e';
  await openRail(page);
  await page.getByTestId('file-input').first().setInputFiles({
    name: 'private.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`訂單編號,日期,金額,品項\n${marker},2026-01-02,"NT$1,200",茶\n${marker}-2,2026-01-03,(300),茶\n`),
  });
  await expect(page.getByTestId('kpi-revenue')).toHaveText('900');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下載彙總 CSV' }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).not.toContain(marker);

  // Only UI preferences may be stored.
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys.every((k) => k.startsWith('yolab-dash-'))).toBe(true);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(marker);

  await page.reload();
  await expect(page.getByRole('button', { name: '載入示範資料' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '營運報表', level: 1, exact: true })).toHaveCount(0);
  expect(offOrigin).toEqual([]);
});

test('unreadable files show a clear error and keep the current report', async ({ page }) => {
  const input = page.getByTestId('file-input').first();
  await input.setInputFiles({ name: 'old.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('legacy') });
  await expect(page.getByRole('alert')).toHaveText('只支援 .csv 與 .xlsx。舊版 .xls 請先在 Excel 另存為 .xlsx。');
  await input.setInputFiles({ name: 'fake.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('date,amount') });
  await expect(page.getByRole('alert')).toHaveText('無法讀取這個檔案，它可能已損壞或受密碼保護。');

  await loadDemo(page);
  await openRail(page);
  await page.getByTestId('file-input').first().setInputFiles({ name: 'one.csv', mimeType: 'text/csv', buffer: Buffer.from('only\nx\n') });
  await expect(page.getByRole('alert')).toContainText('找不到標題列');
  await expect(page.locator('.file__name')).toHaveText('demo-sales.xlsx');
  await expect(page.getByTestId('kpi-revenue')).toBeVisible();
});

test('mobile layout has no horizontal overflow and a collapsible rail', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone-width behaviour only.');
  await loadDemo(page);
  const toggle = page.locator('.rail__toggle');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#rail-body')).toBeHidden();
  await toggle.click();
  await expect(page.locator('#rail-body')).toBeVisible();
  for (const y of [0, 1200, 2400, 99_999]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
  await expect(page.getByRole('img', { name: /營收趨勢/ })).toBeVisible();
});

test('dark mode via toggle and via system preference', async ({ page }) => {
  await page.getByTestId('theme-select').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(12, 19, 18)');
  await loadDemo(page);
  await expect(page.getByTestId('kpi-revenue')).toBeVisible();

  await page.getByTestId('theme-select').selectOption('system');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(12, 19, 18)');
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(238, 243, 241)');
});

test('English interface', async ({ page }) => {
  await page.getByRole('button', { name: '切換為英文介面' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Load demo data' }).click();
  await expect(page.getByRole('heading', { name: 'Operating report' })).toBeVisible();
  await expect(page.getByTestId('report-period')).toHaveText('2026/01/01 to 2026/11/30');
  await expect(page.getByRole('img', { name: /Revenue trend/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Load demo data' })).toBeVisible();
});

test('keyboard: skip link, chart stepping and controls', async ({ page }) => {
  await loadDemo(page);
  const chart = page.locator('.trend__svg');
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.trend__readout')).toContainText('2026/01');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.trend__readout')).toContainText('2026/02');
  await page.keyboard.press('End');
  await expect(page.locator('.trend__readout')).toContainText('2026/11');
  await page.keyboard.press('Escape');
  await expect(page.locator('.trend__readout')).toContainText('方向鍵');

  await page.goto('./');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});
