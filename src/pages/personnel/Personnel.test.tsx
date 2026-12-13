import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee } from '../../services/personnel';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import PersonnelPage from './Personnel';

const listEmployees = vi.hoisted(() => vi.fn());
const createEmployee = vi.hoisted(() => vi.fn());
const updateEmployee = vi.hoisted(() => vi.fn());
const listDepartments = vi.hoisted(() => vi.fn());

vi.mock('../../services/personnel', async () => {
  const actual = await vi.importActual<typeof import('../../services/personnel')>('../../services/personnel');
  return {
    ...actual,
    personnelApi: {
      list: (...args: unknown[]) => listEmployees(...args),
      get: vi.fn(),
      create: (...args: unknown[]) => createEmployee(...args),
      update: (...args: unknown[]) => updateEmployee(...args),
      remove: vi.fn(),
    },
  };
});

vi.mock('../../services/department', () => ({
  departmentApi: {
    list: (...args: unknown[]) => listDepartments(...args),
  },
}));

const seamstress: Employee = {
  id: 'e1',
  name: '王芳',
  employeeId: 'EMP001',
  departmentId: 'd1',
  position: '车缝',
  salaryType: 'PIECE',
  pieceRate: 18.75,
  status: 'active',
};

function renderPage() {
  return render(
    <ConfigProvider locale={zhCN} theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter>
          <PersonnelPage />
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

async function openCreate() {
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByRole('button', { name: '新建员工' }));
}

describe('员工表单不再使用计件单价', () => {
  beforeEach(() => {
    listEmployees.mockReset();
    createEmployee.mockReset();
    updateEmployee.mockReset();
    listDepartments.mockReset();
    listEmployees.mockResolvedValue({ employees: [], total: 0, page: 1, pageSize: 100 });
    listDepartments.mockResolvedValue([{ id: 'd1', name: '缝制车间' }]);
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    useUserStore.setState({
      user: { id: 'u1', username: 'demo', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
  });

  it('列表不展示计件单价，新建表单只保留薪资类型', async () => {
    listEmployees.mockResolvedValue({ employees: [seamstress], total: 1, page: 1, pageSize: 100 });
    await openCreate();

    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: '薪资类型' })).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: '计件单价' })).not.toBeInTheDocument();
    expect(within(table).getByText('王芳')).toBeInTheDocument();
    expect(within(table).getByText('计件')).toBeInTheDocument();
    expect(within(table).queryByText('18.75')).not.toBeInTheDocument();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('姓名')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('岗位')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('部门')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('薪资类型')).toBeInTheDocument();
    expect(within(dialog).getByText('计件')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('状态')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('计件单价')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('计件单价')).not.toBeInTheDocument();
  });

  it('只填姓名即可创建，请求里不带 pieceRate', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    createEmployee.mockResolvedValue({
      message: '员工创建成功',
      employee: { id: 'e2', name: '李娜', salaryType: 'PIECE', status: 'active' },
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '新建员工' }));
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    expect(await screen.findByText('请输入姓名')).toBeInTheDocument();
    expect(createEmployee).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('姓名'), '李娜');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(createEmployee).toHaveBeenCalledTimes(1));
    const input = createEmployee.mock.calls[0][0] as Record<string, unknown>;
    expect(input).toMatchObject({ name: '李娜', salaryType: 'PIECE', status: 'active' });
    expect(input).not.toHaveProperty('pieceRate');
    expect(success).toHaveBeenCalledWith('员工创建成功');
    success.mockRestore();
  });

  it('编辑已有单价的员工时不展示、也不回写 pieceRate', async () => {
    const user = userEvent.setup();
    const success = vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    listEmployees.mockResolvedValue({ employees: [seamstress], total: 1, page: 1, pageSize: 100 });
    updateEmployee.mockResolvedValue('员工信息更新成功');
    renderPage();

    await user.click(await screen.findByRole('button', { name: /编\s*辑/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('姓名')).toHaveValue('王芳');
    expect(within(dialog).getByLabelText('薪资类型')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('计件单价')).not.toBeInTheDocument();
    expect(within(dialog).queryByDisplayValue('18.75')).not.toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText('姓名'));
    await user.type(within(dialog).getByLabelText('姓名'), '王芳芳');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(updateEmployee).toHaveBeenCalledTimes(1));
    expect(updateEmployee.mock.calls[0][0]).toBe('e1');
    const input = updateEmployee.mock.calls[0][1] as Record<string, unknown>;
    expect(input).toMatchObject({
      name: '王芳芳',
      position: '车缝',
      departmentId: 'd1',
      salaryType: 'PIECE',
      status: 'active',
    });
    expect(input).not.toHaveProperty('pieceRate');
    expect(success).toHaveBeenCalledWith('员工信息更新成功');
    success.mockRestore();
  });
});
