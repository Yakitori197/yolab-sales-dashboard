import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { availability, emptyMapping, guessCostMode, guessMapping, normaliseHeader } from '../mapping/guess';
import {
  decodeText,
  detectFormat,
  LIMITS,
  ParseError,
  parseCsvText,
  parseFileBytes,
  parseXlsxBuffer,
  tabulate,
} from '../parse/parseFile';
import type { RawTable } from '../types';

const enc = (s: string) => new TextEncoder().encode(s);

function xlsxBytes(build: (wb: XLSX.WorkBook) => void, opts: XLSX.WritingOptions = {}): Uint8Array {
  const wb = XLSX.utils.book_new();
  build(wb);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', ...opts }) as ArrayBuffer);
}

function expectParseError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(ParseError);
    expect((err as ParseError).code).toBe(code);
    return;
  }
  throw new Error('expected ParseError');
}

describe('decodeText', () => {
  it('honours BOMs', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...enc('日期')]))).toEqual({ text: '日期', encoding: 'utf-8' });
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toEqual({ text: 'A', encoding: 'utf-16le' });
    expect(decodeText(new Uint8Array([0xfe, 0xff, 0x00, 0x41]))).toEqual({ text: 'A', encoding: 'utf-16be' });
  });

  it('falls back to Big5 for invalid UTF-8', () => {
    // "日期" in Big5 = A4 E9 B4 C1
    const result = decodeText(new Uint8Array([0xa4, 0xe9, 0xb4, 0xc1]));
    expect(result).toEqual({ text: '日期', encoding: 'big5' });
  });
});

describe('tabulate', () => {
  it('skips title rows, blank rows and names blank/duplicate headers', () => {
    const t = tabulate('S', [
      ['月報表', null],
      [],
      ['日期', '金額', null, '金額', null],
      ['2026-01-01', 100, 'x', 5, null],
      [null, '  ', null],
      ['2026-01-02', 200],
    ])!;
    expect(t.headers).toEqual(['日期', '金額', '#3', '金額 (2)']);
    expect(t.rows).toEqual([
      ['2026-01-01', 100, 'x', 5],
      ['2026-01-02', 200, null, null],
    ]);
  });

  it('returns null without a header-like row', () => {
    expect(tabulate('S', [['only one'], [null]])).toBeNull();
  });
});

describe('parseCsvText', () => {
  it('auto-detects delimiters and strips BOM', () => {
    const f = parseCsvText('\uFEFF日期;金額\n2026-01-01;"1,200"\n\n', 'a.csv');
    expect(f.format).toBe('csv');
    expect(f.sheets[0]!.headers).toEqual(['日期', '金額']);
    expect(f.sheets[0]!.rows).toEqual([['2026-01-01', '1,200']]);
  });

  it('handles quoted newlines and tabs', () => {
    const f = parseCsvText('date\titem\n2026-01-01\t"A\nB"\n');
    expect(f.sheets[0]!.rows[0]).toEqual(['2026-01-01', 'A\nB']);
  });

  it('rejects empty or headerless text', () => {
    expectParseError(() => parseCsvText(''), 'empty');
    expectParseError(() => parseCsvText('just-one-column\nx\n'), 'noHeader');
  });
});

describe('parseXlsxBuffer', () => {
  it('reads date-formatted cells as civil dates and keeps numbers', () => {
    const bytes = xlsxBytes((wb) => {
      const ws = XLSX.utils.aoa_to_sheet([
        ['日期', '金額', '品項', '錯誤', '旗標'],
        [46364, 1200, 'A', null, true],
      ]);
      ws['A2']!.z = 'yyyy/mm/dd';
      ws['D2'] = { t: 'e', v: 7 };
      XLSX.utils.book_append_sheet(wb, ws, '銷售');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['只有標題', 'x']]), '空表');
    });
    const f = parseXlsxBuffer(bytes, 'a.xlsx');
    expect(f.sheets).toHaveLength(1);
    expect(f.sheets[0]!.sheetName).toBe('銷售');
    expect(f.sheets[0]!.rows[0]).toEqual(['2026-12-08', 1200, 'A', null, true]);
  });

  it('supports the 1904 date system', () => {
    const bytes = xlsxBytes((wb) => {
      const ws = XLSX.utils.aoa_to_sheet([['date', 'amount'], [44902, 1]]);
      ws['A2']!.z = 'yyyy-mm-dd';
      XLSX.utils.book_append_sheet(wb, ws, 'S');
      wb.Workbook = { WBProps: { date1904: true } };
    });
    expect(parseXlsxBuffer(bytes).sheets[0]!.rows[0]![0]).toBe('2026-12-08');
  });

  it('reads cellDates workbooks written with Date objects', () => {
    const bytes = xlsxBytes((wb) => {
      const ws = XLSX.utils.aoa_to_sheet([['date', 'amount'], [new Date(2026, 11, 8), 1]], { cellDates: true });
      XLSX.utils.book_append_sheet(wb, ws, 'S');
    });
    expect(parseXlsxBuffer(bytes).sheets[0]!.rows[0]![0]).toBe('2026-12-08');
  });

  it('rejects corrupt and empty workbooks', () => {
    expectParseError(() => parseXlsxBuffer(new Uint8Array([0x50, 0x4b, 1, 2, 3])), 'corrupt');
    const empty = xlsxBytes((wb) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['x']]), 'S'));
    expectParseError(() => parseXlsxBuffer(empty), 'empty');
  });
});

describe('parseFileBytes', () => {
  it('validates type, size and magic bytes', () => {
    expect(detectFormat('A.CSV')).toBe('csv');
    expect(detectFormat('a.txt')).toBe('csv');
    expect(detectFormat('a.xlsx')).toBe('xlsx');
    expect(detectFormat('a.xls')).toBeNull();
    expectParseError(() => parseFileBytes('a.csv', new Uint8Array()), 'empty');
    expectParseError(() => parseFileBytes('a.pdf', enc('x')), 'unsupported');
    expectParseError(() => parseFileBytes('a.xlsx', enc('date,amount')), 'corrupt');
    expectParseError(() => parseFileBytes('a.csv', new Uint8Array(LIMITS.maxFileBytes + 1)), 'tooLarge');
  });

  it('parses CSV bytes and reports the encoding', () => {
    const f = parseFileBytes('a.csv', enc('date,amount\n2026-01-01,5\n'));
    expect(f.encoding).toBe('utf-8');
    expect(f.sheets[0]!.rows).toHaveLength(1);
  });

  it('parses XLSX bytes', () => {
    const bytes = xlsxBytes((wb) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['a', 'b'], [1, 2]]), 'S'));
    expect(parseFileBytes('a.xlsx', bytes).format).toBe('xlsx');
  });

  it('refuses too many rows instead of silently truncating', () => {
    const grid = [['a', 'b'], ...Array.from({ length: LIMITS.maxRows + 1 }, () => ['1', '2'])];
    expectParseError(() => tabulate('S', grid), 'tooManyRows');
  });
});

/* -------------------------------------------------------------- mapping -- */

const table = (headers: string[], rows: (string | number | null)[][]): RawTable => ({ sheetName: 'S', headers, rows });

describe('guessMapping', () => {
  it('maps Chinese headers', () => {
    const t = table(
      ['訂單編號', '訂單日期', '通路', '地區', '品項', '數量', '單價', '銷售金額', '成本'],
      [['SO-1', '2026/01/02', '官網', '北部', '茶', 2, 100, 'NT$200', 120]],
    );
    const { mapping, costMode } = guessMapping(t);
    expect(mapping).toEqual({ orderId: 0, date: 1, channel: 2, region: 3, item: 4, quantity: 5, unitPrice: 6, amount: 7, cost: 8 });
    expect(costMode).toBe('total');
  });

  it('maps English headers with spacing / casing variants', () => {
    const t = table(
      ['Order Date', 'Order ID', 'Product Name', 'Sales Channel', 'Qty', 'Unit Cost', 'Net Sales', 'City'],
      [['2026-01-02', 'A1', 'Tea', 'Web', 3, 40, 300, 'Taipei']],
    );
    const { mapping, costMode } = guessMapping(t);
    expect(mapping.date).toBe(0);
    expect(mapping.orderId).toBe(1);
    expect(mapping.item).toBe(2);
    expect(mapping.channel).toBe(3);
    expect(mapping.quantity).toBe(4);
    expect(mapping.cost).toBe(5);
    expect(mapping.amount).toBe(6);
    expect(mapping.region).toBe(7);
    expect(costMode).toBe('unit');
  });

  it('does not treat unit price or non-numeric columns as amount', () => {
    const t = table(['日期', '單價', '金額備註'], [['2026-01-01', 100, '已付款']]);
    const { mapping } = guessMapping(t);
    expect(mapping.amount).toBeNull();
    expect(mapping.unitPrice).toBe(1);
  });

  it('falls back to a date-like text column when no header matches', () => {
    const t = table(['when', 'value'], [['2026-01-01', 1], ['2026-01-02', 2]]);
    expect(guessMapping(t).mapping.date).toBe(0);
    const numericOnly = table(['when', 'value'], [[46000, 1]]);
    expect(guessMapping(numericOnly).mapping.date).toBeNull();
  });

  it('rejects a date header whose content is not dates', () => {
    const t = table(['日期', '金額'], [['soon', 1], ['later', 2]]);
    expect(guessMapping(t).mapping.date).toBeNull();
  });

  it('normalises headers and guesses cost mode', () => {
    expect(normaliseHeader(' Order_Date (UTC) ')).toBe('orderdateutc');
    expect(normaliseHeader('')).toBe('');
    expect(guessCostMode(undefined)).toBe('total');
    expect(guessCostMode('單位成本')).toBe('unit');
    expect(guessCostMode('Cost per item')).toBe('unit');
    expect(guessCostMode('總成本')).toBe('total');
    const t = table(['', '日期'], [['x', '2026-01-01']]);
    expect(guessMapping(t).mapping.date).toBe(1);
  });
});

describe('availability', () => {
  it('requires date and an amount source', () => {
    const a = availability({ mapping: emptyMapping(), costMode: 'total' });
    expect(a.canReport).toBe(false);
    expect(a.missingRequired).toEqual(['date', 'amount']);
    expect(a.amountSource).toBeNull();
    expect(a.features.grossProfit).toEqual({ enabled: false, needs: ['cost'] });
  });

  it('accepts quantity × unit price as the amount source', () => {
    const m = { ...emptyMapping(), date: 0, quantity: 1, unitPrice: 2 };
    const a = availability({ mapping: m, costMode: 'total' });
    expect(a.canReport).toBe(true);
    expect(a.amountSource).toBe('quantityTimesPrice');
  });

  it('needs quantity for per-unit cost', () => {
    const m = { ...emptyMapping(), date: 0, amount: 1, cost: 2 };
    expect(availability({ mapping: m, costMode: 'unit' }).features.grossProfit).toEqual({ enabled: false, needs: ['quantity'] });
    expect(availability({ mapping: m, costMode: 'total' }).features.grossProfit.enabled).toBe(true);
    const full = { ...m, item: 3, channel: 4, region: 5, orderId: 6, quantity: 7 };
    const f = availability({ mapping: full, costMode: 'unit' }).features;
    expect(Object.values(f).every((x) => x.enabled)).toBe(true);
    expect(availability({ mapping: full, costMode: 'unit' }).amountSource).toBe('amount');
  });
});
