import { describe, expect, it, vi } from 'vitest';
import { departmentApi } from './department';
import { endpoints } from './endpoints';
import { apiPost, apiPut } from './http';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

describe('departmentApi leaderId', () => {
  it('omits a position leader on create and update', async () => {
    vi.mocked(apiPost).mockResolvedValue({ code: 0, message: 'ok' });
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: 'ok' });

    await departmentApi.create({ name: '车缝', parentId: 'g1' });
    expect(apiPost).toHaveBeenCalledWith(endpoints.departments, {
      name: '车缝', parentId: 'g1', status: 1,
    });

    await departmentApi.update('p1', { name: '车缝', parentId: 'g1' });
    expect(apiPut).toHaveBeenCalledWith(endpoints.department('p1'), {
      name: '车缝', parentId: 'g1',
    });
  });

  it('sends an explicitly selected or cleared group leader', async () => {
    vi.mocked(apiPost).mockResolvedValue({ code: 0, message: 'ok' });
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: 'ok' });

    await departmentApi.create({ name: '一组', parentId: null, leaderId: 'e1' });
    expect(apiPost).toHaveBeenCalledWith(endpoints.departments, {
      name: '一组', parentId: null, leaderId: 'e1', status: 1,
    });
    await departmentApi.create({ name: '二组', parentId: null, leaderId: null });
    expect(apiPost).toHaveBeenLastCalledWith(endpoints.departments, {
      name: '二组', parentId: null, leaderId: null, status: 1,
    });
    await departmentApi.update('g1', { leaderId: null });
    expect(apiPut).toHaveBeenCalledWith(endpoints.department('g1'), { leaderId: null });
  });
});
