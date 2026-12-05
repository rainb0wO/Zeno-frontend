import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../domain/apiEnvelope';
import { UNIT_PRICE_MESSAGE } from '../../domain/unitPrice';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import CapacityDetail from './CapacityDetail';

const getPlan = vi.hoisted(() => vi.fn());
const listProcesses = vi.hoisted(() => vi.fn());
const updateProcess = vi.hoisted(() => vi.fn());
const listPieces = vi.hoisted(() => vi.fn());
const listEmployees = vi.hoisted(() => vi.fn());
const applyStyle = vi.hoisted(() => vi.fn());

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
    updateProcess.mockReset();
    updateProcess.mockResolvedValue('工序更新成功');
    listPieces.mockReset();
    listEmployees.mockReset();
    applyStyle.mockReset();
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

  it('hides bulk generate once processes exist and does not offer add process', async () => {
    listProcesses.mockResolvedValue([
      { id: 'a', name: '裁剪', sortOrder: 0, unitPrice: 1.5 },
      { id: 'b', name: '缝制', sortOrder: 1, unitPrice: 3.8 },
    ]);
    renderDetail();
    expect(await screen.findByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByTestId('process-price-a')).toHaveTextContent('1.50 元');
    expect(screen.getByTestId('process-price-b')).toHaveTextContent('3.80 元');
    expect(screen.getByRole('button', { name: '裁剪的单价' })).toHaveTextContent('1.50 元');
    expect(screen.getAllByRole('button', { name: /编\s*辑/ })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /删\s*除/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: '增加工序' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '生成工序' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '从款式写入' })).not.toBeInTheDocument();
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

  it('keeps generate for the first draft when the plan has no processes', async () => {
    listProcesses.mockResolvedValue([]);
    renderDetail();
    expect(await screen.findByRole('button', { name: '在此增加工序' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '生成工序' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '从款式写入' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '增加工序' })).not.toBeInTheDocument();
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
});
