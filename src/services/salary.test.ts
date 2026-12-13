import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPut } from './http';
import { salaryApi } from './salary';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPut: vi.fn(),
}));

describe('salaryApi', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPut).mockReset();
  });

  it('reads the monthly salary report without creating salary records', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      month: '2026-12',
      salaries: [{ employeeId: 'e1', employeeName: '林可', quantity: 10, piecePay: 20, performance: 0, attendanceBonus: 0, fine: 0, totalSalary: 20 }],
    });

    await expect(salaryApi.report('2026-12', 'e1')).resolves.toMatchObject({
      month: '2026-12',
      salaries: [{ employeeId: 'e1', piecePay: 20 }],
    });
    expect(apiGet).toHaveBeenCalledWith(endpoints.salaryReport, { month: '2026-12', employeeId: 'e1' });
    expect(apiPut).not.toHaveBeenCalled();
  });

  it('updates only the supplied adjustment fields and rejects a negative fine', async () => {
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '已保存' });

    await salaryApi.saveAdjustment({ employeeId: 'e1', month: '2026-12', fine: 12 });
    expect(apiPut).toHaveBeenCalledWith(endpoints.salaryAdjustments, {
      employeeId: 'e1',
      month: '2026-12',
      fine: 12,
    });

    await expect(salaryApi.saveAdjustment({ employeeId: 'e1', month: '2026-12', fine: -1 }))
      .rejects.toThrow('罚款不能为负数');
    expect(apiPut).toHaveBeenCalledTimes(1);
  });
});
