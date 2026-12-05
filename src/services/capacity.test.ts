import { beforeEach, describe, expect, it, vi } from 'vitest';
import { capacityApi } from './capacity';
import { endpoints } from './endpoints';
import { apiPost } from './http';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

const plan = {
  id: 'plan-1',
  productName: '春季圆领',
  targetQty: 20,
  startDate: '2026-12-05',
  endDate: '2026-12-20',
};

describe('capacityApi.create styleId', () => {
  beforeEach(() => {
    vi.mocked(apiPost).mockReset();
  });

  it('sends styleId when picked and omits it when blank', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '生产计划创建成功',
      productionPlan: plan,
      copiedProcessCount: 0,
    });

    const created = await capacityApi.create({
      productName: '春季圆领',
      targetQty: 20,
      startDate: '2026-12-05',
      endDate: '2026-12-20',
      styleId: 's1',
    });
    expect(apiPost).toHaveBeenCalledWith(endpoints.plans, {
      productName: '春季圆领',
      targetQty: 20,
      startDate: '2026-12-05',
      endDate: '2026-12-20',
      styleId: 's1',
    });
    expect(created.copiedProcessCount).toBe(0);

    await capacityApi.create({
      productName: '春季圆领',
      targetQty: 20,
      startDate: '2026-12-05',
      endDate: '2026-12-20',
    });
    expect(vi.mocked(apiPost).mock.calls[1][1]).not.toHaveProperty('styleId');
  });
});
