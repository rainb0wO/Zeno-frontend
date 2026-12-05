import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPost, apiUpload } from './http';
import { styleApi } from './style';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
  apiUpload: vi.fn(),
}));

const summary = {
  id: 's1',
  styleNumber: 'ZC-01',
  name: '圆领T恤',
  thumbnailUrl: '/api/styles/files/0123456789abcdef0123456789abcdef.png',
  archivedAt: '2026-12-04T16:00:00.000Z',
  processCount: 1,
};

describe('styleApi', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
    vi.mocked(apiUpload).mockReset();
  });

  it('lists styles newest archive first', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      message: 'ok',
      styles: [
        { ...summary, id: 'older', archivedAt: '2026-01-01T00:00:00.000Z', thumbnailUrl: null },
        summary,
      ],
    });
    const rows = await styleApi.list();
    expect(apiGet).toHaveBeenCalledWith(endpoints.styles);
    expect(rows.map((row) => row.id)).toEqual(['s1', 'older']);
    expect(rows[1].thumbnailUrl).toBeNull();
  });

  it('uploads a thumbnail with multipart field file', async () => {
    vi.mocked(apiUpload).mockResolvedValue({
      code: 0,
      message: '缩略图已更新',
      thumbnailUrl: '/api/styles/files/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png',
    });
    const file = new File(['img'], 'look.png', { type: 'image/png' });
    const saved = await styleApi.uploadThumbnail('s1', file);
    expect(apiUpload).toHaveBeenCalledWith(endpoints.styleThumbnail('s1'), expect.any(FormData));
    const body = vi.mocked(apiUpload).mock.calls[0][1] as FormData;
    expect(body.get('file')).toBe(file);
    expect([...body.keys()]).toEqual(['file']);
    expect(saved.thumbnailUrl).toContain('/api/styles/files/');
  });

  it('copies with only the fields it is given', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '款式已复制',
      style: { ...summary, id: 's2', processes: [] },
    });
    await styleApi.copy('s1', { styleNumber: 'ZC-02' });
    expect(apiPost).toHaveBeenCalledWith(endpoints.styleCopy('s1'), { styleNumber: 'ZC-02' });
    expect(vi.mocked(apiPost).mock.calls[0][1]).not.toHaveProperty('name');
  });
});
