import { detectSlashOrder, parseDate } from './normalize/date';
import { parseAmount } from './normalize/money';
import type { CellValue, DateRange, MappingConfig, RawTable, SaleRecord } from './types';

export interface BuildOptions {
  timeZone: string;
  date1904?: boolean;
}

export interface BuildStats {
  totalRows: number;
  usedRows: number;
  /** Rows dropped because the date was blank or unreadable. */
  invalidDate: number;
  /** Rows dropped because the amount was blank or not a number. */
  invalidAmount: number;
  /** Rows kept but whose quantity could not be read (quantity = null). */
  invalidQuantity: number;
  /** Rows kept but whose cost could not be read (excluded from gross profit). */
  missingCost: number;
  /** Rows with a negative amount (returns / refunds). */
  returnRows: number;
  /** Example row numbers (1-based, excluding the header) of dropped rows. */
  droppedExamples: number[];
}

export interface BuildResult {
  records: SaleRecord[];
  stats: BuildStats;
  range: DateRange | null;
}

const text = (v: CellValue | undefined): string => {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\s+/g, ' ').trim();
};

/**
 * Turns raw rows into normalised sale records.
 *
 * Sign convention for returns: a negative amount marks a return/refund. Its
 * quantity and cost are forced to the same sign (a "+2" quantity on a −500 row
 * becomes −2), so net quantity and gross profit stay consistent whichever way
 * the source system wrote them.
 */
export function buildRecords(table: RawTable, config: MappingConfig, opts: BuildOptions): BuildResult {
  const { mapping, costMode } = config;
  const cell = (row: CellValue[], col: number | null) => (col === null ? null : (row[col] ?? null));

  const dateSamples = mapping.date === null ? [] : table.rows.slice(0, 500).map((r) => cell(r, mapping.date));
  const dateOpts = {
    timeZone: opts.timeZone,
    slashOrder: detectSlashOrder(dateSamples),
    date1904: opts.date1904 ?? false,
  };

  const stats: BuildStats = {
    totalRows: table.rows.length,
    usedRows: 0,
    invalidDate: 0,
    invalidAmount: 0,
    invalidQuantity: 0,
    missingCost: 0,
    returnRows: 0,
    droppedExamples: [],
  };
  const records: SaleRecord[] = [];
  let start: string | null = null;
  let end: string | null = null;

  table.rows.forEach((row, index) => {
    const drop = () => {
      if (stats.droppedExamples.length < 5) stats.droppedExamples.push(index + 1);
    };
    const date = mapping.date === null ? null : parseDate(cell(row, mapping.date), dateOpts);
    if (!date) {
      stats.invalidDate++;
      drop();
      return;
    }

    const rawQty = mapping.quantity === null ? null : parseAmount(cell(row, mapping.quantity));
    if (mapping.quantity !== null && rawQty === null) stats.invalidQuantity++;

    let amount: number | null;
    if (mapping.amount !== null) {
      amount = parseAmount(cell(row, mapping.amount));
    } else {
      const price = mapping.unitPrice === null ? null : parseAmount(cell(row, mapping.unitPrice));
      amount = price === null || rawQty === null ? null : price * rawQty;
    }
    if (amount === null) {
      stats.invalidAmount++;
      drop();
      return;
    }

    const sign = amount < 0 ? -1 : 1;
    if (sign < 0) stats.returnRows++;
    const quantity = rawQty === null ? null : sign * Math.abs(rawQty);

    let cost: number | null = null;
    if (mapping.cost !== null) {
      const rawCost = parseAmount(cell(row, mapping.cost));
      if (rawCost !== null && costMode === 'total') cost = sign * Math.abs(rawCost);
      else if (rawCost !== null && costMode === 'unit' && quantity !== null) cost = Math.abs(rawCost) * quantity;
      if (cost === null) stats.missingCost++;
    }

    const orderText = text(cell(row, mapping.orderId));
    records.push({
      date,
      amount,
      quantity,
      item: text(cell(row, mapping.item)),
      channel: text(cell(row, mapping.channel)),
      region: text(cell(row, mapping.region)),
      cost,
      orderId: orderText === '' ? null : orderText,
    });
    stats.usedRows++;
    if (start === null || date < start) start = date;
    if (end === null || date > end) end = date;
  });

  return { records, stats, range: start && end ? { start, end } : null };
}
