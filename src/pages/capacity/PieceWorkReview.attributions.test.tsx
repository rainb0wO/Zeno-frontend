import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../domain/apiEnvelope';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import PieceWorkReview from './PieceWorkReview';

const listVerification = vi.hoisted(() => vi.fn());
const listPendingAttributions = vi.hoisted(() => vi.fn());
const resolveAttribution = vi.hoisted(() => vi.fn());
const listPlans = vi.hoisted(() => vi.fn());
const listProcesses = vi.hoisted(() => vi.fn());

vi.mock('../../services/pieceWork', () => ({
  pieceWorkAnomalyTypeLabel: (type: string) => type,
  pieceWorkApi: {
    listVerification: (...args: unknown[]) => listVerification(...args),
    listPendingAttributions: (...args: unknown[]) => listPendingAttributions(...args),
    resolveAttribution: (...args: unknown[]) => resolveAttribution(...args),
    reviewVerification: vi.fn(),
    list: vi.fn(),
  },
}));

vi.mock('../../services/capacity', async () => ({
  ...await vi.importActual<typeof import('../../services/capacity')>('../../services/capacity'),
  capacityApi: { list: (...args: unknown[]) => listPlans(...args) },
}));

vi.mock('../../services/process', () => ({
  processApi: { listByPlan: (...args: unknown[]) => listProcesses(...args) },
}));

const pending = {
  id: 'report-1',
  date: '2026-12-01',
  quantity: 10,
  remark: '白班',
  employee: { id: 'e1', name: '林可', employeeId: 'E001' },
  employeeId: 'e1',
  status: 'PENDING',
  createdAt: '2026-12-01T01:00:00Z',
  updatedAt: '2026-12-01T01:00:00Z',
};

function renderReview() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/piece-work-review']}>
          <Routes><Route path="/piece-work-review" element={<PieceWorkReview />} /></Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  const options = await screen.findAllByText(option);
  await user.click(options[options.length - 1]);
}

describe('PieceWorkReview pending attributions', () => {
  beforeEach(() => {
    listVerification.mockReset();
    listPendingAttributions.mockReset();
    resolveAttribution.mockReset();
    listPlans.mockReset();
    listProcesses.mockReset();
    listVerification.mockResolvedValue({ items: [], note: '' });
    listPendingAttributions.mockResolvedValue([pending]);
    listPlans.mockResolvedValue([
      { id: 'p1', productName: '订单一', status: 'IN_PROGRESS', startDate: '2026-12-01', endDate: '2026-12-10' },
      { id: 'p2', productName: '订单二', status: 'PENDING', startDate: '2026-12-11', endDate: '2026-12-20' },
    ]);
    listProcesses.mockImplementation(async (planId: string) => (
      planId === 'p1'
        ? [{ id: 's1', name: '缝制' }]
        : [{ id: 's2', name: '裁剪' }]
    ));
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'admin', role: 'ADMIN', factoryId: 'f1' },
      role: 'ADMIN',
    });
  });

  it('shows pending reports and resolves a split across multiple orders', async () => {
    const user = userEvent.setup();
    resolveAttribution.mockResolvedValue({ duplicate: false, message: '归属成功', pieceWorks: [] });
    renderReview();

    expect(await screen.findByText('待归属报工')).toBeInTheDocument();
    expect(await screen.findByText('林可（工号 E001）')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '处理归属' }));
    await screen.findByText('日报数量：10；请把全部数量分配到一个或多个生产计划和工序。');

    await choose(user, '第 1 行生产计划', '订单一（进行中，2026-12-01 至 2026-12-10，编号 p1）');
    await choose(user, '第 1 行工序', '缝制');
    await user.click(screen.getByRole('button', { name: '添加分配行' }));
    await choose(user, '第 2 行生产计划', '订单二（待开始，2026-12-11 至 2026-12-20，编号 p2）');
    await choose(user, '第 2 行工序', '裁剪');
    fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 行数量' }), { target: { value: '6' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: '第 2 行数量' }), { target: { value: '4' } });
    await user.click(screen.getByRole('button', { name: '确认归属' }));

    await waitFor(() => expect(resolveAttribution).toHaveBeenCalledWith('report-1', [
      { planId: 'p1', processId: 's1', quantity: 6 },
      { planId: 'p2', processId: 's2', quantity: 4 },
    ]));
    expect(await screen.findByText('归属已保存：订单一 / 缝制：6；订单二 / 裁剪：4')).toBeInTheDocument();
  });

  it('distinguishes same-name plans without filtering completed or pending plans', async () => {
    const user = userEvent.setup();
    listPlans.mockResolvedValue([
      { id: 'p1', productName: '同名订单', status: 'COMPLETED', startDate: '2026-11-01T00:00:00Z', endDate: '2026-11-30T00:00:00Z' },
      { id: 'p2', productName: '同名订单', status: 'PENDING', startDate: '2026-12-01', endDate: '2026-12-31' },
    ]);
    resolveAttribution.mockResolvedValue({ duplicate: false, message: '归属成功', pieceWorks: [] });
    renderReview();
    await user.click(await screen.findByRole('button', { name: '处理归属' }));
    await user.click(screen.getByRole('combobox', { name: '第 1 行生产计划' }));
    expect(await screen.findByText('同名订单（已完成，2026-11-01 至 2026-11-30，编号 p1）')).toBeInTheDocument();
    await user.click(screen.getByText('同名订单（待开始，2026-12-01 至 2026-12-31，编号 p2）'));
    await choose(user, '第 1 行工序', '裁剪');
    await user.click(screen.getByRole('button', { name: '确认归属' }));

    await waitFor(() => expect(resolveAttribution).toHaveBeenCalledWith('report-1', [
      { planId: 'p2', processId: 's2', quantity: 10 },
    ]));
  });

  it('blocks allocations whose sum differs from the report quantity', async () => {
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole('button', { name: '处理归属' }));
    await choose(user, '第 1 行生产计划', '订单一（进行中，2026-12-01 至 2026-12-10，编号 p1）');
    await choose(user, '第 1 行工序', '缝制');
    fireEvent.change(screen.getByRole('spinbutton', { name: '第 1 行数量' }), { target: { value: '9' } });
    await user.click(screen.getByRole('button', { name: '确认归属' }));

    expect(await screen.findByText('分配数量合计必须等于日报数量 10，当前合计 9。')).toBeInTheDocument();
    expect(resolveAttribution).not.toHaveBeenCalled();
  });

  it('explains that unlinked legacy piecework must be reviewed first', async () => {
    const user = userEvent.setup();
    resolveAttribution.mockRejectedValue(new ApiError('旧计件待核对', 4090, 409, { unlinkedPieceWorkCount: 2 }));
    renderReview();
    await user.click(await screen.findByRole('button', { name: '处理归属' }));
    await choose(user, '第 1 行生产计划', '订单一（进行中，2026-12-01 至 2026-12-10，编号 p1）');
    await choose(user, '第 1 行工序', '缝制');
    await user.click(screen.getByRole('button', { name: '确认归属' }));

    expect(await screen.findByText(/还有 2 条未关联的旧计件，请先核对旧计件；系统不会猜测其来源/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not present a duplicate resolution as newly counted work', async () => {
    const user = userEvent.setup();
    resolveAttribution.mockResolvedValue({ duplicate: true, message: '已处理', pieceWorks: [] });
    listPendingAttributions.mockResolvedValueOnce([pending]).mockResolvedValueOnce([]);
    renderReview();
    await user.click(await screen.findByRole('button', { name: '处理归属' }));
    await choose(user, '第 1 行生产计划', '订单一（进行中，2026-12-01 至 2026-12-10，编号 p1）');
    await choose(user, '第 1 行工序', '缝制');
    await user.click(screen.getByRole('button', { name: '确认归属' }));

    expect(await screen.findByText('这条报工已由其他请求处理，本次未重复计件；请刷新列表确认最新状态。')).toBeInTheDocument();
    expect(screen.queryByText(/归属已保存：/)).not.toBeInTheDocument();
  });

  it('does not expose the attribution workflow to group leaders', async () => {
    useUserStore.setState({
      user: { id: 'u1', username: '组长', role: 'USER', factoryId: 'f1' },
      role: 'USER',
    });
    renderReview();
    await screen.findByText('暂无异常计件');

    expect(screen.queryByText('待归属报工')).not.toBeInTheDocument();
    expect(listPendingAttributions).not.toHaveBeenCalled();
  });

  it('ignores a previous factory response after switching factories', async () => {
    let resolveOld!: (rows: typeof pending[]) => void;
    listPendingAttributions
      .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce([{ ...pending, id: 'report-2', employee: { ...pending.employee, name: '王师傅' } }]);
    renderReview();
    await waitFor(() => expect(listPendingAttributions).toHaveBeenCalledTimes(1));

    act(() => {
      useFactoryStore.setState({ currentFactory: { id: 'f2', name: '二厂' } });
    });
    expect(await screen.findByText('王师傅（工号 E001）')).toBeInTheDocument();
    await act(async () => { resolveOld([pending]); });
    expect(screen.queryByText('林可（工号 E001）')).not.toBeInTheDocument();
    expect(screen.getByText('王师傅（工号 E001）')).toBeInTheDocument();
  });

  it('still shows a pending-list failure in the page', async () => {
    listPendingAttributions.mockRejectedValueOnce(new Error('待归属记录加载失败'));
    renderReview();
    expect(await screen.findByText('待归属记录加载失败')).toBeInTheDocument();
  });

  it('handles a pending request rejecting after the page unmounts', async () => {
    let rejectPending!: (error: Error) => void;
    listPendingAttributions.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectPending = reject; }));
    const { unmount } = renderReview();
    await waitFor(() => expect(listPendingAttributions).toHaveBeenCalledTimes(1));
    unmount();
    await act(async () => { rejectPending(new Error('请求失败')); });
    expect(screen.queryByText('请求失败')).not.toBeInTheDocument();
  });
});
