import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { availability, buildRecords, buildReport, guessMapping, type RecordFilter } from '../src/core';
import { parseFileBytes } from '../src/core/parse/parseFile';

export const DEMO = resolve('public/samples/demo-sales.xlsx');
export const MISSING = resolve('public/samples/demo-missing-columns.csv');

/** Opens the side rail on narrow screens (it is always visible on desktop). */
export async function openRail(page: Page) {
  const toggle = page.locator('.rail__toggle');
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  }
}

export async function loadDemo(page: Page) {
  await page.getByRole('button', { name: '載入示範資料' }).click();
  await expect(page.getByRole('heading', { name: '營運報表', level: 1, exact: true })).toBeVisible();
}

export async function uploadFile(page: Page, path: string) {
  await page.getByTestId('file-input').first().setInputFiles(path);
}

/** Independent expectation: run the same core on the same file in Node. */
export function expectedReport(path: string, filter: Partial<RecordFilter> = {}) {
  const name = path.split(/[\\/]/).pop()!;
  const file = parseFileBytes(name, new Uint8Array(readFileSync(path)));
  const table = file.sheets[0]!;
  const config = guessMapping(table);
  const avail = availability(config);
  const built = buildRecords(table, config, { timeZone: 'Asia/Taipei' });
  const range = filter.range ?? built.range!;
  return buildReport(built.records, {
    filter: { range, channels: null, regions: null, items: null, ...filter },
    granularity: 'month',
    compare: 'none',
    availability: avail,
    dataRange: built.range,
  });
}

export const fmt = (n: number) => Math.round(n).toLocaleString('zh-TW');
