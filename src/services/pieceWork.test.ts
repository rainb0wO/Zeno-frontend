import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet } from './http';
import { pieceWorkApi } from './pieceWork';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

describe('pieceWorkApi details', () => {
  beforeEach(() => vi.mocked(apiGet).mockReset());

  it('loads piece-work details with the month and optional filters', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      month: '2026-12',
      details: [{
        id: 'd1',
        date: '2026-12-01',
        employee: { id: 'e1', name: '林可' },
        department: null,
        plan: { id: 'p1', productName: '圆领T恤' },
        process: { id: 's1', name: '缝制' },
        quantity: 10,
        unitPrice: 2,
        amount: 20,
      }],
      totalQuantity: 10,
      totalAmount: 20,
    });

    await expect(pieceWorkApi.details({ month: '2026-12', employeeId: 'e1', planId: 'p1' }))
      .resolves.toMatchObject({ totalQuantity: 10, totalAmount: 20 });
    expect(apiGet).toHaveBeenCalledWith(endpoints.pieceWorkDetails, {
      month: '2026-12',
      employeeId: 'e1',
      planId: 'p1',
    });
  });
});
