import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import CapacityPage from './Capacity';

const listPlans = vi.hoisted(() => vi.fn());
const createPlan = vi.hoisted(() => vi.fn());
const listStyles = vi.hoisted(() => vi.fn());

vi.mock('../../services/capacity', async () => {
  const actual = await vi.importActual<typeof import('../../services/capacity')>('../../services/capacity');
  return {
    ...actual,
    capacityApi: {
      list: (...args: unknown[]) => listPlans(...args),
      create: (...args: unknown[]) => createPlan(...args),
      remove: vi.fn(),
    },
  };
});

vi.mock('../../services/style', () => ({
  styleApi: {
    list: (...args: unknown[]) => listStyles(...args),
  },
}));

const shirt = {
  id: 's1',
  styleNumber: 'ZC-01',
  name: '圆领T恤',
  thumbnailUrl: '/api/styles/files/0123456789abcdef0123456789abcdef.png',
  archivedAt: '2026-12-04T16:30:00.000Z',
  processCount: 2,
};

function renderPage() {
  return render(
    <ConfigProvider locale={zhCN} theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter>
          <CapacityPage />
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

async function pickTodayRange() {
  const picker = document.querySelector('.ant-picker-range');
  expect(picker).toBeTruthy();
  fireEvent.mouseDown(picker as HTMLElement);
  fireEvent.click(picker as HTMLElement);
  const today = await waitFor(() => {
    const cell = document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-cell-today');
    expect(cell).toBeTruthy();
    return cell as HTMLElement;
  });
  fireEvent.click(today);
  const todayAgain = document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-cell-today') as HTMLElement | null;
  fireEvent.click(todayAgain || today);
}

describe('新建生产计划时选择款式', () => {
  beforeEach(() => {
    listPlans.mockReset();
    createPlan.mockReset();
    listStyles.mockReset();
    listPlans.mockResolvedValue([]);
    listStyles.mockResolvedValue([shirt]);
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'demo', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
  });

  it('shows the style card and creates the plan with that styleId', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    createPlan.mockResolvedValue({
      message: '生产计划创建成功',
      plan: { id: 'plan-1', productName: '春季圆领', targetQty: 20, startDate: '2026-12-05', endDate: '2026-12-05' },
      copiedProcessCount: 2,
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '新建计划' }));
    expect(screen.queryByLabelText('状态')).not.toBeInTheDocument();
    const card = await screen.findByRole('button', { name: /圆领T恤/ });
    expect(card).toHaveTextContent('款号');
    expect(card).toHaveTextContent('ZC-01');
    expect(card).toHaveTextContent('存档日期');
    expect(card).toHaveTextContent('2026-12-05');
    expect(screen.getByRole('img', { name: '圆领T恤的缩略图' })).toHaveAttribute(
      'src',
      '/api/styles/files/0123456789abcdef0123456789abcdef.png',
    );

    await user.click(card);
    expect(card).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByLabelText('产品名称'), '春季圆领');
    await user.type(screen.getByLabelText('目标产量'), '20');
    await pickTodayRange();
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(createPlan).toHaveBeenCalled());
    const input = createPlan.mock.calls[0][0] as { styleId?: string; productName: string; targetQty: number };
    expect(input.styleId).toBe('s1');
    expect(input.productName).toBe('春季圆领');
    expect(input.targetQty).toBe(20);
    expect(input).not.toHaveProperty('status');
    expect(input).not.toHaveProperty('processes');
    expect(success).toHaveBeenCalledWith(expect.stringContaining('已复制 2 道工序'));
    success.mockRestore();
  });

  it('displays the returned status and flags without deriving them', async () => {
    listPlans.mockResolvedValue([
      { id: 'p1', productName: '甲', targetQty: 10, actualQty: 20, startDate: '2026-01-01', endDate: '2026-01-02', status: 'IN_PROGRESS', dueSoon: true, overproduced: false },
      { id: 'p2', productName: '乙', targetQty: 10, actualQty: 0, startDate: '2026-01-01', endDate: '2026-01-02', status: 'DELAYED', overproduced: true },
      { id: 'p3', productName: '丙', targetQty: 10, actualQty: 20, startDate: '2026-01-01', endDate: '2026-01-02', status: 'COMPLETED' },
    ]);
    renderPage();
    expect(await screen.findByText('进行中')).toBeInTheDocument();
    expect(screen.getByText('延期')).toBeInTheDocument();
    expect(screen.getAllByText('即将到期')).toHaveLength(1);
    expect(screen.getAllByText('超产')).toHaveLength(1);
  });

  it('still creates the plan when the picked style has no processes', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    createPlan.mockResolvedValue({
      message: '生产计划创建成功',
      plan: { id: 'plan-1', productName: '春季圆领', targetQty: 20, startDate: '2026-12-05', endDate: '2026-12-05' },
      copiedProcessCount: 0,
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '新建计划' }));
    await user.click(await screen.findByRole('button', { name: /圆领T恤/ }));
    await user.type(screen.getByLabelText('产品名称'), '春季圆领');
    await user.type(screen.getByLabelText('目标产量'), '20');
    await pickTodayRange();
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(createPlan).toHaveBeenCalled());
    expect(createPlan.mock.calls[0][0]).toMatchObject({ styleId: 's1' });
    expect(success).toHaveBeenCalledWith(expect.stringContaining('该款式还没有工序，计划上暂无工序'));
    success.mockRestore();
  });
});
