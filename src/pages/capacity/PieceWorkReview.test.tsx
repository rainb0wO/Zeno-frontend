import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import PieceWorkReview from './PieceWorkReview';

const listAnomalies = vi.hoisted(() => vi.fn());
const reviewAnomaly = vi.hoisted(() => vi.fn());
const listPieceWorks = vi.hoisted(() => vi.fn());

vi.mock('../../services/pieceWork', async () => {
  const actual = await vi.importActual<typeof import('../../services/pieceWork')>('../../services/pieceWork');
  return {
    ...actual,
    pieceWorkApi: {
      ...actual.pieceWorkApi,
        list: (...args: unknown[]) => listPieceWorks(...args),
      listVerification: (...args: unknown[]) => listAnomalies(...args),
      reviewVerification: (...args: unknown[]) => reviewAnomaly(...args),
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
  fingerprint: 'fp-1',
  type: 'HIGH_DAILY_OUTPUT' as const,
  status: 'PENDING' as const,
  details: {
    employeeId: 'e1',
    employee: '张三',
    planId: 'p1',
    plan: '圆领T恤',
    processId: 's1',
    process: '缝制',
    date: '2026-12-01',
    quantity: 120,
    reason: '单日数量高于参考范围',
  },
};

describe('PieceWorkReview', () => {
  beforeEach(() => {
    listAnomalies.mockReset();
    reviewAnomaly.mockReset();
    listPieceWorks.mockReset();
    listAnomalies.mockResolvedValue({ items: [anomaly], note: '按部门负责人及管理员权限展示' });
    reviewAnomaly.mockResolvedValue('核对结果已保存');
    listPieceWorks.mockResolvedValue([
      { id: 'w1', employeeId: 'e1', processId: 's1', quantity: 60, completedAt: '2026-11-30T16:30:00Z' },
    ]);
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

    expect(reviewAnomaly).toHaveBeenCalledWith('fp-1', '属实');
    expect(await screen.findByText('属实')).toBeInTheDocument();
    expect(screen.getByText(/不会自动扣工资，也不会拦截计件上报/)).toBeInTheDocument();
    expect(screen.getByText('按部门负责人及管理员权限展示')).toBeInTheDocument();
  });

  it('shows pending missing reports and quantity anomalies without repeated popups on refresh', async () => {
    const user = userEvent.setup();
    const info = vi.spyOn(message, 'info');
    const warning = vi.spyOn(message, 'warning');
    listAnomalies.mockResolvedValue({
      items: [
        { ...anomaly, fingerprint: 'missing', type: 'MISSING_DAILY_REPORT', details: { employee: '李四', date: '2026-12-02' } },
        anomaly,
        { ...anomaly, fingerprint: 'reviewed', status: 'CONFIRMED', result: '属实' },
      ],
    });
    renderReview();

    expect(await screen.findByText('应报未报')).toBeInTheDocument();
    expect(screen.getByText('2026-12-02')).toBeInTheDocument();
    expect(screen.getAllByText('2026-12-01')).toHaveLength(2);
    expect(screen.getByText(/待核对：应报未报 1 项，数量异常 1 项/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /刷\s*新/ }));
    expect(await screen.findByText(/待核对：应报未报 1 项，数量异常 1 项/)).toBeInTheDocument();
    expect(listAnomalies).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(info).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
    info.mockRestore();
    warning.mockRestore();
  });

  it('updates the pending summary after a manual review', async () => {
    const user = userEvent.setup();
    renderReview();
    expect(await screen.findByText(/数量异常 1 项/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /属\s*实/ }));
    expect(await screen.findByText(/数量异常 0 项/)).toBeInTheDocument();
  });

  it('counts process-reversal anomalies in the quantity summary', async () => {
    listAnomalies.mockResolvedValue({
      items: [{ ...anomaly, type: 'PROCESS_REVERSED' }],
    });
    renderReview();

    expect(await screen.findByText(/数量异常 1 项/)).toBeInTheDocument();
    expect(screen.getByText(/数量异常包括工序倒挂/)).toBeInTheDocument();
    expect(screen.getByText('工序倒挂')).toBeInTheDocument();
  });

  it('locates the matching existing piecework for an eligible correction', async () => {
    const user = userEvent.setup();
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect(reviewAnomaly).toHaveBeenCalledWith('fp-1', '需更正');
    expect(listPieceWorks).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('/capacity/p1?editPieceWorkId=w1')).toBeInTheDocument();
  });

  it('allows a group leader with backend-filtered anomalies to submit a review', async () => {
    useUserStore.setState({
      user: { id: 'u1', username: '组长', role: 'USER', factoryId: 'f1' },
      role: 'USER',
    });
    const user = userEvent.setup();
    renderReview();

    expect(await screen.findByText('张三')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /属\s*实/ }));
    expect(reviewAnomaly).toHaveBeenCalledWith('fp-1', '属实');
  });

  it('keeps an empty filtered list read-only for a user without an identifiable review role', async () => {
    useUserStore.setState({
      user: { id: 'u1', username: '员工', role: 'USER', factoryId: 'f1' },
      role: 'USER',
    });
    listAnomalies.mockResolvedValue({ items: [], note: '' });
    renderReview();

    expect(await screen.findByText('暂无异常计件')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '需更正' })).not.toBeInTheDocument();
    expect(screen.getByText(/列表为空时无法区分组长暂无异常和无核对权限账号/)).toBeInTheDocument();
    expect(reviewAnomaly).not.toHaveBeenCalled();
  });

  it('does not create piecework for plan-level anomalies', async () => {
    const user = userEvent.setup();
    listAnomalies.mockResolvedValue({
      items: [{ ...anomaly, type: 'PROCESS_REVERSED', details: { planId: 'p1', employeeId: 'e1', processId: 's1' } }],
      note: '',
    });
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect(reviewAnomaly).toHaveBeenCalledWith('fp-1', '需更正');
    expect(listPieceWorks).not.toHaveBeenCalled();
    expect(await screen.findByText(/该异常涉及计划或工序整体/)).toBeInTheDocument();
    expect(screen.queryByText(/\/capacity\/p1/)).not.toBeInTheDocument();
  });

  it('does not open a new record for missing-report corrections without a plan', async () => {
    const user = userEvent.setup();
    listAnomalies.mockResolvedValue({
      items: [{
        ...anomaly,
        type: 'MISSING_DAILY_REPORT',
        details: { employeeId: 'e1', processId: 's1', quantity: 120 },
      }],
      note: '',
    });
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect(reviewAnomaly).toHaveBeenCalledWith('fp-1', '需更正');
    expect(listPieceWorks).not.toHaveBeenCalled();
    expect(await screen.findByText(/漏报项缺少计划编号，无法定位单条计件/)).toBeInTheDocument();
    expect(screen.queryByText(/newPieceWork/)).not.toBeInTheDocument();
  });

  it('does not guess when more than one existing piecework matches', async () => {
    const user = userEvent.setup();
    listPieceWorks.mockResolvedValue([
      { id: 'w1', employeeId: 'e1', processId: 's1', quantity: 50, completedAt: '2026-12-01T01:00:00Z' },
      { id: 'w2', employeeId: 'e1', processId: 's1', quantity: 70, completedAt: '2026-12-01T02:00:00Z' },
      { id: 'w3', employeeId: 'e1', processId: 's1', quantity: 120, completedAt: '2026-12-02T01:00:00Z' },
    ]);
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect((await screen.findAllByText(/未能唯一定位对应计件/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/请到计划详情里人工选择/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/\/capacity\/p1/)).not.toBeInTheDocument();
  });

  it('does not open a record from another Shanghai date when there is no match on the anomaly date', async () => {
    const user = userEvent.setup();
    listPieceWorks.mockResolvedValue([
      { id: 'w1', employeeId: 'e1', processId: 's1', quantity: 120, completedAt: '2026-12-01T16:00:00Z' },
    ]);
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect((await screen.findAllByText(/请到计划详情里人工选择/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/\/capacity\/p1/)).not.toBeInTheDocument();
  });

  it.each([undefined, 'not-a-date'])('does not guess when a matching record has an unusable completion date: %s', async (completedAt) => {
    const user = userEvent.setup();
    listPieceWorks.mockResolvedValue([
      { id: 'w1', employeeId: 'e1', processId: 's1', quantity: 60, completedAt: '2026-12-01T01:00:00Z' },
      { id: 'w2', employeeId: 'e1', processId: 's1', quantity: 60, completedAt },
    ]);
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect((await screen.findAllByText(/请到计划详情里人工选择/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/\/capacity\/p1/)).not.toBeInTheDocument();
  });

  it('does not guess when the anomaly has no date', async () => {
    const user = userEvent.setup();
    listAnomalies.mockResolvedValue({ items: [{ ...anomaly, details: { ...anomaly.details, date: undefined } }] });
    renderReview();
    await user.click(await screen.findByRole('button', { name: '需更正' }));

    expect((await screen.findAllByText(/请到计划详情里人工选择/)).length).toBeGreaterThan(0);
    expect(listPieceWorks).not.toHaveBeenCalled();
  });

  it('shows the current historical quantity and does not guess which record was changed', async () => {
    const user = userEvent.setup();
    listAnomalies.mockResolvedValue({
      items: [{
        ...anomaly,
        type: 'HISTORICAL_CHANGE',
        details: { ...anomaly.details, quantity: undefined, current: { quantity: 0, date: '2026-12-01' } },
      }],
    });
    renderReview();
    expect(await screen.findByText('改历史')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '需更正' }));

    expect((await screen.findAllByText(/未能唯一定位对应计件/)).length).toBeGreaterThan(0);
    expect(listPieceWorks).not.toHaveBeenCalled();
    expect(screen.queryByText(/\/capacity\/p1/)).not.toBeInTheDocument();
  });
});
