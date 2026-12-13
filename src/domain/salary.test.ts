import { describe, expect, it } from 'vitest';
import { formatSalaryMonth, getShanghaiMonth } from './salary';

describe('salary', () => {
  it('requires YYYY-MM', () => {
    expect(formatSalaryMonth('2026-11')).toBe('2026-11');
    expect(() => formatSalaryMonth('2026-13')).toThrow('YYYY-MM');
  });

  it('uses the Shanghai calendar month even when UTC is on the previous day', () => {
    expect(getShanghaiMonth(new Date('2026-11-30T16:30:00.000Z'))).toBe('2026-12');
  });
});
