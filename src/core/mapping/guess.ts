import { parseAmount } from '../normalize/money';
import { parseDate } from '../normalize/date';
import { type CellValue, type CostMode, FIELD_KEYS, type FieldKey, type Mapping, type MappingConfig, type RawTable } from '../types';

/**
 * Header synonyms (normalised: lower-case, no spaces / _ / - / .).
 * Exact matches score higher than "contains" matches.
 */
const SYNONYMS: Record<FieldKey, string[]> = {
  date: ['日期', '訂單日期', '交易日期', '銷售日期', '下單日期', '出貨日期', '成交日期', '時間', '交易時間', 'date', 'orderdate', 'transactiondate', 'invoicedate', 'saledate', 'createdat', 'timestamp', 'datetime'],
  amount: ['金額', '銷售額', '銷售金額', '營收', '營業額', '總金額', '總額', '小計', '實收', '實收金額', '收入', '含稅金額', '未稅金額', 'amount', 'revenue', 'sales', 'total', 'subtotal', 'netsales', 'linetotal', 'totalamount', 'grosssales'],
  unitPrice: ['單價', '售價', '價格', '定價', 'unitprice', 'price', 'sellingprice'],
  quantity: ['數量', '件數', '銷量', '銷售數量', '個數', 'qty', 'quantity', 'units', 'unitssold', 'pcs'],
  item: ['品項', '品名', '商品', '商品名稱', '產品', '產品名稱', '品號', '料號', '貨號', 'item', 'product', 'productname', 'itemname', 'sku', 'description'],
  channel: ['通路', '銷售通路', '平台', '銷售平台', '渠道', '管道', '來源', 'channel', 'saleschannel', 'platform', 'source', 'marketplace'],
  region: ['地區', '區域', '縣市', '城市', '門市', '分店', '據點', 'region', 'area', 'city', 'state', 'country', 'store', 'branch', 'location'],
  cost: ['成本', '總成本', '銷貨成本', '進貨成本', '商品成本', '單位成本', '成本單價', 'cost', 'cogs', 'unitcost', 'totalcost', 'costofgoods'],
  orderId: ['訂單編號', '訂單號碼', '訂單號', '單號', '訂單id', '發票號碼', '交易編號', 'orderid', 'orderno', 'ordernumber', 'order', 'invoiceno', 'invoicenumber', 'transactionid', 'receiptno'],
};

/** Header fragments that must NOT be read as the given field. */
const NEGATIVE: Partial<Record<FieldKey, string[]>> = {
  amount: ['單價', '售價', 'price', '成本', 'cost', '數量', 'qty', '稅額', 'tax', '折扣', 'discount', '運費', 'shipping'],
  quantity: ['金額', 'amount'],
  item: ['編號', 'id', '數量', 'qty', '價', 'price', '類別', 'category'],
  channel: [],
  date: ['到期', 'due'],
};

export function normaliseHeader(h: string): string {
  return h.toLowerCase().replace(/[\s_\-./()（）:：]/g, '');
}

function headerScore(field: FieldKey, header: string): number {
  const h = normaliseHeader(header);
  if (h === '') return 0;
  if ((NEGATIVE[field] ?? []).some((n) => h.includes(n)) && !SYNONYMS[field].includes(h)) return 0;
  if (SYNONYMS[field].includes(h)) return 3;
  if (SYNONYMS[field].some((s) => s.length >= 2 && h.includes(s))) return 2;
  return 0;
}

const SAMPLE = 200;

function sampleColumn(table: RawTable, col: number): CellValue[] {
  const out: CellValue[] = [];
  for (const row of table.rows) {
    const v = row[col] ?? null;
    if (v === null || (typeof v === 'string' && v.trim() === '')) continue;
    out.push(v);
    if (out.length >= SAMPLE) break;
  }
  return out;
}

function ratio(values: CellValue[], ok: (v: CellValue) => boolean): number {
  if (values.length === 0) return 0;
  return values.filter(ok).length / values.length;
}

const isDateLike = (v: CellValue) => parseDate(v, { timeZone: 'UTC' }) !== null;
const isNumeric = (v: CellValue) => parseAmount(v) !== null;

/** Content check a candidate column must pass to be auto-mapped to a field. */
function contentOk(field: FieldKey, values: CellValue[]): boolean {
  if (values.length === 0) return false;
  switch (field) {
    case 'date':
      return ratio(values, isDateLike) >= 0.6;
    case 'amount':
    case 'unitPrice':
    case 'quantity':
    case 'cost':
      return ratio(values, isNumeric) >= 0.6;
    default:
      return true;
  }
}

export function emptyMapping(): Mapping {
  return Object.fromEntries(FIELD_KEYS.map((k) => [k, null])) as Mapping;
}

export function guessCostMode(header: string | undefined): CostMode {
  if (!header) return 'total';
  const h = normaliseHeader(header);
  return /單位|單價|每件|unit|per/.test(h) ? 'unit' : 'total';
}

/**
 * Guesses which column holds which field. Each column is used at most once;
 * the best (score, field priority) pairs are assigned first. If no header looks
 * like a date, a column of mostly date-like **text** is used as a fallback.
 */
export function guessMapping(table: RawTable): MappingConfig {
  const samples = table.headers.map((_, c) => sampleColumn(table, c));
  const candidates: { field: FieldKey; col: number; score: number; priority: number }[] = [];
  FIELD_KEYS.forEach((field, priority) => {
    table.headers.forEach((header, col) => {
      const score = headerScore(field, header);
      if (score > 0 && contentOk(field, samples[col]!)) candidates.push({ field, col, score, priority });
    });
  });
  candidates.sort((a, b) => b.score - a.score || a.priority - b.priority || a.col - b.col);

  const mapping = emptyMapping();
  const usedCols = new Set<number>();
  for (const c of candidates) {
    if (mapping[c.field] !== null || usedCols.has(c.col)) continue;
    mapping[c.field] = c.col;
    usedCols.add(c.col);
  }

  if (mapping.date === null) {
    const col = samples.findIndex(
      (vals, i) => !usedCols.has(i) && vals.length > 0 && vals.every((v) => typeof v === 'string') && ratio(vals, isDateLike) >= 0.8,
    );
    if (col >= 0) mapping.date = col;
  }

  const costMode = guessCostMode(mapping.cost === null ? undefined : table.headers[mapping.cost]);
  return { mapping, costMode };
}

/* ------------------------------------------------------------ features -- */

export type FeatureKey = 'grossProfit' | 'quantity' | 'itemRanking' | 'channel' | 'region' | 'distinctOrders';

export interface FeatureStatus {
  enabled: boolean;
  /** Fields that would enable the feature when mapped. */
  needs: FieldKey[];
}

export interface Availability {
  /** Date and an amount source (amount, or quantity × unit price) are required. */
  canReport: boolean;
  missingRequired: FieldKey[];
  amountSource: 'amount' | 'quantityTimesPrice' | null;
  features: Record<FeatureKey, FeatureStatus>;
}

export function availability({ mapping, costMode }: MappingConfig): Availability {
  const has = (k: FieldKey) => mapping[k] !== null;
  const amountSource = has('amount') ? 'amount' : has('quantity') && has('unitPrice') ? 'quantityTimesPrice' : null;
  const missingRequired: FieldKey[] = [];
  if (!has('date')) missingRequired.push('date');
  if (!amountSource) missingRequired.push('amount');

  const costReady = has('cost') && (costMode === 'total' || has('quantity'));
  return {
    canReport: missingRequired.length === 0,
    missingRequired,
    amountSource,
    features: {
      grossProfit: { enabled: costReady, needs: has('cost') ? ['quantity'] : ['cost'] },
      quantity: { enabled: has('quantity'), needs: ['quantity'] },
      itemRanking: { enabled: has('item'), needs: ['item'] },
      channel: { enabled: has('channel'), needs: ['channel'] },
      region: { enabled: has('region'), needs: ['region'] },
      distinctOrders: { enabled: has('orderId'), needs: ['orderId'] },
    },
  };
}
