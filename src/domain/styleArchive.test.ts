import { describe, expect, it } from 'vitest';
import { UNIT_PRICE_MESSAGE } from './unitPrice';
import {
  THUMBNAIL_MAX_BYTES,
  formatArchivedAt,
  productionPlanCreatedText,
  sortStylesByArchivedAt,
  styleCopyBody,
  styleCreateBody,
  styleProcessesFromDrafts,
  styleThumbnailSrc,
  thumbnailFileError,
} from './styleArchive';

describe('style archive', () => {
  it('shows archivedAt as a Shanghai calendar date', () => {
    expect(formatArchivedAt('2026-12-04T15:59:59.000Z')).toBe('2026-12-04');
    expect(formatArchivedAt('2026-12-04T16:00:00.000Z')).toBe('2026-12-05');
    expect(formatArchivedAt('')).toBe('—');
  });

  it('prefixes an absolute API base and keeps a relative /api path', () => {
    const path = '/api/styles/files/0123456789abcdef0123456789abcdef.png';
    expect(styleThumbnailSrc(null)).toBeNull();
    expect(styleThumbnailSrc(path, '/api')).toBe(path);
    expect(styleThumbnailSrc(path, 'https://api.example.com/api')).toBe(`https://api.example.com${path}`);
    expect(styleThumbnailSrc('https://cdn.example.com/a.png', 'https://api.example.com/api')).toBe('https://cdn.example.com/a.png');
  });

  it('rejects thumbnails that are not jpg, png, or webp, or are over 2MB', () => {
    expect(thumbnailFileError(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull();
    expect(thumbnailFileError(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBeNull();
    expect(thumbnailFileError(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull();
    expect(thumbnailFileError(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe('缩略图只支持 jpg、png、webp');
    const oversized = new File([new Uint8Array(THUMBNAIL_MAX_BYTES + 1)], 'big.png', { type: 'image/png' });
    expect(thumbnailFileError(oversized)).toBe('缩略图不能超过 2MB');
  });

  it('omits a blank copy name and an empty process list', () => {
    expect(styleCopyBody('  ZC-9  ', '   ')).toEqual({ styleNumber: 'ZC-9' });
    expect(styleCopyBody('ZC-9', ' 邻款 ')).toEqual({ styleNumber: 'ZC-9', name: '邻款' });
    expect(styleCreateBody({ styleNumber: ' ZC-1 ', name: ' 圆领 ', processes: [] })).toEqual({
      styleNumber: 'ZC-1',
      name: '圆领',
    });
  });

  it('does not build a process list when a price is invalid', () => {
    const invalid = styleProcessesFromDrafts([{ name: '裁剪', unitPrice: '1.234' }]);
    expect(invalid).toEqual({ ok: false, message: UNIT_PRICE_MESSAGE });
    const blank = styleProcessesFromDrafts([{ name: ' 裁剪 ', description: '  ', unitPrice: '' }]);
    expect(blank).toEqual({ ok: true, processes: [{ name: '裁剪' }] });
    expect(blank.ok && blank.processes[0]).not.toHaveProperty('unitPrice');
  });

  it('sorts newest archivedAt first and explains a zero-process copy', () => {
    const sorted = sortStylesByArchivedAt([
      { id: 'old', archivedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'new', archivedAt: '2026-12-04T16:00:00.000Z' },
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['new', 'old']);
    expect(productionPlanCreatedText('生产计划创建成功')).toBe('生产计划创建成功');
    expect(productionPlanCreatedText('生产计划创建成功', 0)).toContain('该款式还没有工序');
    expect(productionPlanCreatedText('生产计划创建成功', 2)).toContain('已复制 2 道工序');
  });
});
