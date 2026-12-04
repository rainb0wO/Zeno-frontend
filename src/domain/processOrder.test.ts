import { describe, expect, it } from 'vitest';
import {
  PROCESS_DELETE_CONFIRM_MS,
  confirmReady,
  confirmSecondsLeft,
  orderByIds,
  reorderByDrop,
  sortProcesses,
} from './processOrder';

describe('process order', () => {
  it('sorts by sortOrder and keeps the original order when tied', () => {
    const rows = sortProcesses([
      { id: 'b', sortOrder: 2 },
      { id: 'a', sortOrder: 0 },
      { id: 'c', sortOrder: 2 },
      { id: 'd' },
    ]);
    expect(rows.map((row) => row.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('moves a process onto the drop target', () => {
    expect(reorderByDrop(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
    expect(reorderByDrop(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(reorderByDrop(['a', 'b', 'c'], 'a', 'a')).toBeNull();
  });

  it('reorders records to match an id list', () => {
    const rows = orderByIds(
      [
        { id: 'a', name: '裁剪' },
        { id: 'b', name: '缝制' },
      ],
      ['b', 'a'],
    );
    expect(rows.map((row) => row.name)).toEqual(['缝制', '裁剪']);
  });

  it('keeps delete confirmation closed until 10 seconds have passed', () => {
    expect(confirmSecondsLeft(0)).toBe(10);
    expect(confirmReady(PROCESS_DELETE_CONFIRM_MS - 1)).toBe(false);
    expect(confirmSecondsLeft(PROCESS_DELETE_CONFIRM_MS - 1)).toBe(1);
    expect(confirmReady(PROCESS_DELETE_CONFIRM_MS)).toBe(true);
    expect(confirmSecondsLeft(PROCESS_DELETE_CONFIRM_MS)).toBe(0);
  });
});
