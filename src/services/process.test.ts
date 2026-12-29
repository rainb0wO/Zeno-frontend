import { beforeEach, describe, expect, it, vi } from 'vitest';
import { endpoints } from './endpoints';
import { apiGet, apiPost, apiPut } from './http';
import { processApi } from './process';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

describe('processApi unitPrice', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
    vi.mocked(apiPut).mockReset();
  });

  it('reads unitPrice numbers from the plan process list', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      message: 'ok',
      processes: [
        { id: 'b', name: '缝制', unitPrice: '3.80', sortOrder: 1 },
        { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
      ],
    });

    const rows = await processApi.listByPlan('plan-1');

    expect(apiGet).toHaveBeenCalledWith(endpoints.planProcesses('plan-1'));
    expect(rows.map((row) => [row.id, row.unitPrice])).toEqual([
      ['a', 1.5],
      ['b', 3.8],
    ]);
  });

  it('generates for a plan and sends the generation id when saving or replacing', async () => {
    vi.mocked(apiPost)
      .mockResolvedValueOnce({
        code: 0,
        message: '任务已创建',
        jobId: 'job-1',
      })
      .mockResolvedValueOnce({
        code: 0,
        message: '工序已保存',
        count: 1,
        processes: [{ id: 'p1', name: '裁剪', sortOrder: 0, unitPrice: 0 }],
      })
      .mockResolvedValueOnce({
        code: 0,
        message: '工序已替换',
        count: 1,
        processes: [{ id: 'p1', name: '裁剪', sortOrder: 0, unitPrice: 0 }],
      });

    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      message: '查询成功',
      status: '完成',
      percent: 100,
      completedSections: 5,
      totalSections: 5,
      processes: [{ name: '裁剪' }],
      matched: false,
      source: 'GENERATED',
      generationId: 'gen-1',
    });

    const job = await processApi.createGenerationJob({
      planId: 'plan-1',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });

    expect(apiPost).toHaveBeenNthCalledWith(1, endpoints.generateProcesses, {
      planId: 'plan-1',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    }, { timeout: 5000 });
    expect(job).toEqual({ jobId: 'job-1' });

    const generated = await processApi.getGenerationProgress(job.jobId);
    expect(apiGet).toHaveBeenCalledWith(
      endpoints.generateProcessJob('job-1'),
      undefined,
      { timeout: 5000, skipErrorToast: true },
    );
    expect(generated.source).toBe('GENERATED');
    expect(generated.generationId).toBe('gen-1');

    await processApi.save('plan-1', generated.processes ?? [], generated.generationId);
    expect(apiPost).toHaveBeenNthCalledWith(2, endpoints.processes, {
      planId: 'plan-1',
      processes: [{ name: '裁剪' }],
      generationId: 'gen-1',
    });

    await processApi.replace('plan-1', { processes: generated.processes ?? [] }, generated.generationId);
    expect(apiPost).toHaveBeenNthCalledWith(3, endpoints.replaceProcesses, {
      planId: 'plan-1',
      processes: [{ name: '裁剪' }],
      generationId: 'gen-1',
    });
  });

  it('sends the entered price on insert and omits it when the user left it blank', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '工序已插入',
      process: { id: 'c', name: '锁边', unitPrice: 0.8, sortOrder: 1 },
    });

    const saved = await processApi.insert('plan-1', { name: '锁边', category: '缝制', position: 1, description: '包边', unitPrice: 0.8 });
    expect(apiPost).toHaveBeenCalledWith(endpoints.planProcessInsert('plan-1'), {
      name: '锁边',
      description: '包边',
      category: '缝制',
      position: 1,
      unitPrice: 0.8,
    });
    expect(saved.process.unitPrice).toBe(0.8);

    await processApi.insert('plan-1', { name: '预缩', category: '后整检验', position: 0 });
    expect(apiPost).toHaveBeenLastCalledWith(endpoints.planProcessInsert('plan-1'), {
      name: '预缩',
      description: undefined,
      category: '后整检验',
      position: 0,
    });
    expect(vi.mocked(apiPost).mock.calls[1][1]).not.toHaveProperty('unitPrice');
  });

  it('sends unitPrice only when an update includes it', async () => {
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '工序更新成功' });

    await processApi.update('a', { name: '裁剪改', description: '按纸样' });
    expect(apiPut).toHaveBeenCalledWith(endpoints.process('a'), {
      name: '裁剪改',
      description: '按纸样',
    });
    expect(vi.mocked(apiPut).mock.calls[0][1]).not.toHaveProperty('unitPrice');

    await processApi.update('a', { name: '裁剪改', unitPrice: 2.5 });
    expect(apiPut).toHaveBeenLastCalledWith(endpoints.process('a'), {
      name: '裁剪改',
      unitPrice: 2.5,
    });

    await processApi.update('a', { unitPrice: 0.8 });
    expect(apiPut).toHaveBeenLastCalledWith(endpoints.process('a'), { unitPrice: 0.8 });
    expect(vi.mocked(apiPut).mock.calls[2][1]).not.toHaveProperty('name');
    expect(vi.mocked(apiPut).mock.calls[2][1]).not.toHaveProperty('description');
  });

  it('sends a category when updating a process', async () => {
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '工序更新成功' });

    await processApi.update('a', { category: '整烫' });

    expect(apiPut).toHaveBeenCalledWith(endpoints.process('a'), { category: '整烫' });
  });

  it('reorders with process ids only, so prices stay where they are', async () => {
    vi.mocked(apiPut).mockResolvedValue({ code: 0, message: '工序顺序已更新' });

    await processApi.reorder('plan-1', ['b', 'a']);

    expect(apiPut).toHaveBeenCalledWith(endpoints.planProcessOrder('plan-1'), {
      processIds: ['b', 'a'],
    });
    expect(vi.mocked(apiPut).mock.calls[0][1]).not.toHaveProperty('unitPrice');
  });

  it('keeps template drafts unpriced and forwards a price when one was entered', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '工序创建成功',
      count: 2,
      processes: [
        { id: 'a', name: '裁剪', unitPrice: 0 },
        { id: 'b', name: '缝制', unitPrice: 1.25 },
      ],
    });

    const saved = await processApi.save('plan-1', [
      { name: '裁剪', description: '按纸样' },
      { name: '缝制', unitPrice: 1.25 },
    ]);

    expect(apiPost).toHaveBeenCalledWith(endpoints.processes, {
      planId: 'plan-1',
      processes: [
        { name: '裁剪', description: '按纸样' },
        { name: '缝制', unitPrice: 1.25 },
      ],
    });
    expect(saved.processes.map((row) => row.unitPrice)).toEqual([0, 1.25]);
  });

  it('copies a style onto an empty plan without sending a process list', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '已按款式写入工序',
      count: 1,
      styleId: 's1',
      source: 'STYLE',
      processes: [{ id: 'p', name: '裁剪', unitPrice: '1.50', sortOrder: 0 }],
    });

    const saved = await processApi.applyStyle('plan-1', 's1');

    expect(apiPost).toHaveBeenCalledWith(endpoints.processes, { planId: 'plan-1', styleId: 's1' });
    expect(vi.mocked(apiPost).mock.calls.at(-1)?.[1]).not.toHaveProperty('processes');
    expect(saved.source).toBe('STYLE');
    expect(saved.count).toBe(1);
    expect(saved.processes[0].unitPrice).toBe(1.5);
  });

  it('replaces with either styleId or processes, never both', async () => {
    vi.mocked(apiPost).mockResolvedValue({
      code: 0,
      message: '已重新生成工序',
      count: 1,
      processes: [{ id: 'a', name: '裁剪', unitPrice: 0 }],
    });

    await processApi.replace('plan-1', {
      processes: [{ name: '裁剪', description: '按纸样' }],
    });
    expect(apiPost).toHaveBeenCalledWith(endpoints.replaceProcesses, {
      planId: 'plan-1',
      processes: [{ name: '裁剪', description: '按纸样' }],
    });
    expect(vi.mocked(apiPost).mock.calls[0][1]).not.toHaveProperty('styleId');

    await processApi.replace('plan-1', { styleId: 'style-1' });
    expect(apiPost).toHaveBeenLastCalledWith(endpoints.replaceProcesses, {
      planId: 'plan-1',
      styleId: 'style-1',
    });
    expect(vi.mocked(apiPost).mock.calls[1][1]).not.toHaveProperty('processes');

    vi.mocked(apiPost).mockClear();
    await expect(processApi.replace('plan-1', {
      styleId: 'style-1',
      processes: [{ name: '裁剪' }],
    } as never)).rejects.toThrow('请只传 styleId 或 processes');
    expect(apiPost).not.toHaveBeenCalled();
  });
});