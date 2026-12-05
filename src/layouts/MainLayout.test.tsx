import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainLayout from './MainLayout';
import { appTheme, brand, navTone } from '../theme';
import { useUserStore } from '../stores/userStore';

vi.mock('../services/factory', () => ({
  factoryApi: {
    list: vi.fn(async () => []),
  },
}));

vi.mock('../services/auth', () => ({
  authApi: {
    logout: vi.fn(async () => undefined),
    switchFactory: vi.fn(),
  },
}));

const menuLabels = ['生产看板', '厂区', '部门', '员工', '生产计划', '工资'];

function matchMediaFor(desktop: boolean) {
  return (query: string) => ({
    matches: desktop ? query.includes('min-width') : query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  });
}

function renderAt(path: string) {
  return render(
    <ConfigProvider locale={zhCN} theme={appTheme}>
      <AntdApp>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route path="dashboard" element={<div>看板页</div>} />
              <Route path="factory" element={<div>厂区页</div>} />
              <Route path="department" element={<div>部门页</div>} />
              <Route path="personnel" element={<div>员工页</div>} />
              <Route path="capacity" element={<div>计划页</div>} />
              <Route path="salary" element={<div>工资页</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

describe('MainLayout 侧栏', () => {
  beforeEach(() => {
    useUserStore.setState({
      user: { id: 'u1', username: '林可', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaFor(true),
    });
  });

  afterEach(() => {
    useUserStore.setState({
      user: null,
      token: null,
      isAuthenticated: false,
      role: null,
    });
  });

  it('保持原有菜单顺序，当前路由高亮对应项', async () => {
    renderAt('/capacity');

    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.replace(/\s/g, ''))).toEqual(menuLabels);
    expect(screen.getByRole('menuitem', { name: '生产计划' })).toHaveClass('ant-menu-item-selected');
    expect(screen.queryByRole('menuitem', { name: '设置' })).not.toBeInTheDocument();
    expect(document.querySelector('.main-sider')).toBeTruthy();
  });

  it('点击菜单进入原来的页面', async () => {
    const user = userEvent.setup();
    renderAt('/capacity');

    await user.click(await screen.findByRole('menuitem', { name: '厂区' }));
    expect(await screen.findByText('厂区页')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '厂区' })).toHaveClass('ant-menu-item-selected');
  });

  it('选中态用淡青绿，而不是整块品牌色', () => {
    const css = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.css'), 'utf8');
    expect(appTheme.components?.Menu?.darkItemSelectedBg).toBe(navTone.selectedBg);
    expect(appTheme.components?.Menu?.darkItemHoverBg).toBe(navTone.hoverBg);
    expect(navTone.selectedBg).not.toBe(brand.teal);
    expect(css).toContain(navTone.selectedBg);
    expect(css).toContain(navTone.hoverBg);
    expect(css).not.toContain('translateX(4px)');
    expect(css).not.toContain('inset 3px 0 0');
  });
});

describe('MainLayout 手机抽屉', () => {
  beforeEach(() => {
    useUserStore.setState({
      user: { id: 'u1', username: '林可', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaFor(false),
    });
  });

  it('抽屉仍为 280 宽，菜单与桌面一致', async () => {
    const user = userEvent.setup();
    renderAt('/salary');

    expect(document.querySelector('.main-sider')).toBeNull();
    await user.click(screen.getByRole('button', { name: '打开菜单' }));

    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.replace(/\s/g, ''))).toEqual(menuLabels);
    expect(screen.getByRole('menuitem', { name: '工资' })).toHaveClass('ant-menu-item-selected');

    const wrapper = document.querySelector('.ant-drawer-content-wrapper') as HTMLElement | null;
    expect(wrapper?.style.width).toBe('280px');
    expect(screen.getByRole('button', { name: '关闭菜单' })).toBeInTheDocument();
  });
});
