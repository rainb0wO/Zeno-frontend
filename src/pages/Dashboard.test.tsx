import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../stores/factoryStore';
import Dashboard from './Dashboard';

const overview = vi.hoisted(() => vi.fn());
const dashboardCss = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'Dashboard.css'), 'utf8');

vi.mock('../services/dashboard', () => ({
  dashboardApi: {
    overview: (...args: unknown[]) => overview(...args),
  },
}));

function renderBoard() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/capacity/:id" element={<div>计划详情</div>} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

describe('生产看板', () => {
  beforeEach(() => {
    overview.mockReset();
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '晴川制衣' }, factories: [] });
  });

  it('shows production cards, every plan, and all-time completion instead of today versus target', async () => {
    overview.mockResolvedValue({
      employee: { total: 9, momGrowthRate: 1 },
      capacity: { todayRate: 0.08, todayPlan: 100, todayActual: 8 },
      salary: { monthTotal: 500, momGrowthRate: 0, base: 0, bonus: 0, allowance: 0 },
      attendance: { todayRate: 1, shouldAttend: 9, actualAttend: 9 },
      production: {
        inProgressCount: 4,
        todayOutput: 30,
        completedQty: 180,
        inProgressTargetQty: 80,
        delayedCount: 1,
        dueSoonCount: 2,
      },
      capacityPlans: [
        {
          id: 'p1',
          name: '圆领T恤',
          targetQty: 100,
          completedQty: 120,
          todayOutput: 8,
          status: 'IN_PROGRESS',
          overproduced: true,
          processes: [{ id: 's1', name: '裁剪', completedQty: 120, targetQty: 100 }],
        },
        { id: 'p2', name: '衬衫', targetQty: 80, completedQty: 20, todayOutput: 10, dueSoon: true },
        { id: 'p3', name: '外套', targetQty: 40, completedQty: 10, todayOutput: 6 },
        { id: 'p4', name: '裤子', targetQty: 40, completedQty: 30, todayOutput: 6, status: 'DELAYED', overproduced: false },
      ],
    });
    renderBoard();

    expect(await screen.findByRole('heading', { name: '生产看板' })).toBeInTheDocument();
    expect(screen.getByText('当前厂区：晴川制衣。在产目标为进行中和延期计划的未完成数量。')).toBeInTheDocument();
    expect(screen.queryByText('员工人数')).not.toBeInTheDocument();
    expect(screen.queryByText('本月工资合计')).not.toBeInTheDocument();
    expect(screen.queryByText('应出勤')).not.toBeInTheDocument();
    expect(screen.getAllByText('进行中').length).toBeGreaterThan(0);
    expect(screen.getAllByText('今日产量').length).toBeGreaterThan(0);
    expect(screen.getByText('在产目标')).toBeInTheDocument();
    expect(screen.getByText('180')).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getAllByText('延期').length).toBeGreaterThan(0);
    expect(screen.getAllByText('即将到期').length).toBeGreaterThan(0);

    const stats = screen.getByRole('region', { name: '生产指标' });
    const cards = Array.from(stats.children).filter((node) => node.classList.contains('ant-card'));
    expect(cards).toHaveLength(4);
    expect(within(stats).getByText('在产目标')).toBeInTheDocument();
    expect(within(stats).getByText('即将到期')).toBeInTheDocument();
    expect(dashboardCss).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
    expect(dashboardCss).toContain('height: 100%');
    expect(screen.getByText('圆领T恤')).toBeInTheDocument();
    expect(screen.getByText('衬衫')).toBeInTheDocument();
    expect(screen.getByText('外套')).toBeInTheDocument();
    expect(screen.getByText('裤子')).toBeInTheDocument();
    expect(screen.getByText('超产')).toBeInTheDocument();
    expect(screen.getByText(/累计完成：120 \/ 100（120%）/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '展开工序' }));
    expect(screen.getByText('1. 裁剪')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '圆领T恤' }));
    expect(screen.getByText('计划详情')).toBeInTheDocument();
  });

  it('does not draw today output as the plan completion bar', async () => {
    overview.mockResolvedValue({
      employee: { total: 1, momGrowthRate: 0 },
      capacity: { todayRate: 0.08, todayPlan: 100, todayActual: 8 },
      salary: { monthTotal: 0, momGrowthRate: 0, base: 0, bonus: 0, allowance: 0 },
      attendance: { todayRate: 0, shouldAttend: 1, actualAttend: 0 },
      production: {
        inProgressCount: null,
        todayOutput: null,
        completedQty: null,
        inProgressTargetQty: null,
        delayedCount: null,
        dueSoonCount: null,
      },
      capacityPlans: [
        { id: '', name: '圆领T恤', targetQty: 100, completedQty: null, todayOutput: 8, processes: [] },
        { id: 'p2', name: '衬衫', targetQty: 50, completedQty: null, todayOutput: 50, processes: [] },
        { id: 'p3', name: '外套', targetQty: 20, completedQty: null, todayOutput: 0, processes: [] },
        { id: 'p4', name: '裤子', targetQty: 10, completedQty: null, todayOutput: 1, processes: [] },
      ],
    });
    renderBoard();
    expect(await screen.findByText('累计完成量需看板接口返回')).toBeInTheDocument();
    expect(screen.getAllByText('累计完成：待更新')).toHaveLength(4);
    expect(screen.getByText('未返回进行中总数，仅统计已返回状态')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('80%')).not.toBeInTheDocument();
  });
});
