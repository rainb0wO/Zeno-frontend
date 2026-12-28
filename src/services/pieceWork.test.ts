import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPost, apiPut } from './http';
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
    vi.mocked(apiPost).mockReset();
  });

  it('lists pending attributions and resolves them with allocation rows', async () => {
    const attributions = [{
      id: 'report-1',
      date: '2026-12-01',
      quantity: 10,
      remark: '白班',
      employee: { id: 'e1', name: '林可', employeeId: 'E001' },
      employeeId: 'e1',
      status: 'PENDING',
      createdAt: '2026-12-01T01:00:00Z',
      updatedAt: '2026-12-01T01:00:00Z',
    }];
    vi.mocked(apiGet).mockResolvedValue({ code: 0, message: 'ok', attributions });
    await expect(pieceWorkApi.listPendingAttributions()).resolves.toEqual(attributions);
    expect(apiGet).toHaveBeenCalledWith(endpoints.pendingPieceWorkAttributions, undefined, { skipErrorToast: true });

    const allocations = [
      { planId: 'p1', processId: 's1', quantity: 6 },
      { planId: 'p2', processId: 's2', quantity: 4 },
    ];
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '归属成功',
      duplicate: false,
      pieceWorks: [{ id: 'w1', planId: 'p1', processId: 's1', employeeId: 'e1', quantity: 6 }],
    });
    await expect(pieceWorkApi.resolveAttribution('report/1', allocations)).resolves.toMatchObject({
      duplicate: false,
      message: '归属成功',
    });
    expect(apiPost).toHaveBeenCalledWith(
      endpoints.resolvePieceWorkAttribution('report/1'),
      { allocations },
    );
  });

  it('preserves duplicate resolution status so callers never report a second count', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '已处理',
      duplicate: true,
      pieceWorks: [{ id: 'w1', employeeId: 'e1', quantity: 10 }],
    });
    await expect(pieceWorkApi.resolveAttribution('report-1', [
      { planId: 'p1', processId: 's1', quantity: 10 },
    ])).resolves.toMatchObject({ duplicate: true, pieceWorks: [{ id: 'w1' }] });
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

  it('loads verification items and note from the backend endpoint', async () => {
    const items = [{
      fingerprint: 'fp-1',
      type: 'HIGH_DAILY_OUTPUT' as const,
      status: 'PENDING' as const,
      details: {
        employee: '林可',
        plan: '圆领T恤',
        process: '缝制',
        quantity: 120,
        reason: '单日数量偏高',
      },
    }];
    vi.mocked(apiGet).mockResolvedValue({ code: 0, items, note: '仅供人工核对' });

    await expect(pieceWorkApi.listVerification()).resolves.toEqual({ items, note: '仅供人工核对' });
    expect(apiGet).toHaveBeenCalledWith(endpoints.pieceWorkVerification, undefined, undefined);
    vi.mocked(apiGet).mockClear();
    vi.mocked(apiGet).mockResolvedValue({ code: 0, items });
    await pieceWorkApi.listVerification(true);
    expect(apiGet).toHaveBeenCalledWith(endpoints.pieceWorkVerification, undefined, { skipErrorToast: true });
  });

  it('posts the selected Chinese review result and can update a piecework record', async () => {
    vi.mocked(apiPost).mockResolvedValue({ code: 0, message: '已保存' });
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '已保存' });
    await expect(pieceWorkApi.reviewVerification('fp/1', '需更正')).resolves.toBe('已保存');
    expect(apiPost).toHaveBeenCalledWith(endpoints.pieceWorkVerificationReview('fp/1'), {
      result: '需更正',
    });

    const input = { planId: 'p1', processId: 's1', employeeId: 'e1', quantity: 10 };
    await expect(pieceWorkApi.update('w1', input)).resolves.toBe('已保存');
    expect(apiPut).toHaveBeenCalledWith(endpoints.pieceWork('w1'), input);
  });
});
