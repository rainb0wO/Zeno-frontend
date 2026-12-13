import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../../domain/roles';
import type { Department } from '../../services/department';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import DepartmentPage from './Department';

const listDepartments = vi.hoisted(() => vi.fn());
const createDepartment = vi.hoisted(() => vi.fn());
const updateDepartment = vi.hoisted(() => vi.fn());
const removeDepartment = vi.hoisted(() => vi.fn());
const listEmployees = vi.hoisted(() => vi.fn());

vi.mock('../../services/department', async () => {
  const actual = await vi.importActual<typeof import('../../services/department')>('../../services/department');
  return {
    ...actual,
    departmentApi: {
      list: (...args: unknown[]) => listDepartments(...args),
      create: (...args: unknown[]) => createDepartment(...args),
      update: (...args: unknown[]) => updateDepartment(...args),
      remove: (...args: unknown[]) => removeDepartment(...args),
    },
  };
});

vi.mock('../../services/personnel', () => ({
  personnelApi: {
    list: (...args: unknown[]) => listEmployees(...args),
  },
}));

const sewing: Department = {
  id: 'g1',
  name: '缝制一组',
  parentId: null,
  leaderId: 'e1',
  leader: { id: 'e1', name: '张师傅' },
  status: 1,
  employeeCount: 4,
  children: [
    { id: 'p1', name: '车缝', parentId: 'g1', leaderId: 'e1', status: 1, employeeCount: 2 },
  ],
};

const loose: Department = {
  id: 'loose',
  name: '整烫',
  parentId: 'missing-parent',
  status: 1,
  employeeCount: 0,
};

function renderPage() {
  return render(
    <ConfigProvider locale={zhCN} theme={{ token: { motion: false } }}>
      <AntdApp>
        <DepartmentPage />
      </AntdApp>
    </ConfigProvider>,
  );
}

function signIn(role: UserRole) {
  useUserStore.setState({
    user: { id: 'u1', username: 'demo', role, factoryId: 'f1' },
    token: 'token',
    isAuthenticated: true,
    role,
  });
}

function treeItem(name: string) {
  const title = screen.getByText(name);
  const item = title.closest('[role="treeitem"]');
  if (!item) throw new Error(`找不到「${name}」所在的树节点`);
  return item as HTMLElement;
}

/** 树把节点摊平渲染，层级体现在缩进上。 */
function treeDepth(name: string) {
  return treeItem(name).querySelectorAll('.ant-tree-indent-unit').length;
}

describe('部门树', () => {
  beforeEach(() => {
    listDepartments.mockReset();
    createDepartment.mockReset();
    updateDepartment.mockReset();
    removeDepartment.mockReset();
    listEmployees.mockReset();
    listDepartments.mockResolvedValue([sewing, loose]);
    listEmployees.mockResolvedValue({
      employees: [{ id: 'e1', name: '张师傅', employeeId: 'EMP001' }],
      total: 1,
      page: 1,
      pageSize: 100,
    });
    createDepartment.mockResolvedValue('部门创建成功');
    updateDepartment.mockResolvedValue('ok');
    removeDepartment.mockResolvedValue('部门已删除');
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
    signIn('ADMIN');
  });

  it('renders groups and positions as a tree, with parentless records at the top', async () => {
    renderPage();

    expect(await screen.findByText('车缝')).toBeInTheDocument();
    expect(treeDepth('车缝')).toBe(treeDepth('缝制一组') + 1);
    expect(treeDepth('整烫')).toBe(treeDepth('缝制一组'));
    const order = screen.getAllByRole('treeitem').map((item) => item.textContent || '');
    const groupAt = order.findIndex((text) => text.includes('缝制一组'));
    const positionAt = order.findIndex((text) => text.includes('车缝'));
    const looseAt = order.findIndex((text) => text.includes('整烫'));
    expect(groupAt).toBeLessThan(positionAt);
    expect(positionAt).toBeLessThan(looseAt);
    expect(screen.getByText('缝制一组').closest('[data-kind]')).toHaveAttribute('data-kind', 'group');
    expect(screen.getByText('车缝').closest('[data-kind]')).toHaveAttribute('data-kind', 'position');
    expect(screen.getByText('整烫').closest('[data-kind]')).toHaveAttribute('data-kind', 'group');
    expect(screen.getByText('组长：张师傅')).toBeInTheDocument();
    expect(screen.getByText('人数 2')).toBeInTheDocument();
  });

  it('nests a flat parentId list the same way', async () => {
    listDepartments.mockResolvedValue([
      { id: 'p1', name: '车缝', parentId: 'g1', employeeCount: 2 },
      { id: 'g1', name: '缝制一组', parentId: null, leader: { name: '张师傅' }, employeeCount: 4 },
    ]);
    renderPage();

    expect(await screen.findByText('车缝')).toBeInTheDocument();
    expect(treeDepth('车缝')).toBe(treeDepth('缝制一组') + 1);
    expect(screen.getByText('车缝').closest('[data-kind]')).toHaveAttribute('data-parent', 'g1');
  });

  it('adds a position under the chosen group', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '为缝制一组添加岗位' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('在「缝制一组」下添加岗位')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('负责人')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('组长')).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('岗位名称'), '锁眼');
    await user.click(within(dialog).getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(createDepartment).toHaveBeenCalledWith({
      name: '锁眼',
      parentId: 'g1',
    }));
  });

  it('edits a position without changing its existing leader', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('负责人：张师傅')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '编辑车缝' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('负责人')).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('组长')).not.toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('岗位名称'));
    await user.type(within(dialog).getByLabelText('岗位名称'), '车缝岗位');
    await user.click(within(dialog).getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(updateDepartment).toHaveBeenCalledWith('p1', {
      name: '车缝岗位',
      parentId: 'g1',
    }));
  });

  it('sets a leader when creating a group', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '新建组' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('组名称'), '新组');
    await user.click(within(dialog).getByLabelText('组长'));
    await user.click(await screen.findByText('张师傅（EMP001）'));
    await user.click(within(dialog).getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(createDepartment).toHaveBeenCalledWith({
      name: '新组',
      parentId: null,
      leaderId: 'e1',
    }));
  });

  it('allows clearing the leader when editing a group', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '编辑缝制一组' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('组长')).toBeInTheDocument();
    const clear = dialog.querySelector('.ant-select-clear');
    if (!clear) throw new Error('找不到组长清空按钮');
    await user.click(clear);
    await user.click(within(dialog).getByRole('button', { name: /保\s*存/ }));

    await waitFor(() => expect(updateDepartment).toHaveBeenCalledWith('g1', {
      name: '缝制一组',
      parentId: null,
      leaderId: null,
    }));
  });

  it('shows edit actions only to roles that can write departments', async () => {
    const writers: UserRole[] = ['ADMIN', 'MANAGER', 'HR', 'SUPER_ADMIN'];
    for (const role of writers) {
      signIn(role);
      const view = renderPage();
      expect(await screen.findByRole('button', { name: '新建组' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '编辑缝制一组' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '为缝制一组添加岗位' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '编辑车缝' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '删除整烫' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '停用缝制一组' })).toBeInTheDocument();
      view.unmount();
    }

    signIn('USER');
    renderPage();
    expect(await screen.findByText('缝制一组')).toBeInTheDocument();
    expect(screen.getByText('车缝')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新建组' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '编辑缝制一组' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '为缝制一组添加岗位' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '编辑车缝' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '删除整烫' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '停用缝制一组' })).not.toBeInTheDocument();
  });
});
