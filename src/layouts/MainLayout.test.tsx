import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MainLayout from './MainLayout';
import { appTheme, brand, navTone } from '../theme';
import { useUserStore } from '../stores/userStore';
import { useFactoryStore } from '../stores/factoryStore';
import { authApi } from '../services/auth';
import { changelogApi } from '../services/changelog';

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

vi.mock('../services/changelog', () => ({
  changelogApi: {
    list: vi.fn(async () => ({
      frontend: [{ version: 'a1b2c3d', updatedAt: '2026-12-13 22:00', changes: '前端提交内容' }],
      backend: [{ version: 'e4f5a6b', updatedAt: '2026-12-13 21:00', changes: '后端提交内容' }],
    })),
  },
}));

const menuLabels = ['生产看板', '厂区', '部门', '员工', '款式工艺档案', '生产计划', '计件异常核对', '工资'];
const verificationList = vi.hoisted(() => vi.fn(async () => ({ items: [], note: '' })));

vi.mock('../services/pieceWork', () => ({
  pieceWorkApi: {
    listVerification: (...args: unknown[]) => verificationList(...args),
  },
}));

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
              <Route path="factory/:id" element={<div>厂区详情页</div>} />
              <Route path="department" element={<div>部门页</div>} />
              <Route path="personnel" element={<div>员工页</div>} />
              <Route path="personnel/:id" element={<div>员工详情页</div>} />
              <Route path="styles" element={<div>款式页</div>} />
              <Route path="styles/:id" element={<div>款式详情页</div>} />
              <Route path="capacity" element={<div>计划页</div>} />
              <Route path="capacity/:id" element={<div>计划详情页</div>} />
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
    localStorage.clear();
    verificationList.mockReset();
    verificationList.mockResolvedValue({ items: [], note: '' });
    useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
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
    const sider = document.querySelector('.main-sider');
    expect(sider).toBeTruthy();
    expect(sider).toHaveClass('ant-layout-sider-light');
    expect(sider).not.toHaveClass('ant-layout-sider-dark');
    const menu = document.querySelector('.main-menu');
    expect(menu).toHaveClass('ant-menu-light');
    expect(menu).not.toHaveClass('ant-menu-dark');
    expect(sider?.querySelector('.brand-lockup img')).toHaveAttribute('src', '/brand/lockup-light/lockup.png');
  });

  it('shows verification navigation to group leaders when the filtered list contains their anomalies', async () => {
    useUserStore.setState({
      user: { id: 'u1', username: '组长', role: 'USER', factoryId: 'f1' },
      role: 'USER',
    });
    verificationList.mockResolvedValueOnce({ items: [{ fingerprint: 'fp1' }], note: '' });
    renderAt('/capacity');
    expect(await screen.findByRole('menuitem', { name: '计件异常核对' })).toBeInTheDocument();
  });

  it('hides verification navigation from non-reviewers when their filtered list is empty', async () => {
    useUserStore.setState({
      user: { id: 'u1', username: '员工', role: 'USER', factoryId: 'f1' },
      role: 'USER',
    });
    renderAt('/capacity');
    expect(await screen.findByRole('menuitem', { name: '生产计划' })).toBeInTheDocument();
    expect(verificationList).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('menuitem', { name: '计件异常核对' })).not.toBeInTheDocument();
  });

  it('shows verification navigation to managers even when there are no anomalies', async () => {
    useUserStore.setState({
      user: { id: 'u2', username: '经理', role: 'MANAGER', factoryId: 'f1' },
      role: 'MANAGER',
    });
    renderAt('/capacity');
    expect(await screen.findByRole('menuitem', { name: '计件异常核对' })).toBeInTheDocument();
    expect(verificationList).not.toHaveBeenCalled();
  });

  it('shows verification navigation to platform administrators', async () => {
    useUserStore.setState({
      user: { id: 'u3', username: '平台管理员', role: 'SUPER_ADMIN', factoryId: 'f1' },
      role: 'SUPER_ADMIN',
    });
    renderAt('/capacity');
    expect(await screen.findByRole('menuitem', { name: '计件异常核对' })).toBeInTheDocument();
    expect(verificationList).not.toHaveBeenCalled();
  });

  it('点击菜单进入原来的页面', async () => {
    const user = userEvent.setup();
    renderAt('/capacity');

    expect(screen.getByRole('region', { name: '如何更好地操作『生产计划』页面' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '跳过引导' }));
    await user.click(await screen.findByRole('menuitem', { name: '厂区' }));
    expect(await screen.findByText('厂区页')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '厂区' })).toHaveClass('ant-menu-item-selected');
    expect(screen.getByRole('region', { name: '如何更好地操作『厂区』页面' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: '生产计划' }));
    expect(screen.queryByRole('region', { name: '如何更好地操作『生产计划』页面' })).not.toBeInTheDocument();
  });

  it('详情页带编号时显示对应引导', async () => {
    const detailPaths = [
      ['/factory/factory-1', '厂区详情'],
      ['/personnel/employee-1', '员工详情'],
      ['/styles/style-1', '款式详情'],
      ['/capacity/plan-1', '生产计划详情'],
    ];

    for (const [path, title] of detailPaths) {
      const { unmount } = renderAt(path);
      expect(await screen.findByRole('region', { name: `如何更好地操作『${title}』页面` })).toBeInTheDocument();
      unmount();
    }
  });

  it('详情页不同编号共用已读记录，第一批仍使用原路径记录键', async () => {
    const user = userEvent.setup();
    const firstDetail = renderAt('/factory/factory-1');
    await user.click(await screen.findByRole('button', { name: '跳过引导' }));
    expect(localStorage.getItem('zeno-guide-u1-/factory/:id-v1')).toBe('1');
    firstDetail.unmount();

    renderAt('/factory/factory-2');
    expect(screen.queryByRole('region', { name: '如何更好地操作『厂区详情』页面' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '不会用？点这里，我教你' })).toBeInTheDocument();
    expect(localStorage.getItem('zeno-guide-u1-/factory/factory-1-v1')).toBeNull();

    const firstBatch = renderAt('/capacity');
    await user.click(await screen.findByRole('button', { name: '跳过引导' }));
    expect(localStorage.getItem('zeno-guide-u1-/capacity-v1')).toBe('1');
    firstBatch.unmount();
  });

  it('收起后使用浅底上的深色图标', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    await user.click(await screen.findByRole('button', { name: '收起侧栏' }));
    expect(document.querySelector('.main-sider .brand-mark')).toHaveAttribute('src', '/brand/icon/icon.png');
  });

  it('桌面侧栏可打开更新记录', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    const entry = await screen.findByRole('button', { name: '更新记录' });
    expect(document.querySelector('.main-sider')).toContainElement(entry);
    await user.click(entry);

    const dialog = (await screen.findByText('更新记录', { selector: '.ant-modal-title' })).closest('[role="dialog"]') as HTMLElement;
    expect(within(dialog).getByRole('heading', { name: '前端' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: '后端' })).toBeInTheDocument();
    expect(within(dialog).getByText('版本 a1b2c3d')).toBeInTheDocument();
    expect(within(dialog).getByText('更新时间：2026-12-13 22:00（上海时间）')).toBeInTheDocument();
    expect(within(dialog).getByText('前端提交内容')).toBeInTheDocument();
    expect(within(dialog).getByText('版本 e4f5a6b')).toBeInTheDocument();
    expect(within(dialog).getByText('更新时间：2026-12-13 21:00（上海时间）')).toBeInTheDocument();
    expect(within(dialog).getByText('后端提交内容')).toBeInTheDocument();

    expect(within(dialog).getByRole('button', { name: '关闭更新记录' })).toBeInTheDocument();
  });

  it('收起侧栏后仍可打开更新记录', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    await user.click(screen.getByRole('button', { name: '收起侧栏' }));
    await user.click(screen.getByRole('button', { name: '更新记录' }));
    expect(await screen.findByText('更新记录', { selector: '.ant-modal-title' })).toBeInTheDocument();
  });

  it('侧栏是浅色底，文字用深色，选中是淡青绿而不是整块品牌色', () => {
    const css = readFileSync(join(process.cwd(), 'src/layouts/MainLayout.css'), 'utf8');
    expect(navTone.bg).toBe(brand.bg);
    expect(navTone.hoverBg).toBe(brand.canvas);
    expect(appTheme.components?.Layout?.siderBg).toBe(brand.bg);
    expect(appTheme.components?.Layout?.lightSiderBg).toBe(brand.bg);
    expect(appTheme.components?.Layout?.siderBg).not.toBe(brand.dark);
    expect(appTheme.components?.Menu?.itemColor).toBe(brand.textSecondary);
    expect(appTheme.components?.Menu?.itemHoverColor).toBe(brand.text);
    expect(appTheme.components?.Menu?.itemSelectedColor).toBe(brand.teal);
    expect(appTheme.components?.Menu?.itemSelectedBg).toBe(navTone.selectedBg);
    expect(appTheme.components?.Menu?.itemHoverBg).toBe(navTone.hoverBg);
    expect(appTheme.components?.Menu?.itemActiveBg).toBe(navTone.activeBg);
    expect(navTone.selectedBg).not.toBe(brand.teal);
    expect(navTone.selectedBg).toContain('15, 118, 110');
    expect(css).toContain(navTone.selectedBg);
    expect(css).toContain(navTone.selectedHoverBg);
    expect(css).toContain(navTone.hoverBg);
    expect(css).toContain(navTone.activeBg);
    expect(css).toContain(navTone.line);
    expect(css).toContain('var(--brand-bg)');
    expect(css).toContain('var(--brand-text)');
    expect(css).toContain('var(--brand-text-secondary)');
    expect(css).toContain('var(--brand-teal)');
    expect(css).not.toContain('var(--brand-dark)');
    expect(css).not.toContain('rgba(245, 245, 245');
    expect(css).not.toContain('translateX(4px)');
    expect(css).not.toContain('inset 3px 0 0');
  });
});

/** 浏览器命中测试会落在盖住按钮、且 pointer-events 不是 none 的层上。 */
function pointerBlocker(trigger: HTMLElement): HTMLElement | null {
  const blocker = [...trigger.querySelectorAll('div')].find((node) => getComputedStyle(node).pointerEvents !== 'none');
  return blocker ?? null;
}

/** 模拟真实悬停：事件发给最上层能接住指针的节点，而不是强行打在按钮上。 */
async function hoverUserMenu(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement) {
  const blocker = pointerBlocker(trigger);
  if (blocker) {
    fireEvent.pointerEnter(blocker);
    fireEvent.mouseEnter(blocker);
    return;
  }
  await user.hover(trigger);
}

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
}

async function expectUserMenuOpen(trigger: HTMLElement) {
  await waitFor(() => {
    expect(trigger).toHaveClass('ant-dropdown-open');
  });
  const menu = document.querySelector('.ant-dropdown-menu');
  expect(menu?.textContent).toContain('个人设置');
  expect(menu?.textContent).toContain('退出登录');
}

describe('MainLayout 顶栏用户菜单', () => {
  beforeEach(() => {
    useUserStore.setState({
      user: { id: 'u1', username: 'demo', role: 'ADMIN', factoryId: 'f1' },
      token: 'token',
      isAuthenticated: true,
      role: 'ADMIN',
    });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaFor(true),
    });
    // jsdom 没有布局，antd 会因此跳过水波纹。补上尺寸后，点击会走出和浏览器一样的遮罩。
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 160,
      height: 40,
      top: 8,
      left: 8,
      right: 168,
      bottom: 48,
      x: 8,
      y: 8,
      toJSON() { return {}; },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('悬停能打开，点击后不用刷新也能再次悬停打开', async () => {
    const user = userEvent.setup();
    renderAt('/dashboard');

    const trigger = screen.getByRole('button', { name: /demo（管理员）/ });
    await hoverUserMenu(user, trigger);
    await expectUserMenuOpen(trigger);

    await user.click(trigger);
    await flushFrame();
    expect(pointerBlocker(trigger)).toBeNull();

    await user.unhover(trigger);
    await waitFor(() => {
      expect(trigger).not.toHaveClass('ant-dropdown-open');
    });

    await hoverUserMenu(user, trigger);
    await expectUserMenuOpen(trigger);

    fireEvent.click(screen.getByRole('menuitem', { name: /退出登录/, hidden: true }));
    expect(authApi.logout).toHaveBeenCalledTimes(1);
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

    const drawer = document.querySelector('.nav-drawer') as HTMLElement | null;
    expect(drawer?.style.background).toBe('rgb(255, 255, 255)');
    expect(document.querySelector('.mobile-nav')).toHaveClass('ant-menu-light');
    expect(document.querySelector('.mobile-nav')).not.toHaveClass('ant-menu-dark');
    expect(document.querySelector('.nav-drawer .brand-lockup img')).toHaveAttribute('src', '/brand/lockup-light/lockup.png');
  });

  it('手机菜单底部的版本入口可打开更新记录', async () => {
    const user = userEvent.setup();
    renderAt('/salary');

    await user.click(screen.getByRole('button', { name: '打开菜单' }));
    const entry = await screen.findByRole('button', { name: '更新记录' });
    expect(document.querySelector('.nav-drawer')).toContainElement(entry);
    await user.click(entry);

    const dialog = (await screen.findByText('更新记录', { selector: '.ant-modal-title' })).closest('[role="dialog"]') as HTMLElement;
    expect(within(dialog).getByRole('heading', { name: '前端' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: '后端' })).toBeInTheDocument();
    expect(within(dialog).getByText('版本 a1b2c3d')).toBeInTheDocument();
    expect(within(dialog).getByText('更新时间：2026-12-13 22:00（上海时间）')).toBeInTheDocument();
    expect(within(dialog).getByText('前端提交内容')).toBeInTheDocument();
    expect(within(dialog).getByText('版本 e4f5a6b')).toBeInTheDocument();
    expect(within(dialog).getByText('更新时间：2026-12-13 21:00（上海时间）')).toBeInTheDocument();
    expect(within(dialog).getByText('后端提交内容')).toBeInTheDocument();
    expect(dialog.closest('.ant-modal-wrap')).toHaveStyle({ zIndex: '1100' });
    expect(changelogApi.list).toHaveBeenCalled();
  });
});
