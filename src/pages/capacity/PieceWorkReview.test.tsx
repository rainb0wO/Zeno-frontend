import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import PieceWorkReview from './PieceWorkReview';

const listAnomalies = vi.hoisted(() => vi.fn());
const reviewAnomaly = vi.hoisted(() => vi.fn());

vi.mock('../../services/pieceWork', async () => {
  const actual = await vi.importActual<typeof import('../../services/pieceWork')>('../../services/pieceWork');
  return {
    ...actual,
    pieceWorkApi: {
      ...actual.pieceWorkApi,
      listAnomalies: (...args: unknown[]) => listAnomalies(...args),
      reviewAnomaly: (...args: unknown[]) => reviewAnomaly(...args),
    },
  };
});

function LocationProbe() {
  const location = useLocation();
  return <div>{location.pathname}{location.search}</div>;
}

function renderReview() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/piece-work-review']}>
          <Routes>
            <Route path="/piece-work-review" element={<PieceWorkReview />} />
            <Route path="/capacity/:id" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

const anomaly = {
  id: 'a1',
  pieceWorkId: 'w1',
  type: 'HIGH_DAILY_QUANTITY' as const,
  employeeId: 'e1',
  employeeName: '张三',
  planId: 'p1',
  planName: '圆领T恤',
  processId: 's1',
  processName: '缝制',
  quantity: 120,
  reason: '单日数量高于参考范围',
  status: 'PENDING' as const,
};

describe('PieceWorkReview', () => {
  beforeEach(() => {
    listAnomalies.mockReset();
    reviewAnomaly.mockReset();
    listAnomalies.mockResolvedValue([anomaly]);
    reviewAnomaly.mockResolvedValue('核对结果已保存');
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'admin', role: 'ADMIN', factoryId: 'f1' },
      role: 'ADMIN',
    });
  });

  it('shows anomaly context and records a result of 属实', async () => {
    const user = userEvent.setup();
    renderReview();

    expect(await screen.findByText('单日偏高')).toBeInTheDocument();
    expect(screen.getByText('张三')).toBeInTheDocument();
    expect(screen.getByText('圆领T恤')).toBeInTheDocument();
    expect(screen.getByText('缝制')).toBeInTheDocument();
    expect(screen.getByText('单日数量高于参考范围')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /属\s*实/ }));

    expect(reviewAnomaly).toHaveBeenCalledWith('a1', 'VALID');
    expect(await screen.findByText('属实')).toBeInTheDocument();
    expect(screen.getByText(/不会自动扣工资，也不会拦截计件上报/)).toBeInTheDocument();
  });

  it('records 需更正 and opens the existing piecework editor for that record', async () => {
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect(reviewAnomaly).toHaveBeenCalledWith('a1', 'CORRECTION_REQUIRED');
    expect(await screen.findByText('/capacity/p1?editPieceWorkId=w1')).toBeInTheDocument();
  });
});
