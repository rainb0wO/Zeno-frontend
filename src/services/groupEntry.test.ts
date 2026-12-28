import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPost } from './http';
import { groupEntryApi } from './groupEntry';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

describe('groupEntryApi save attribution count', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
  });

  it('keeps the existing group report payload and returns the pending count', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '保存成功',
      pendingAttributionCount: 2,
    });

    await expect(groupEntryApi.save({
      token: 'group-token',
      date: '2026-12-01',
      groupId: 'g1',
      records: [{ employeeId: 'e1', quantity: 10, remark: '' }],
    })).resolves.toEqual({ message: '保存成功', pendingAttributionCount: 2 });
    expect(apiPost).toHaveBeenCalledWith(endpoints.groupSave, {
      token: 'group-token',
      date: '2026-12-01',
      groupId: 'g1',
      records: [{ employeeId: 'e1', quantity: 10, remark: '' }],
    }, { skipAuthRedirect: true, skipErrorToast: true });
  });
});
