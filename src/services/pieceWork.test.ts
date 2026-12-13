import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPut } from './http';
import { pieceWorkApi } from './pieceWork';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
}));

describe('pieceWorkApi details', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPut).mockReset();
  });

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

  it('loads anomaly rows from the proposed read-only review endpoint', async () => {
    const anomalies = [{
      id: 'a1',
      type: 'HIGH_DAILY_QUANTITY' as const,
      employeeId: 'e1',
      employeeName: '林可',
      planId: 'p1',
      planName: '圆领T恤',
      processId: 's1',
      processName: '缝制',
      quantity: 120,
      reason: '单日数量偏高',
      status: 'PENDING' as const,
    }];
    vi.mocked(apiGet).mockResolvedValue({ code: 0, anomalies });

    await expect(pieceWorkApi.listAnomalies()).resolves.toEqual(anomalies);
    expect(apiGet).toHaveBeenCalledWith(endpoints.pieceWorkAnomalies);
  });

  it('submits the selected review result and can update a piecework record', async () => {
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '已保存' });
    await expect(pieceWorkApi.reviewAnomaly('a1', 'CORRECTION_REQUIRED')).resolves.toBe('已保存');
    expect(apiPut).toHaveBeenNthCalledWith(1, endpoints.pieceWorkAnomalyReview('a1'), {
      result: 'CORRECTION_REQUIRED',
    });

    const input = { planId: 'p1', processId: 's1', employeeId: 'e1', quantity: 10 };
    await expect(pieceWorkApi.update('w1', input)).resolves.toBe('已保存');
    expect(apiPut).toHaveBeenNthCalledWith(2, endpoints.pieceWork('w1'), input);
  });
});
