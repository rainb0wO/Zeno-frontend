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
    list: vi.fn(),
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

function expectChangelogCategory(
  repository: HTMLElement,
  periodName: string,
  categoryName: string,
  expectedItems: string[],
) {
  const period = within(repository).getByRole('heading', { name: periodName }).closest('.changelog-period') as HTMLElement;
  const category = within(period).getByRole('heading', { name: categoryName }).parentElement as HTMLElement;
  expect(within(category).getAllByRole('listitem').map((item) => item.textContent)).toEqual(expectedItems);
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
    expect(within(dialog).getByText('当前版本：测试版 v0.4.2')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('heading', { name: '最新更新' })).toHaveLength(2);
    expect(within(dialog).getAllByRole('heading', { name: '往期' })).toHaveLength(2);
    expect(within(dialog).getAllByRole('heading', { name: '功能实现：' })).toHaveLength(4);
    expect(within(dialog).getAllByRole('heading', { name: '漏洞修复：' })).toHaveLength(4);
    expect(within(dialog).queryByText(/提交内容|更新时间|版本 a1b2c3d|版本 e4f5a6b/)).not.toBeInTheDocument();

    const frontend = within(dialog).getByRole('heading', { name: '前端' }).closest('.changelog-repository') as HTMLElement;
    const backend = within(dialog).getByRole('heading', { name: '后端' }).closest('.changelog-repository') as HTMLElement;
    expectChangelogCategory(frontend, '最新更新', '功能实现：', ['无']);
    expectChangelogCategory(frontend, '最新更新', '漏洞修复：', ['电脑上左侧栏固定，滚动只发生在右侧功能页面。']);
    expectChangelogCategory(frontend, '往期', '功能实现：', [
      '可用用户名或手机号加密码登录和注册。',
      '小组可通过群入口填报产能，入口页有小助手和「今日不上班」。',
      '员工可查看、新增、编辑和看详情。',
      '部门可以管理，页面按组和岗位的树展示。',
      '可以切换厂区，查看厂区。',
      '生产计划里的工序可以插入、排序、删除，并填写各工序单价；单价可在列表里直接改。',
      '有款式工艺档案，新建生产计划时可以选择款式；已有工序时可以重新生成，确认后替换整表。',
      '仪表盘改为生产看板，四个指标卡同一行等宽等高；生产管理可以在手机浏览器里使用。',
      '可以查询工资和计件明细，工资汇总可实时预览员工工资。',
      '生产计划状态改为由系统判定；可以人工核对异常计件。',
      '报工页面更易读，并增加新手引导；九个功能页面和四类详情页各有自己的操作引导。',
      '左侧栏底部可以打开平台更新记录。',
      '对外品牌改为忠程协同，侧边栏改为浅色。',
    ]);
    expectChangelogCategory(frontend, '往期', '漏洞修复：', [
      '顶栏用户下拉菜单点击后无法再打开。',
      '异常计件核对时，记录定位不准。',
    ]);
    expectChangelogCategory(backend, '最新更新', '功能实现：', ['无']);
    expectChangelogCategory(backend, '最新更新', '漏洞修复：', ['工资计算统一按生产计划里各工序的单价。']);
    expectChangelogCategory(backend, '往期', '功能实现：', [
      '员工和部门的数据管理，以及登录认证。',
      '可以切换厂区，各厂区数据互相隔离。',
      '看板统计，考勤和员工列表支持分页。',
      '小组填报入口和每日产能填报；登录会话会限制设备数量。',
      '员工可以绑定登录账号。助手能按规则查询，并查出谁还没填。',
      '工序可以插入和排序，看板按计件显示完成度；每张生产计划的工序保存各自的单价。',
      '款式工艺档案；生产计划可以重新生成工序并替换。',
      '部门先按组和岗位返回，后来支持部门、组、岗位三级。',
      '工资查询和计件明细。',
      '提供只读的更新记录。',
      '按计件和上海日期自动判定生产计划状态。',
      '接入智能体生成工序，并支持改进模板。',
      '计件异常可以人工核对。',
      '生产计划可以记录尺码要求和收尾点数（后端接口已上线，前端目前没有对应页面）。',
      '工序名称简化，并按生产流程排序。',
    ]);
    expectChangelogCategory(backend, '往期', '漏洞修复：', [
      '注册缺少字段时，不再报服务器错误，改为明确提示。',
      '注册密码改为至少 8 位，并且同时包含字母和数字。',
    ]);
    expect(changelogApi.list).not.toHaveBeenCalled();

    expect(within(dialog).getByRole('button', { name: '关闭更新记录' })).toBeInTheDocument();
  });

  it('超级管理员可看到并打开桌面更新记录入口', async () => {
    useUserStore.setState({
      user: { id: 'u3', username: '平台管理员', role: 'SUPER_ADMIN', factoryId: 'f1' },
      role: 'SUPER_ADMIN',
    });
    const user = userEvent.setup();
    renderAt('/dashboard');

    await user.click(await screen.findByRole('button', { name: '更新记录' }));
    expect(await screen.findByText('当前版本：测试版 v0.4.2')).toBeInTheDocument();
  });

  it.each(['MANAGER', 'HR', 'USER'] as const)('%s 登录后桌面侧栏不显示更新记录', (role) => {
    useUserStore.setState({
      user: { id: 'u2', username: '普通用户', role, factoryId: 'f1' },
      role,
    });
    renderAt('/dashboard');

    expect(screen.queryByRole('button', { name: '更新记录' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('未登录时桌面侧栏不显示更新记录', () => {
    useUserStore.setState({ user: null, token: null, isAuthenticated: false, role: null });
    renderAt('/dashboard');

    expect(screen.queryByRole('button', { name: '更新记录' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
    expect(within(dialog).getByText('当前版本：测试版 v0.4.2')).toBeInTheDocument();
    expect(dialog.closest('.ant-modal-wrap')).toHaveStyle({ zIndex: '1100' });
    expect(changelogApi.list).not.toHaveBeenCalled();
  });

  it('超级管理员可看到并打开手机菜单更新记录入口', async () => {
    useUserStore.setState({
      user: { id: 'u3', username: '平台管理员', role: 'SUPER_ADMIN', factoryId: 'f1' },
      role: 'SUPER_ADMIN',
    });
    const user = userEvent.setup();
    renderAt('/salary');

    await user.click(screen.getByRole('button', { name: '打开菜单' }));
    await user.click(await screen.findByRole('button', { name: '更新记录' }));
    expect(await screen.findByText('当前版本：测试版 v0.4.2')).toBeInTheDocument();
  });

  it.each(['MANAGER', 'HR', 'USER'] as const)('%s 登录后手机菜单不显示更新记录', async (role) => {
    useUserStore.setState({
      user: { id: 'u2', username: '普通用户', role, factoryId: 'f1' },
      role,
    });
    const user = userEvent.setup();
    renderAt('/salary');

    await user.click(screen.getByRole('button', { name: '打开菜单' }));
    expect(screen.queryByRole('button', { name: '更新记录' })).not.toBeInTheDocument();
    expect(screen.queryByText('当前版本：测试版 v0.4.2')).not.toBeInTheDocument();
  });

  it('未登录时手机菜单不显示更新记录', async () => {
    useUserStore.setState({ user: null, token: null, isAuthenticated: false, role: null });
    const user = userEvent.setup();
    renderAt('/salary');

    await user.click(screen.getByRole('button', { name: '打开菜单' }));
    expect(screen.queryByRole('button', { name: '更新记录' })).not.toBeInTheDocument();
    expect(screen.queryByText('当前版本：测试版 v0.4.2')).not.toBeInTheDocument();
  });
});
