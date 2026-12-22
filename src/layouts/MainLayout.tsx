import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, ConfigProvider, Drawer, Dropdown, Empty, Grid, Layout, Menu, Modal, Select, Space, Spin, Typography, message } from 'antd';
import {
  ApartmentOutlined,
  AuditOutlined,
  BuildOutlined,
  DollarOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  TeamOutlined,
  UserOutlined,
  BarChartOutlined,
  FundOutlined,
  SkinOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import GettingStarted from '../components/GettingStarted';
import { guidePathForLocation, guides } from '../guides';
import { authApi } from '../services/auth';
import { factoryApi } from '../services/factory';
import { pieceWorkApi } from '../services/pieceWork';
import { useFactoryStore } from '../stores/factoryStore';
import { useUserStore } from '../stores/userStore';
import { BrandLockup, BrandMark } from '../components/BrandLockup';
import { useAccess } from '../hooks/useAccess';
import { brand, navTone } from '../theme';
import { changelogApi, type ChangelogGroups } from '../services/changelog';
import './MainLayout.css';

const { Header, Sider, Content } = Layout;
const { Title } = Typography;

const ROLE_LABEL: Record<string, string> = {
  ADMIN: '管理员',
  MANAGER: '经理',
  HR: '人事',
  USER: '员工',
  SUPER_ADMIN: '超级管理员',
};

function roleLabel(role?: string): string {
  if (!role) return '';
  return ROLE_LABEL[role.toUpperCase()] || role;
}

const menuItems = [
  { key: '/dashboard', label: '生产看板', icon: <FundOutlined aria-hidden /> },
  { key: '/factory', label: '厂区', icon: <BuildOutlined aria-hidden /> },
  { key: '/department', label: '部门', icon: <ApartmentOutlined aria-hidden /> },
  { key: '/personnel', label: '员工', icon: <TeamOutlined aria-hidden /> },
  { key: '/styles', label: '款式工艺档案', icon: <SkinOutlined aria-hidden /> },
  { key: '/capacity', label: '生产计划', icon: <BarChartOutlined aria-hidden /> },
  { key: '/piece-work-review', label: '计件异常核对', icon: <AuditOutlined aria-hidden /> },
  { key: '/salary', label: '工资', icon: <DollarOutlined aria-hidden /> },
];

const MainLayout = () => {
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();
  const location = useLocation();
  const guidePath = guidePathForLocation(location.pathname);
  const guide = guidePath ? guides[guidePath] : undefined;
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [changelog, setChangelog] = useState<ChangelogGroups | null>(null);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogError, setChangelogError] = useState(false);
  const { user, clearAuth } = useUserStore();
  const { role, canWriteCore } = useAccess();
  const { factories, currentFactory, setFactories, setCurrentFactory } = useFactoryStore();
  const isPlatformAdmin = (user?.role || '').toUpperCase() === 'SUPER_ADMIN';
  const [verificationAccessKey, setVerificationAccessKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (canWriteCore || isPlatformAdmin || !currentFactory?.id) return () => { active = false; };
    const accessKey = `${user?.id ?? ''}:${currentFactory.id}:${role ?? ''}`;
    pieceWorkApi.listVerification(true)
      .then(({ items }) => {
        if (active) setVerificationAccessKey(items.length > 0 ? accessKey : null);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [canWriteCore, currentFactory?.id, isPlatformAdmin, role, user?.id]);

  useEffect(() => {
    let alive = true;
    factoryApi.list()
      .then((list) => {
        if (!alive) return;
        setFactories(list);
        const preferred = list.find((item) => item.id === user?.factoryId) || list[0];
        if (preferred) setCurrentFactory(preferred);
      })
      .catch(() => {
        if (alive) message.error('厂区列表加载失败');
      });
    return () => { alive = false; };
  }, [user?.factoryId, setFactories, setCurrentFactory]);

  useEffect(() => {
    if (!changelogOpen) return;
    let alive = true;
    changelogApi.list()
      .then((result) => {
        if (alive) setChangelog(result);
      })
      .catch(() => {
        if (alive) setChangelogError(true);
      })
      .finally(() => {
        if (alive) setChangelogLoading(false);
      });
    return () => { alive = false; };
  }, [changelogOpen]);

  const switchFactory = useCallback(async (factoryId: string) => {
    const factory = factories.find((item) => item.id === factoryId);
    if (!factory) return;
    try {
      const result = await authApi.switchFactory(factoryId);
      if (result.user) useUserStore.getState().setUser(result.user);
      else useUserStore.getState().updateFactoryId(result.factoryId);
      setCurrentFactory(factory);
      message.success(result.message || `已切换到${factory.name}`);
    } catch {
      message.error('切换厂区失败');
    }
  }, [factories, setCurrentFactory]);

  const logout = () => {
    void authApi.logout().finally(() => {
      clearAuth();
    });
  };

  const onMenuClick = ({ key }: { key: string }) => {
    navigate(key);
    setDrawerOpen(false);
  };

  const openChangelog = () => {
    setChangelogOpen(true);
    setChangelogLoading(true);
    setChangelogError(false);
  };

  const selected = menuItems.find((item) => location.pathname === item.key || location.pathname.startsWith(`${item.key}/`))?.key;
  const accessKey = `${user?.id ?? ''}:${currentFactory?.id ?? ''}:${role ?? ''}`;
  const canReviewPieceWork = canWriteCore || isPlatformAdmin || verificationAccessKey === accessKey;
  const visibleMenuItems = canReviewPieceWork
    ? menuItems
    : menuItems.filter((item) => item.key !== '/piece-work-review');

  const menu = (
    <Menu
      className="mobile-nav"
      theme="light"
      mode="inline"
      selectedKeys={selected ? [selected] : []}
      items={visibleMenuItems}
      onClick={onMenuClick}
    />
  );

  const versionEntry = (
    <button className="version-entry" type="button" onClick={openChangelog}>
      更新记录
    </button>
  );

  return (
    <Layout className="main-layout">
      {screens.lg && (
        <Sider collapsible collapsed={collapsed} trigger={null} width={220} className="main-sider" theme="light">
          <div className="logo-container">
            {collapsed ? <BrandMark variant="light" /> : <BrandLockup variant="light" />}
          </div>
          <Menu theme="light" mode="inline" selectedKeys={selected ? [selected] : []} items={visibleMenuItems} onClick={onMenuClick} className="main-menu" />
          {versionEntry}
        </Sider>
      )}
      {!screens.lg && (
        <Drawer
          className="nav-drawer"
          style={{ background: navTone.bg }}
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          size={280}
          closable={{ placement: 'end', 'aria-label': '关闭菜单' }}
          title={<BrandLockup variant="light" />}
          styles={{
            header: {
              paddingTop: 'max(16px, env(safe-area-inset-top))',
              paddingBottom: 12,
              paddingInlineStart: 20,
              paddingInlineEnd: 8,
              background: navTone.bg,
              color: brand.text,
              borderBottom: `1px solid ${navTone.line}`,
            },
            body: {
              padding: 0,
              paddingBottom: 'env(safe-area-inset-bottom)',
              background: navTone.bg,
            },
          }}
        >
          {menu}
          {versionEntry}
        </Drawer>
      )}
      <Modal
        title="更新记录"
        open={changelogOpen}
        onCancel={() => setChangelogOpen(false)}
        footer={null}
        width={520}
        zIndex={1100}
        className="changelog-modal"
        closable={{ 'aria-label': '关闭更新记录' }}
      >
        {changelogLoading ? <Spin className="changelog-loading" /> : null}
        {changelogError ? <Alert type="error" showIcon message="更新记录加载失败，请稍后重试。" /> : null}
        {!changelogLoading && !changelogError && changelog && (
          <>
            {(['frontend', 'backend'] as const).map((repository) => (
              <section className="changelog-repository" key={repository}>
                <h3>{repository === 'frontend' ? '前端' : '后端'}</h3>
                {changelog[repository].length ? changelog[repository].map((entry) => (
                  <article className="changelog-entry" key={`${entry.version}-${entry.updatedAt}`}>
                    <h4>版本 {entry.version}</h4>
                    <p className="changelog-time">更新时间：{entry.updatedAt}（上海时间）</p>
                    <p>{entry.changes}</p>
                  </article>
                )) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无更新记录" />}
              </section>
            ))}
          </>
        )}
      </Modal>
      <Layout className="main-content-wrapper">
        <Header className="main-header">
          <Button
            type="text"
            className="menu-toggle"
            aria-label={screens.lg ? (collapsed ? '展开侧栏' : '收起侧栏') : '打开菜单'}
            icon={screens.lg ? (collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />) : <MenuUnfoldOutlined />}
            onClick={() => (screens.lg ? setCollapsed((value) => !value) : setDrawerOpen(true))}
          />
          <div className="header-left">
            <Title level={4} className="app-title">{screens.md ? 'ZHONG CHENG 忠程协同' : '忠程协同'}</Title>
            <Select
              value={currentFactory?.id}
              placeholder="厂区"
              className="factory-select"
              options={factories.map((factory) => ({ value: factory.id, label: factory.name }))}
              onChange={switchFactory}
            />
          </div>
          <Space className="header-right">
            {/* antd 6.1.0 的水波纹层会盖住按钮，点一次后悬停再也打不开。只关掉这一颗。 */}
            <ConfigProvider wave={{ disabled: true }}>
              <Dropdown
                menu={{
                  items: [
                    { key: 'settings', label: '个人设置', icon: <UserOutlined /> },
                    ...(isPlatformAdmin
                      ? [{ key: 'ai-settings', label: '智能体密钥设置', icon: <SettingOutlined /> }]
                      : []),
                    { key: 'logout', label: '退出登录', icon: <LogoutOutlined />, danger: true },
                  ],
                  onClick: ({ key }) => {
                    if (key === 'logout') logout();
                    if (key === 'settings') navigate('/personal-settings');
                    if (key === 'ai-settings') navigate('/ai-settings');
                  },
                }}
              >
                <Button type="primary" className="user-menu-button" icon={<UserOutlined />}>
                  <span className="user-menu-label">
                    {screens.md ? `${user?.username || '用户'}（${roleLabel(user?.role)}）` : (user?.username || '用户')}
                  </span>
                </Button>
              </Dropdown>
            </ConfigProvider>
          </Space>
        </Header>
        <Content className="main-content">
          {user?.id && guide && guidePath && (
            <GettingStarted
              key={`${user.id}:${guidePath}`}
              guide={guide}
              storageKey={`zeno-guide-${user.id}-${guidePath}`}
              role={role}
              canReview={canReviewPieceWork}
            />
          )}
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;
