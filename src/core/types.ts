import type { CivilDate } from './date/civil';

export type { CivilDate };

/** A single cell after parsing. Excel date cells are already ISO strings. */
export type CellValue = string | number | boolean | null;

export interface RawTable {
  sheetName: string;
  headers: string[];
  rows: CellValue[][];
}

export interface ParsedFile {
  fileName: string;
  format: 'csv' | 'xlsx';
  sheets: RawTable[];
  /** Text encoding actually used for CSV (utf-8, utf-16le, big5…). */
  encoding?: string;
}

export const FIELD_KEYS = [
  'date',
  'amount',
  'unitPrice',
  'quantity',
  'item',
  'channel',
  'region',
  'cost',
  'orderId',
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

/** Field → column index in the table (null = not mapped). */
export type Mapping = Record<FieldKey, number | null>;

export type CostMode = 'total' | 'unit';

export interface MappingConfig {
  mapping: Mapping;
  costMode: CostMode;
}

/** One normalised sales line. Text dimensions use '' for "not filled in". */
export interface SaleRecord {
  date: CivilDate;
  amount: number;
  quantity: number | null;
  item: string;
  channel: string;
  region: string;
  /** Total cost of the line (signed like `amount`), null when unknown. */
  cost: number | null;
  orderId: string | null;
}

export interface DateRange {
  start: CivilDate;
  end: CivilDate;
}

export type Dimension = 'item' | 'channel' | 'region';

export interface RecordFilter {
  range: DateRange;
  /** null = no restriction. Values are record keys ('' = blank). */
  channels: string[] | null;
  regions: string[] | null;
  items: string[] | null;
}

export type Granularity = 'day' | 'week' | 'month';
export type CompareMode = 'previous' | 'yoy' | 'none';
