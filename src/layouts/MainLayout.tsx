import { useCallback, useEffect, useState } from 'react';
import { Button, ConfigProvider, Drawer, Dropdown, Grid, Layout, Menu, Modal, Select, Space, Typography, message } from 'antd';
import {
  ApartmentOutlined,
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
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../services/auth';
import { factoryApi } from '../services/factory';
import { useFactoryStore } from '../stores/factoryStore';
import { useUserStore } from '../stores/userStore';
import { BrandLockup, BrandMark } from '../components/BrandLockup';
import { brand, navTone } from '../theme';
import { changelog } from '../data/changelog';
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
  { key: '/salary', label: '工资', icon: <DollarOutlined aria-hidden /> },
];

const MainLayout = () => {
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const { user, clearAuth } = useUserStore();
  const { factories, currentFactory, setFactories, setCurrentFactory } = useFactoryStore();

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

  const selected = menuItems.find((item) => location.pathname === item.key || location.pathname.startsWith(`${item.key}/`))?.key;

  const menu = (
    <Menu
      className="mobile-nav"
      theme="light"
      mode="inline"
      selectedKeys={selected ? [selected] : []}
      items={menuItems}
      onClick={onMenuClick}
    />
  );

  const versionEntry = (
    <button className="version-entry" type="button" onClick={() => setChangelogOpen(true)}>
      版本 {changelog[0].version}
    </button>
  );

  return (
    <Layout className="main-layout">
      {screens.lg && (
        <Sider collapsible collapsed={collapsed} trigger={null} width={220} className="main-sider" theme="light">
          <div className="logo-container">
            {collapsed ? <BrandMark variant="light" /> : <BrandLockup variant="light" />}
          </div>
          <Menu theme="light" mode="inline" selectedKeys={selected ? [selected] : []} items={menuItems} onClick={onMenuClick} className="main-menu" />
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
        {changelog.map((entry) => (
          <section className="changelog-entry" key={entry.version}>
            <h3>版本 {entry.version}</h3>
            <p className="changelog-time">更新时间：{entry.updatedAt}（上海时间）</p>
            <ul>{entry.changes.map((change) => <li key={change}>{change}</li>)}</ul>
          </section>
        ))}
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
                    { key: 'logout', label: '退出登录', icon: <LogoutOutlined />, danger: true },
                  ],
                  onClick: ({ key }) => {
                    if (key === 'logout') logout();
                    if (key === 'settings') navigate('/personal-settings');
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
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;
