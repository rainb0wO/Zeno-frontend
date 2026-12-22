import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../domain/apiEnvelope';
import { UNIT_PRICE_MESSAGE } from '../../domain/unitPrice';
import { processApi } from '../../services/process';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import CapacityDetail from './CapacityDetail';

const REPLACE_CONFIRM_TEXT = '将替换全部现有工序，并且这些工序下已有计件会一并删除。';

const getPlan = vi.hoisted(() => vi.fn());
const listProcesses = vi.hoisted(() => vi.fn());
const updateProcess = vi.hoisted(() => vi.fn());
const listPieces = vi.hoisted(() => vi.fn());
const listEmployees = vi.hoisted(() => vi.fn());
const applyStyle = vi.hoisted(() => vi.fn());
const updatePieceWork = vi.hoisted(() => vi.fn());
const createGenerationJob = vi.hoisted(() => vi.fn());
const getGenerationProgress = vi.hoisted(() => vi.fn());

vi.mock('../../services/capacity', async () => {
  const actual = await vi.importActual<typeof import('../../services/capacity')>('../../services/capacity');
  return {
    ...actual,
    capacityApi: { get: (...args: unknown[]) => getPlan(...args) },
  };
});

vi.mock('../../services/process', () => ({
  processApi: {
    listByPlan: (...args: unknown[]) => listProcesses(...args),
    insert: vi.fn(),
    reorder: vi.fn(),
    update: (...args: unknown[]) => updateProcess(...args),
    remove: vi.fn(),
    createGenerationJob: (...args: unknown[]) => createGenerationJob(...args),
    getGenerationProgress: (...args: unknown[]) => getGenerationProgress(...args),
    save: vi.fn(),
    replace: vi.fn(),
    applyStyle: (...args: unknown[]) => applyStyle(...args),
  },
}));

const listStyles = vi.hoisted(() => vi.fn());

vi.mock('../../services/style', () => ({
  styleApi: {
    list: (...args: unknown[]) => listStyles(...args),
  },
}));

vi.mock('../../services/pieceWork', () => ({
  pieceWorkApi: {
    list: (...args: unknown[]) => listPieces(...args),
    create: vi.fn(),
    update: (...args: unknown[]) => updatePieceWork(...args),
  },
}));

vi.mock('../../services/personnel', () => ({
  personnelApi: {
    list: (...args: unknown[]) => listEmployees(...args),
  },
}));

function renderDetail(initialEntry = '/capacity/plan-1') {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/capacity/:id" element={<CapacityDetail />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

async function destroyMessages() {
  await act(async () => {
    message.destroy();
  });
  await waitFor(() => {
    expect(document.querySelector('.ant-message-notice')).not.toBeInTheDocument();
  });
}

describe('CapacityDetail processes', () => {
  beforeAll(() => {
    ConfigProvider.config({
      holderRender: (children) => <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>,
    });
  });
  afterAll(() => {
    ConfigProvider.config({ holderRender: undefined });
  });
  afterEach(destroyMessages);

  beforeEach(() => {
    getPlan.mockReset();
    listProcesses.mockReset();
    updateProcess.mockReset();
    updateProcess.mockResolvedValue('工序更新成功');
    listPieces.mockReset();
    updatePieceWork.mockReset();
    updatePieceWork.mockResolvedValue('计件已修改');
    listEmployees.mockReset();
    applyStyle.mockReset();
    vi.mocked(processApi.reorder).mockReset();
    createGenerationJob.mockReset();
    getGenerationProgress.mockReset();
    createGenerationJob.mockResolvedValue({ jobId: 'job-1' });
    getGenerationProgress.mockResolvedValue({
      status: '完成',
      percent: 100,
      completedSections: 5,
      totalSections: 5,
      processes: [{ name: '预缩处理', description: '防止成衣后缩水' }],
      matched: true,
      source: 'TEMPLATE',
      generationId: 'gen-1',
    });
    vi.mocked(processApi.save).mockReset();
    vi.mocked(processApi.replace).mockReset();
    listStyles.mockReset();
    listStyles.mockResolvedValue([]);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
    });
    listPieces.mockResolvedValue([]);
    listEmployees.mockResolvedValue({ employees: [], total: 0, page: 1, pageSize: 20 });
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'demo', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
  });

  it('removes active messages during cleanup', async () => {
    await act(async () => {
      void message.success('测试提示');
    });
    expect(await screen.findByText('测试提示')).toBeInTheDocument();

    await destroyMessages();
    expect(screen.queryByText('测试提示')).not.toBeInTheDocument();
  });

  it('rolls back a category change when reordering the process fails', async () => {
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁片', category: '裁剪', sortOrder: 0 },
      { id: 'b', name: '车缝', category: '缝制', sortOrder: 1 },
    ]);
    vi.mocked(processApi.reorder).mockRejectedValueOnce(new Error('保存顺序失败'));
    renderDetail();
    const cutting = (await screen.findByText('裁片')).closest('.process-row');
    const sewing = screen.getByText('车缝').closest('.process-row');
    fireEvent.dragStart(cutting!);
    fireEvent.dragOver(sewing!);
    fireEvent.drop(sewing!);

    await waitFor(() => {
      expect(updateProcess).toHaveBeenNthCalledWith(1, 'a', { category: '缝制' });
      expect(updateProcess).toHaveBeenNthCalledWith(2, 'a', { category: '裁剪' });
    });
  });

  it('shows the returned status and flags', async () => {
    getPlan.mockResolvedValue({
      id: 'plan-1', productName: '圆领T恤', targetQty: 100, actualQty: 120,
      startDate: '2026-12-01', endDate: '2026-12-20', status: 'DELAYED',
      dueSoon: true,
    });
    listProcesses.mockResolvedValue([]);
    renderDetail();
    expect(await screen.findByText('延期')).toBeInTheDocument();
    expect(screen.getByText('即将到期')).toBeInTheDocument();
    expect(screen.queryByText('超产')).not.toBeInTheDocument();
  });

  it('offers regenerate once processes exist and does not offer style overwrite', async () => {
    const user = userEvent.setup();
    const successToast = vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁剪', sortOrder: 0, unitPrice: 1.5 },
      { id: 'b', name: '缝制', sortOrder: 1, unitPrice: 3.8 },
    ]);
    vi.mocked(processApi.replace).mockResolvedValue({
      message: '已重新生成工序',
      count: 1,
      processes: [{ id: 'draft-1', name: '预缩处理', description: '防止成衣后缩水', sortOrder: 0, unitPrice: 0 }],
    });
    renderDetail();
    expect(await screen.findByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByTestId('process-price-a')).toHaveTextContent('1.50 元');
    expect(screen.getByTestId('process-price-b')).toHaveTextContent('3.80 元');
    expect(screen.getByRole('button', { name: '裁剪的单价' })).toHaveTextContent('1.50 元');
    expect(screen.getAllByRole('button', { name: /编\s*辑/ })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /删\s*除/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '增加工序' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '从款式写入' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();

    const regenerate = screen.getByRole('button', { name: '重新生成' });
    expect(regenerate).toBeEnabled();
    await user.click(regenerate);
    const preview = await screen.findByRole('dialog', { name: '生成并保存工序' });
    expect(preview).not.toHaveTextContent('不能整表覆盖');
    await user.click(screen.getByRole('button', { name: '生成预览' }));
    expect(await screen.findByText('预缩处理')).toBeInTheDocument();
    expect(screen.getByText('来源：已保存模板')).toBeInTheDocument();
    expect(createGenerationJob).toHaveBeenCalledWith({
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
      planId: 'plan-1',
    });
    const saveDraft = screen.getByRole('button', { name: '保存到计划' });
    expect(saveDraft).toBeEnabled();
    await user.click(saveDraft);

    const confirm = await screen.findByRole('alertdialog', { name: '确认重新生成' });
    expect(confirm).toHaveTextContent(REPLACE_CONFIRM_TEXT);
    await user.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect(processApi.replace).not.toHaveBeenCalled();
    expect(processApi.save).not.toHaveBeenCalled();
    expect(applyStyle).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog', { name: '确认重新生成' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '保存到计划' }));
    await user.click(await screen.findByRole('button', { name: '确认替换' }));
    expect(processApi.replace).toHaveBeenCalledTimes(1);
    expect(processApi.replace).toHaveBeenCalledWith('plan-1', {
      processes: [{ name: '预缩处理', description: '防止成衣后缩水' }],
    }, 'gen-1');
    expect(processApi.save).not.toHaveBeenCalled();
    expect(successToast).toHaveBeenCalledWith('已重新生成工序');
    expect(screen.queryByRole('dialog', { name: '生成并保存工序' })).not.toBeInTheDocument();
    successToast.mockRestore();
  });

  it('shows the exact Chinese prompt when a generated preview expires', async () => {
    const user = userEvent.setup();
    const errorToast = vi.spyOn(message, 'error').mockImplementation(() => ({}) as never);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    listProcesses.mockResolvedValue([]);
    getGenerationProgress.mockResolvedValueOnce({
      status: '完成',
      percent: 100,
      completedSections: 5,
      totalSections: 5,
      processes: [{ name: '裁剪' }],
      matched: false,
      source: 'GENERATED',
      generationId: 'expired-gen',
    });
    vi.mocked(processApi.save).mockRejectedValue(
      new ApiError('生成预览已失效，请重新生成', 4090, 409),
    );
    renderDetail();

    await user.click(await screen.findByRole('button', { name: '生成工序' }));
    await user.click(screen.getByRole('button', { name: '生成预览' }));
    expect(await screen.findByText('来源：智能体生成')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '保存到计划' }));

    expect(errorToast).toHaveBeenCalledWith('生成预览已失效，请重新生成');
    errorToast.mockRestore();
  });

  it('preserves a different backend 409 message instead of reporting an expired preview', async () => {
    const user = userEvent.setup();
    const errorToast = vi.spyOn(message, 'error').mockImplementation(() => ({}) as never);
    listProcesses.mockResolvedValue([]);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    vi.mocked(processApi.save).mockRejectedValue(
      new ApiError('该计划已有工序，不能重新生成覆盖', 4090, 409),
    );
    renderDetail();

    await user.click(await screen.findByRole('button', { name: '生成工序' }));
    await user.click(screen.getByRole('button', { name: '生成预览' }));
    await user.click(await screen.findByRole('button', { name: '保存到计划' }));

    expect(errorToast).toHaveBeenCalledWith('该计划已有工序，不能重新生成覆盖');
    expect(errorToast).not.toHaveBeenCalledWith('生成预览已失效，请重新生成');
    errorToast.mockRestore();
  });

  it('shows backend progress and blocks duplicate generation requests', async () => {
    const user = userEvent.setup();
    listProcesses.mockResolvedValue([]);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    let resolveProgress!: (value: {
      status: string;
      percent: number;
      completedSections: number;
      totalSections: number;
      currentSection: string;
    }) => void;
    getGenerationProgress.mockReturnValue(new Promise((resolve) => {
      resolveProgress = resolve;
    }));
    renderDetail();

    await user.click(await screen.findByRole('button', { name: '生成工序' }));
    const generateButton = screen.getByRole('button', { name: '生成预览' });
    await user.click(generateButton);

    expect(await screen.findByText('正在生成工序')).toBeInTheDocument();
    expect(generateButton).toBeDisabled();
    await user.click(generateButton);
    expect(createGenerationJob).toHaveBeenCalledTimes(1);

    resolveProgress({
      status: '生成中',
      percent: 80,
      completedSections: 4,
      totalSections: 5,
      currentSection: '缝制工序',
    });
    expect(await screen.findByText('正在生成：缝制工序')).toBeInTheDocument();
    expect(screen.getByText('已完成 4/5 个环节')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '80');
  });

  it('shows the backend generation failure and does not render partial processes', async () => {
    const user = userEvent.setup();
    listProcesses.mockResolvedValue([]);
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    getGenerationProgress.mockResolvedValueOnce({
      status: '失败',
      error: '工序生成不完整，请重试',
      processes: [{ name: '不应展示' }],
    });
    renderDetail();

    await user.click(await screen.findByRole('button', { name: '生成工序' }));
    await user.click(screen.getByRole('button', { name: '生成预览' }));

    expect(await screen.findByText('工序生成不完整，请重试')).toBeInTheDocument();
    expect(screen.queryByText('不应展示')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存到计划' })).toBeDisabled();
  });

  it('shows the backend price error when saving a rejected unitPrice', async () => {
    const user = userEvent.setup();
    const errorToast = vi.spyOn(message, 'error').mockImplementation(() => ({}) as never);
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁剪', sortOrder: 0, unitPrice: 1.5 },
    ]);
    updateProcess.mockRejectedValue(new ApiError(UNIT_PRICE_MESSAGE, 4000, 400));
    renderDetail();
    await user.click(await screen.findByRole('button', { name: '裁剪的单价' }));
    const price = await screen.findByRole('textbox', { name: '裁剪的单价' });
    await user.clear(price);
    await user.type(price, '2.5');
    await user.keyboard('{Enter}');
    expect(await screen.findByText(UNIT_PRICE_MESSAGE)).toBeInTheDocument();
    expect(errorToast).toHaveBeenCalledWith(UNIT_PRICE_MESSAGE);
    expect(updateProcess).toHaveBeenCalledWith('a', { unitPrice: 2.5 });
    expect(screen.queryByRole('dialog', { name: '编辑工序' })).not.toBeInTheDocument();
    errorToast.mockRestore();
  });

  it('opens the piecework edit flow for a correction link and saves the update', async () => {
    const user = userEvent.setup();
    listProcesses.mockResolvedValue([
      { id: 'process-1', name: '缝制', sortOrder: 0, unitPrice: 1.5 },
    ]);
    listPieces.mockResolvedValue([
      { id: 'piece-1', processId: 'process-1', employeeId: 'employee-1', quantity: 42, remark: '原备注' },
    ]);
    listEmployees.mockResolvedValue({
      employees: [{ id: 'employee-1', name: '张三' }],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderDetail('/capacity/plan-1?editPieceWorkId=piece-1');
    const dialog = await screen.findByRole('dialog', { name: '修改计件' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText('数量')).toHaveValue('42');

    await user.clear(screen.getByLabelText('数量'));
    await user.type(screen.getByLabelText('数量'), '50');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));

    expect(updatePieceWork).toHaveBeenCalledWith('piece-1', {
      planId: 'plan-1',
      processId: 'process-1',
      employeeId: 'employee-1',
      quantity: 50,
      remark: '原备注',
    });
  });

  it('keeps generate and style write for the first draft when the plan has no processes', async () => {
    const user = userEvent.setup();
    getPlan.mockResolvedValue({
      id: 'plan-1',
      productName: '圆领T恤',
      targetQty: 100,
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      clothingType: 'T恤',
      craftType: '平缝',
      material: '棉',
    });
    listProcesses.mockResolvedValue([]);
    getGenerationProgress.mockResolvedValue({
      status: '完成',
      percent: 100,
      completedSections: 5,
      totalSections: 5,
      processes: [{ name: '预缩处理', description: '防止成衣后缩水' }],
      matched: true,
      source: 'FALLBACK',
      generationId: 'gen-2',
    });
    vi.mocked(processApi.save).mockResolvedValue({
      message: '工序已保存',
      count: 1,
      processes: [{ id: 'draft-1', name: '预缩处理', description: '防止成衣后缩水', sortOrder: 0, unitPrice: 0 }],
    });
    renderDetail();
    expect(await screen.findByRole('button', { name: '在此增加工序' })).toBeInTheDocument();
    const generate = screen.getByRole('button', { name: '生成工序' });
    expect(generate).toBeEnabled();
    expect(screen.getByRole('button', { name: '从款式写入' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: '重新生成' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '增加工序' })).not.toBeInTheDocument();

    await user.click(generate);
    expect(await screen.findByRole('dialog', { name: '生成并保存工序' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '生成预览' }));
    expect(await screen.findByText('预缩处理')).toBeInTheDocument();
    expect(screen.getByText('来源：固定清单')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '保存到计划' }));
    expect(processApi.save).toHaveBeenCalledWith('plan-1', [
      { name: '预缩处理', description: '防止成衣后缩水' },
    ], 'gen-2');
    expect(processApi.replace).not.toHaveBeenCalled();
    expect(screen.queryByText(REPLACE_CONFIRM_TEXT)).not.toBeInTheDocument();
  });

  it('writes processes from a style card and shows the backend message when that style has none', async () => {
    const user = userEvent.setup();
    listProcesses.mockResolvedValue([]);
    listStyles.mockResolvedValue([
      {
        id: 's1',
        styleNumber: 'ZC-18',
        name: '连帽卫衣',
        thumbnailUrl: '/api/styles/files/0123456789abcdef0123456789abcdef.png',
        archivedAt: '2026-12-04T16:30:00.000Z',
        processCount: 0,
      },
    ]);
    applyStyle.mockRejectedValue(new ApiError('该款式还没有工序，无法写入生产计划', 4000, 400));
    renderDetail();

    await user.click(await screen.findByRole('button', { name: '从款式写入' }));
    const card = await screen.findByRole('button', { name: /连帽卫衣/ });
    expect(card).toHaveTextContent('款号');
    expect(card).toHaveTextContent('ZC-18');
    expect(card).toHaveTextContent('存档日期');
    expect(card).toHaveTextContent('2026-12-05');
    expect(screen.getByRole('img', { name: '连帽卫衣的缩略图' })).toHaveAttribute(
      'src',
      '/api/styles/files/0123456789abcdef0123456789abcdef.png',
    );
    await user.click(card);
    await user.click(screen.getByRole('button', { name: '写入工序' }));

    expect(applyStyle).toHaveBeenCalledTimes(1);
    expect(applyStyle).toHaveBeenCalledWith('plan-1', 's1');
    expect(applyStyle.mock.calls[0]).toHaveLength(2);
    expect(await screen.findByText('该款式还没有工序，无法写入生产计划')).toBeInTheDocument();
  });

  it('shows generate actions only to roles that can write the plan', async () => {
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁剪', sortOrder: 0, unitPrice: 1.5 },
    ]);
    useUserStore.setState({
      user: { id: 'u1', username: 'manager', role: 'MANAGER', factoryId: 'f1' },
      role: 'MANAGER',
    });
    const managerView = renderDetail();
    expect(await screen.findByTestId('process-name')).toHaveTextContent('裁剪');
    expect(screen.getByRole('button', { name: '重新生成' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: '从款式写入' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();
    managerView.unmount();

    listProcesses.mockResolvedValue([]);
    const managerEmpty = renderDetail();
    expect(await screen.findByRole('button', { name: '生成工序' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '从款式写入' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: '重新生成' })).not.toBeInTheDocument();
    managerEmpty.unmount();

    for (const role of ['USER', 'HR'] as const) {
      useUserStore.setState({
        user: { id: 'u1', username: 'reader', role, factoryId: 'f1' },
        role,
      });
      listProcesses.mockResolvedValue([
        { id: 'a', name: '裁剪', sortOrder: 0, unitPrice: 1.5 },
      ]);
      const filled = renderDetail();
      expect(await screen.findByTestId('process-name')).toHaveTextContent('裁剪');
      expect(screen.queryByRole('button', { name: '重新生成' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '从款式写入' })).not.toBeInTheDocument();
      filled.unmount();

      listProcesses.mockResolvedValue([]);
      const empty = renderDetail();
      expect(await screen.findByText('还没有工序')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '从款式写入' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '重新生成' })).not.toBeInTheDocument();
      empty.unmount();
    }
  });
});
