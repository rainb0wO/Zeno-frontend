import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import SalaryPage from './Salary';

const listEmployees = vi.hoisted(() => vi.fn());
const listPlans = vi.hoisted(() => vi.fn());
const report = vi.hoisted(() => vi.fn());
const details = vi.hoisted(() => vi.fn());
const saveAdjustment = vi.hoisted(() => vi.fn());

vi.mock('../../services/personnel', () => ({
  personnelApi: { list: (...args: unknown[]) => listEmployees(...args) },
}));

vi.mock('../../services/capacity', () => ({
  capacityApi: { list: (...args: unknown[]) => listPlans(...args) },
}));

vi.mock('../../services/salary', () => ({
  salaryApi: {
    report: (...args: unknown[]) => report(...args),
    saveAdjustment: (...args: unknown[]) => saveAdjustment(...args),
  },
}));

vi.mock('../../services/pieceWork', () => ({
  pieceWorkApi: { details: (...args: unknown[]) => details(...args) },
}));

function renderPage() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter>
          <SalaryPage />
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

const salaries = [
  { employeeId: 'e1', employeeName: '林可', quantity: 10, piecePay: 20, performance: 0, attendanceBonus: 0, fine: 0, totalSalary: 20 },
  { employeeId: 'e2', employeeName: '陈明', quantity: 5, piecePay: 10, performance: 0, attendanceBonus: 0, fine: 0, totalSalary: 10 },
];

const pieceWorkDetails = [
  {
    id: 'd1',
    date: '2026-12-01',
    employee: { id: 'e1', name: '林可' },
    department: null,
    plan: { id: 'p1', productName: '圆领T恤' },
    process: { id: 's1', name: '缝制' },
    quantity: 10,
    unitPrice: 2,
    amount: 20,
  },
];

describe('工资查询页', () => {
  beforeEach(() => {
    listEmployees.mockReset().mockResolvedValue({ employees: [], total: 0 });
    listPlans.mockReset().mockResolvedValue([]);
    report.mockReset().mockImplementation((_month: string, id?: string) => Promise.resolve({
      month: '2026-12',
      salaries: id ? salaries.filter((row) => row.employeeId === id) : salaries,
    }));
    details.mockReset().mockImplementation(({ employeeId }: { employeeId?: string }) => Promise.resolve({
      month: '2026-12',
      details: employeeId ? pieceWorkDetails.filter((row) => row.employee.id === employeeId) : pieceWorkDetails,
      totalQuantity: 10,
      totalAmount: 20,
    }));
    saveAdjustment.mockReset().mockResolvedValue('已保存');
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'admin', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
  });

  it('loads all employees by default and drills into one employee from the summary', async () => {
    renderPage();

    expect(await screen.findByText('工资查询与计件明细')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: '林可' })).toBeInTheDocument();
    expect(report).toHaveBeenCalledWith(expect.any(String), undefined);
    expect(details).toHaveBeenCalledWith({ month: expect.any(String), employeeId: undefined, planId: undefined });
    expect(screen.getByText('计件工资 = Σ（每个生产计划中每道工序的计件数 × 该生产计划中该道工序的单价）。员工工资 = 计件工资 + 绩效 + 满勤奖 − 罚款；罚款按正数录入。本厂工资仅计件，满勤奖暂不自动计算。')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '林可' }));
    await waitFor(() => expect(report).toHaveBeenLastCalledWith(expect.any(String), 'e1'));
    expect(details).toHaveBeenLastCalledWith({ month: expect.any(String), employeeId: 'e1', planId: undefined });
  });

  it('does not request salary data for roles other than administrators and managers', () => {
    useUserStore.setState({ role: 'USER' });
    renderPage();

    expect(screen.getByText('仅管理员和经理可查看本厂工资与计件明细')).toBeInTheDocument();
    expect(report).not.toHaveBeenCalled();
    expect(details).not.toHaveBeenCalled();
  });
});
