import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { excelSerialToCivil } from '../normalize/date';
import type { CellValue, ParsedFile, RawTable } from '../types';

/** Upper bounds that keep the tab responsive and avoid zip-bomb style input. */
export const LIMITS = {
  maxFileBytes: 20 * 1024 * 1024,
  maxRows: 200_000,
  maxColumns: 200,
  maxSheets: 32,
} as const;

export type ParseErrorCode = 'empty' | 'tooLarge' | 'unsupported' | 'corrupt' | 'tooManyRows' | 'noHeader';

export class ParseError extends Error {
  constructor(
    public readonly code: ParseErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ParseError';
  }
}

export function detectFormat(fileName: string): 'csv' | 'xlsx' | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) return 'csv';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  return null;
}

/* ------------------------------------------------------------------ text -- */

/**
 * Decodes CSV bytes: honours UTF-8/UTF-16 BOMs, otherwise tries strict UTF-8
 * and falls back to Big5 (common for Taiwanese Excel "CSV" exports).
 */
export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('big5').decode(bytes), encoding: 'big5' };
  }
}

/* ----------------------------------------------------------- tabulation -- */

const isBlank = (v: CellValue) => v === null || (typeof v === 'string' && v.trim() === '');

/**
 * Turns a grid into headers + rows: the header is the first row (within the
 * first 20) that has at least two filled cells; blank rows are dropped;
 * blank / duplicate header names get stable placeholders.
 */
export function tabulate(sheetName: string, grid: CellValue[][]): RawTable | null {
  const headerIndex = grid.slice(0, 20).findIndex((row) => row.filter((c) => !isBlank(c)).length >= 2);
  if (headerIndex < 0) return null;

  const headerRow = grid[headerIndex]!;
  let width = headerRow.length;
  for (const row of grid) width = Math.max(width, row.length);
  width = Math.min(width, LIMITS.maxColumns);
  while (width > 0 && isBlank(headerRow[width - 1] ?? null) && grid.every((r) => isBlank(r[width - 1] ?? null))) {
    width--;
  }

  const seen = new Map<string, number>();
  const headers: string[] = [];
  for (let c = 0; c < width; c++) {
    const raw = headerRow[c];
    let name = isBlank(raw ?? null) ? `#${c + 1}` : String(raw).replace(/\s+/g, ' ').trim();
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    if (count > 0) name = `${name} (${count + 1})`;
    headers.push(name);
  }

  const rows: CellValue[][] = [];
  for (let r = headerIndex + 1; r < grid.length; r++) {
    const src = grid[r]!;
    const row: CellValue[] = [];
    for (let c = 0; c < width; c++) row.push(src[c] ?? null);
    if (row.every(isBlank)) continue;
    rows.push(row);
    if (rows.length > LIMITS.maxRows) {
      throw new ParseError('tooManyRows', `More than ${LIMITS.maxRows} rows in "${sheetName}".`);
    }
  }
  return { sheetName, headers, rows };
}

/* ------------------------------------------------------------------ CSV -- */

export function parseCsvText(text: string, fileName = 'data.csv'): ParsedFile {
  const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimiter: '', // auto-detect , ; \t |
  });
  const grid: CellValue[][] = result.data.map((row) => row.map((v) => (v === '' ? null : v)));
  const table = tabulate('CSV', grid);
  if (!table) throw new ParseError(grid.length === 0 ? 'empty' : 'noHeader', 'No header row found.');
  return { fileName, format: 'csv', sheets: [table] };
}

/* ----------------------------------------------------------------- XLSX -- */

interface DenseCell {
  t: string;
  v?: unknown;
  z?: string | number;
  w?: string;
}

function cellToValue(cell: DenseCell | undefined, date1904: boolean): CellValue {
  if (!cell || cell.v === undefined || cell.v === null) return null;
  switch (cell.t) {
    case 'n': {
      const n = cell.v as number;
      if (cell.z !== undefined && XLSX.SSF.is_date(cell.z)) return excelSerialToCivil(n, date1904) ?? n;
      return n;
    }
    case 'd': {
      const d = cell.v as Date;
      // SheetJS builds date cells from local wall-clock parts.
      const y = d.getFullYear();
      return Number.isFinite(y)
        ? `${y}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : null;
    }
    case 'b':
      return cell.v as boolean;
    case 'e':
      return null; // #N/A, #DIV/0! … are treated as blank
    default:
      return String(cell.v);
  }
}

export function parseXlsxBuffer(data: ArrayBuffer | Uint8Array, fileName = 'data.xlsx'): ParsedFile {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(data, {
      type: 'array',
      dense: true,
      cellNF: true,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      sheetRows: LIMITS.maxRows + 50,
    });
  } catch (err) {
    throw new ParseError('corrupt', `Cannot read workbook: ${(err as Error).message}`);
  }
  const date1904 = Boolean(wb.Workbook?.WBProps?.date1904);
  const sheets: RawTable[] = [];
  for (const name of wb.SheetNames.slice(0, LIMITS.maxSheets)) {
    const ws = wb.Sheets[name] as unknown as { '!data'?: (DenseCell | undefined)[][] };
    const data = ws['!data'] ?? [];
    const grid: CellValue[][] = [];
    for (const row of data) grid.push(row ? Array.from(row, (c) => cellToValue(c, date1904)) : []);
    const table = tabulate(name, grid);
    if (table && table.rows.length > 0) sheets.push(table);
  }
  if (sheets.length === 0) throw new ParseError('empty', 'Workbook has no sheet with a header and data rows.');
  return { fileName, format: 'xlsx', sheets };
}

/** Entry point used by the UI: validates size / type, then parses. */
export function parseFileBytes(fileName: string, bytes: Uint8Array): ParsedFile {
  if (bytes.byteLength === 0) throw new ParseError('empty', 'File is empty.');
  if (bytes.byteLength > LIMITS.maxFileBytes) throw new ParseError('tooLarge', 'File exceeds 20 MB.');
  const format = detectFormat(fileName);
  if (format === 'csv') {
    const { text, encoding } = decodeText(bytes);
    return { ...parseCsvText(text, fileName), encoding };
  }
  if (format === 'xlsx') {
    // XLSX files are ZIP containers: "PK" magic bytes.
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new ParseError('corrupt', 'Not a valid .xlsx file.');
    return parseXlsxBuffer(bytes, fileName);
  }
  throw new ParseError('unsupported', 'Only .csv and .xlsx are supported.');
}
