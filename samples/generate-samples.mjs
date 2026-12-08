#!/usr/bin/env node
/**
 * Generates the fully synthetic demo files. Every value comes from a seeded
 * PRNG: no real company, person, address, phone, e-mail or tax id.
 *
 *   npm run generate:samples
 *
 * Output in public/samples/ (served for the "Load demo data" button):
 *   demo-sales.xlsx            – 2025-01 … 2026-11 order lines with every field
 *   demo-missing-columns.csv   – date / amount / item only, messy formats
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, '..', 'public', 'samples');
mkdirSync(publicDir, { recursive: true });

/* Deterministic PRNG (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261208);
const pick = (list) => list[Math.floor(rand() * list.length)];
const weighted = (list) => {
  const total = list.reduce((s, x) => s + x.w, 0);
  let r = rand() * total;
  for (const x of list) if ((r -= x.w) < 0) return x;
  return list.at(-1);
};

/* Fictional tea shop "霧山茶事 Misty Hill Tea" — products, prices, costs. */
const PRODUCTS = [
  { name: '高山烏龍 150g', price: 680, cost: 290, w: 14 },
  { name: '蜜香紅茶 100g', price: 520, cost: 210, w: 12 },
  { name: '東方美人 75g', price: 880, cost: 410, w: 6 },
  { name: '四季春冷泡包 20入', price: 360, cost: 120, w: 16 },
  { name: '桂花青茶 100g', price: 450, cost: 175, w: 9 },
  { name: '焙火鐵觀音 150g', price: 750, cost: 330, w: 7 },
  { name: '茶點禮盒', price: 1280, cost: 640, w: 5 },
  { name: '玻璃隨行杯', price: 590, cost: 260, w: 4 },
  { name: '茶具組 入門', price: 1680, cost: 900, w: 2 },
  { name: '每月茶訂閱', price: 990, cost: 520, w: 6 },
  { name: '試飲組 5款', price: 299, cost: 140, w: 10 },
  { name: '白毫烏龍 試喝包', price: 150, cost: 60, w: 5 },
];
const CHANNELS = [
  { name: '官網', w: 30 },
  { name: '實體門市', w: 28 },
  { name: '電商平台', w: 30 },
  { name: '企業團購', w: 6 },
  { name: '市集快閃', w: 6 },
];
const REGIONS = [
  { name: '北部', w: 42 },
  { name: '中部', w: 22 },
  { name: '南部', w: 24 },
  { name: '東部', w: 5 },
  { name: '離島', w: 2 },
  { name: '海外', w: 5 },
];

const DAY = 86_400_000;
const toYmd = (d) => new Date(d).toISOString().slice(0, 10);
const serial = (ms) => ms / DAY + 25569;

/** Seasonality: Lunar New Year (Jan–Feb), Mid-Autumn (Sep), year-end gifting. */
function seasonFactor(date) {
  const m = date.getUTCMonth() + 1;
  const base = { 1: 1.45, 2: 1.2, 3: 0.85, 4: 0.9, 5: 1.0, 6: 0.9, 7: 0.85, 8: 1.05, 9: 1.5, 10: 1.0, 11: 1.15, 12: 1.35 }[m];
  const weekend = [0, 6].includes(date.getUTCDay()) ? 1.25 : 1;
  return base * weekend;
}

/* ------------------------------------------------------ full workbook -- */

const header = ['訂單編號', '訂單日期', '通路', '地區', '品項', '數量', '單價', '銷售金額', '成本'];
const rows = [header];
let orderNo = 1;
const start = Date.UTC(2025, 0, 1);
const end = Date.UTC(2026, 10, 30);
const growth = (ms) => 1 + ((ms - start) / (end - start)) * 0.28; // ~28 % growth over the span

for (let ms = start; ms <= end; ms += DAY) {
  const date = new Date(ms);
  const orders = Math.round((4 + rand() * 4) * seasonFactor(date) * growth(ms));
  for (let o = 0; o < orders; o++) {
    const id = `MH-${String(orderNo++).padStart(6, '0')}`;
    const channel = weighted(CHANNELS).name;
    const region = channel === '實體門市' ? pick(['北部', '北部', '中部']) : weighted(REGIONS).name;
    const lines = 1 + (rand() < 0.35 ? 1 : 0) + (rand() < 0.1 ? 1 : 0);
    for (let l = 0; l < lines; l++) {
      const p = weighted(PRODUCTS);
      const qty = channel === '企業團購' ? 5 + Math.floor(rand() * 20) : 1 + (rand() < 0.25 ? 1 : 0) + (rand() < 0.08 ? 2 : 0);
      const discount = channel === '企業團購' ? 0.85 : channel === '電商平台' && rand() < 0.3 ? 0.9 : 1;
      const price = Math.round(p.price * discount);
      rows.push([id, serial(ms), channel, region, p.name, qty, price, price * qty, p.cost * qty]);
      // ~1.8 % of lines are returned 3–14 days later (negative amount).
      if (rand() < 0.018) {
        const back = ms + (3 + Math.floor(rand() * 12)) * DAY;
        if (back <= end) rows.push([`${id}-R`, serial(back), channel, region, p.name, -qty, price, -price * qty, -p.cost * qty]);
      }
    }
  }
}

const ws = XLSX.utils.aoa_to_sheet(rows);
const range = XLSX.utils.decode_range(ws['!ref']);
for (let r = 1; r <= range.e.r; r++) {
  const dateCell = ws[XLSX.utils.encode_cell({ r, c: 1 })];
  dateCell.z = 'yyyy/mm/dd';
  for (const c of [6, 7, 8]) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    if (cell) cell.z = '#,##0';
  }
}
ws['!cols'] = [{ wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 8 }, { wch: 22 }, { wch: 6 }, { wch: 8 }, { wch: 10 }, { wch: 10 }];
const readme = XLSX.utils.aoa_to_sheet([
  ['霧山茶事 Misty Hill Tea — 完全虛構的合成示範資料 / Fully synthetic demo data'],
  ['所有公司、品項、訂單與金額都由 samples/generate-samples.mjs 以固定亂數種子產生。'],
  ['Negative amounts (訂單編號 ending in -R) are returns.'],
]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, '訂單明細');
XLSX.utils.book_append_sheet(wb, readme, '說明');
const xlsxBytes = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true });
writeFileSync(join(publicDir, 'demo-sales.xlsx'), xlsxBytes);

/* ----------------------------------------- missing-columns messy CSV -- */

const fmtDate = (ms, kind) => {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  if (kind === 0) return toYmd(ms);
  if (kind === 1) return `${y}/${m}/${day}`;
  if (kind === 2) return `${y - 1911}/${String(m).padStart(2, '0')}/${String(day).padStart(2, '0')}`; // 民國
  return `${y}年${m}月${day}日`;
};
const fmtAmount = (n, kind) => {
  const s = Math.abs(n).toLocaleString('en-US');
  if (n < 0) return kind === 0 ? `(${s})` : `-NT$${s}`;
  if (kind === 0) return `NT$${s}`;
  if (kind === 1) return String(n);
  return `${s} 元`;
};
const esc = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

const csv = [['日期', '金額', '品項', '備註']];
for (let ms = Date.UTC(2026, 5, 1); ms <= Date.UTC(2026, 10, 30); ms += DAY) {
  const n = Math.round((2 + rand() * 4) * seasonFactor(new Date(ms)));
  for (let i = 0; i < n; i++) {
    const p = weighted(PRODUCTS);
    const qty = 1 + (rand() < 0.2 ? 1 : 0);
    const amount = rand() < 0.02 ? -p.price * qty : p.price * qty;
    csv.push([fmtDate(ms, Math.floor(rand() * 4)), fmtAmount(amount, Math.floor(rand() * 3)), p.name, amount < 0 ? '退貨' : '']);
  }
}
// A few deliberately unreadable rows so the import summary has something to report.
csv.splice(25, 0, ['待確認', 'NT$680', '高山烏龍 150g', '日期未填寫']);
csv.splice(80, 0, ['2026/07/15', '', '蜜香紅茶 100g', '金額空白']);
csv.splice(140, 0, ['2026/02/30', '520', '蜜香紅茶 100g', '不存在的日期']);
const csvText = '﻿' + csv.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
writeFileSync(join(publicDir, 'demo-missing-columns.csv'), csvText, 'utf8');

console.log(`demo-sales.xlsx: ${rows.length - 1} lines, ${orderNo - 1} orders`);
console.log(`demo-missing-columns.csv: ${csv.length - 1} lines`);
