import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    generate: vi.fn(),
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

describe('CapacityDetail processes', () => {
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
    vi.mocked(processApi.generate).mockReset();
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
    vi.mocked(processApi.generate).mockResolvedValue({
      processes: [{ name: '预缩处理', description: '防止成衣后缩水' }],
      matched: true,
      source: 'template',
      message: 'ok',
    });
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
    });
    expect(processApi.save).not.toHaveBeenCalled();
    expect(successToast).toHaveBeenCalledWith('已重新生成工序');
    expect(screen.queryByRole('dialog', { name: '生成并保存工序' })).not.toBeInTheDocument();
    successToast.mockRestore();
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

  it('prefills a new piecework report for an unreported anomaly', async () => {
    listProcesses.mockResolvedValue([
      { id: 'process-1', name: '缝制', sortOrder: 0, unitPrice: 1.5 },
    ]);
    listEmployees.mockResolvedValue({
      employees: [{ id: 'employee-1', name: '张三' }],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderDetail('/capacity/plan-1?newPieceWork=1&employeeId=employee-1&processId=process-1&quantity=12');
    const dialog = await screen.findByRole('dialog', { name: '登记计件' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText('数量')).toHaveValue('12');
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
    vi.mocked(processApi.generate).mockResolvedValue({
      processes: [{ name: '预缩处理', description: '防止成衣后缩水' }],
      matched: true,
      source: 'template',
      message: 'ok',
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
    await user.click(screen.getByRole('button', { name: '保存到计划' }));
    expect(processApi.save).toHaveBeenCalledWith('plan-1', [
      { name: '预缩处理', description: '防止成衣后缩水' },
    ]);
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
    expect(await screen.findByText('裁剪')).toBeInTheDocument();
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
      expect(await screen.findByText('裁剪')).toBeInTheDocument();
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
