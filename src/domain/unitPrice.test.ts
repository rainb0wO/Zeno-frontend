import { describe, expect, it } from 'vitest';
import {
  UNIT_PRICE_MESSAGE,
  formatUnitPrice,
  parseUnitPrice,
  unitPriceError,
  unitPriceForCreate,
  unitPricePatch,
} from './unitPrice';

describe('unitPrice', () => {
  it('accepts numbers and numeric strings inside the backend range', () => {
    expect(parseUnitPrice(1.5)).toMatchObject({ value: 1.5, cents: 150 });
    expect(parseUnitPrice('1.50')).toMatchObject({ value: 1.5, cents: 150 });
    expect(parseUnitPrice(' 0.80 ')).toMatchObject({ value: 0.8, cents: 80 });
    expect(parseUnitPrice(0)).toMatchObject({ value: 0, cents: 0 });
    expect(parseUnitPrice('0.00')).toMatchObject({ value: 0, cents: 0 });
    expect(parseUnitPrice(99999999.99)).toMatchObject({ value: 99999999.99, cents: 9_999_999_999 });
    expect(parseUnitPrice('99999999.99')?.value).toBe(99999999.99);
    expect(parseUnitPrice('01.50')).toMatchObject({ value: 1.5, cents: 150 });
  });

  it('rejects values the backend would answer with 400', () => {
    const rejected = [-1, 1.234, 1.005, 100000000, '', '1.234', '1.230', '-1', '100000000', 'abc', '1.', '.5', null, undefined];
    for (const value of rejected) {
      expect(parseUnitPrice(value)).toBeNull();
    }
    expect(unitPriceError('1.234')).toBe(UNIT_PRICE_MESSAGE);
    expect(unitPriceError(-1)).toBe(UNIT_PRICE_MESSAGE);
    expect(unitPriceError('100000000')).toBe(UNIT_PRICE_MESSAGE);
    expect(unitPriceError('')).toBeNull();
    expect(unitPriceError(undefined)).toBeNull();
  });

  it('formats the API number with two decimal places', () => {
    expect(formatUnitPrice(1.5)).toBe('1.50');
    expect(formatUnitPrice(3.8)).toBe('3.80');
    expect(formatUnitPrice(0)).toBe('0.00');
    expect(formatUnitPrice(undefined)).toBe('0.00');
    expect(formatUnitPrice('1.50')).toBe('1.50');
    expect(formatUnitPrice(99999999.99)).toBe('99999999.99');
  });

  it('omits an unchanged or blank price on update and sends a changed price', () => {
    expect(unitPricePatch(1.5, '1.50')).toBeUndefined();
    expect(unitPricePatch(1.5, '1.5')).toBeUndefined();
    expect(unitPricePatch(3.8, '')).toBeUndefined();
    expect(unitPricePatch(1.25, undefined)).toBeUndefined();
    expect(unitPricePatch(1.5, '0')).toBe(0);
    expect(unitPricePatch(0, '2.50')).toBe(2.5);
    expect(unitPricePatch(undefined, '0.00')).toBeUndefined();
  });

  it('includes the entered price on create and omits a blank one', () => {
    expect(unitPriceForCreate('1.50')).toBe(1.5);
    expect(unitPriceForCreate(0.8)).toBe(0.8);
    expect(unitPriceForCreate('0')).toBe(0);
    expect(unitPriceForCreate('')).toBeUndefined();
    expect(unitPriceForCreate('1.234')).toBeUndefined();
  });
});