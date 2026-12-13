import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet } from './http';
import { changelogApi } from './changelog';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
}));

describe('changelogApi', () => {
  beforeEach(() => vi.mocked(apiGet).mockReset());

  it('reads commit histories for both repositories and formats them newest first', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      frontend: [
        { sha: 'old123456789', date: '2026-12-12T12:00:00Z', message: '旧功能\n详细说明' },
        { sha: 'new123456789', date: '2026-12-13T12:00:00Z', message: '新功能\n详细说明' },
      ],
      backend: [
        { sha: 'back123456789', date: '2026-12-13T11:00:00Z', message: '后端更新' },
      ],
    });

    await expect(changelogApi.list()).resolves.toEqual({
      frontend: [
        { version: 'new1234', updatedAt: '2026-12-13 20:00', changes: '新功能' },
        { version: 'old1234', updatedAt: '2026-12-12 20:00', changes: '旧功能' },
      ],
      backend: [
        { version: 'back123', updatedAt: '2026-12-13 19:00', changes: '后端更新' },
      ],
    });
    expect(apiGet).toHaveBeenCalledWith(endpoints.changelog, undefined, { skipErrorToast: true });
  });

  it('rejects a response missing either repository history', async () => {
    vi.mocked(apiGet).mockResolvedValue({ code: 0, frontend: [] });
    await expect(changelogApi.list()).rejects.toThrow('更新记录响应格式不正确');
  });
});
