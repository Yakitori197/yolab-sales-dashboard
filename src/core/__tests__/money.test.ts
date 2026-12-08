import { describe, expect, it } from 'vitest';
import { parseAmount, round2 } from '../normalize/money';

describe('parseAmount', () => {
  it('passes finite numbers through', () => {
    expect(parseAmount(1200)).toBe(1200);
    expect(parseAmount(-35.5)).toBe(-35.5);
    expect(parseAmount(0)).toBe(0);
    expect(parseAmount(Number.NaN)).toBeNull();
    expect(parseAmount(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('strips thousands separators', () => {
    expect(parseAmount('1,234')).toBe(1234);
    expect(parseAmount('1,234,567.89')).toBe(1234567.89);
    expect(parseAmount('1\uFF0C234')).toBe(1234); // full-width comma
    expect(parseAmount('1 234 567')).toBe(1234567);
    expect(parseAmount("1'234")).toBe(1234); // Swiss
    expect(parseAmount('1\u00A0234')).toBe(1234); // NBSP
  });

  it('strips currency symbols and codes', () => {
    expect(parseAmount('NT$1,200')).toBe(1200);
    expect(parseAmount('$ 99.90')).toBe(99.9);
    expect(parseAmount('US$12')).toBe(12);
    expect(parseAmount('¥3,000')).toBe(3000);
    expect(parseAmount('￥3000')).toBe(3000);
    expect(parseAmount('€15')).toBe(15);
    expect(parseAmount('£7.5')).toBe(7.5);
    expect(parseAmount('TWD 2,500')).toBe(2500);
    expect(parseAmount('2,500 元')).toBe(2500);
    expect(parseAmount('新台幣 2500 元')).toBe(2500);
    expect(parseAmount('1500円')).toBe(1500);
    expect(parseAmount('usd 10')).toBe(10);
  });

  it('understands negative / refund notations', () => {
    expect(parseAmount('-1,200')).toBe(-1200);
    expect(parseAmount('\u22121200')).toBe(-1200); // Unicode minus
    expect(parseAmount('1200-')).toBe(-1200);
    expect(parseAmount('(1,200)')).toBe(-1200);
    expect(parseAmount('(NT$1,200)')).toBe(-1200);
    expect(parseAmount('-NT$1,200')).toBe(-1200);
    expect(parseAmount('NT$-1,200')).toBe(-1200);
    expect(parseAmount('+300')).toBe(300);
  });

  it('handles full-width digits and decimals', () => {
    expect(parseAmount('１\uFF0C２３４')).toBe(1234);
    expect(parseAmount('.5')).toBe(0.5);
    expect(parseAmount('0.10')).toBe(0.1);
  });

  it('reads European decimal commas', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('€ 1.234.567,8')).toBe(1234567.8);
  });

  it('returns null for blanks and non-numbers', () => {
    for (const v of [null, undefined, '', '  ', '-', '()', 'NT$', 'abc', '12abc', '1,23,4', '1.2.3', true, {}, '--5']) {
      expect(parseAmount(v)).toBeNull();
    }
  });
});

describe('round2', () => {
  it('rounds half up on decimal boundaries', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(-2.344)).toBe(-2.34);
  });
});
