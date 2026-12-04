import { render, screen } from '@testing-library/react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import CapacityDetail from './CapacityDetail';

const getPlan = vi.hoisted(() => vi.fn());
const listProcesses = vi.hoisted(() => vi.fn());
const listPieces = vi.hoisted(() => vi.fn());
const listEmployees = vi.hoisted(() => vi.fn());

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
    update: vi.fn(),
    remove: vi.fn(),
    generate: vi.fn(),
    save: vi.fn(),
  },
}));

vi.mock('../../services/pieceWork', () => ({
  pieceWorkApi: {
    list: (...args: unknown[]) => listPieces(...args),
    create: vi.fn(),
  },
}));

vi.mock('../../services/personnel', () => ({
  personnelApi: {
    list: (...args: unknown[]) => listEmployees(...args),
  },
}));

function renderDetail() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/capacity/plan-1']}>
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
    listPieces.mockReset();
    listEmployees.mockReset();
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

  it('hides bulk generate once processes exist and still offers a single append', async () => {
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁剪', sortOrder: 0 },
      { id: 'b', name: '缝制', sortOrder: 1 },
    ]);
    renderDetail();
    expect(await screen.findByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: '增加工序' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();
  });

  it('keeps generate for the first draft when the plan has no processes', async () => {
    listProcesses.mockResolvedValue([]);
    renderDetail();
    expect(await screen.findByRole('button', { name: '在此增加工序' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '生成工序' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '增加工序' })).toBeInTheDocument();
  });
});
