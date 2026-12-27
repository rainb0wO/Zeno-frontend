import { useCallback, useEffect, useState } from 'react';
import { Button, ConfigProvider, Drawer, Dropdown, Grid, Layout, Menu, Modal, Select, Space, Typography, message } from 'antd';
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

const changelogRepositories = [
  {
    name: '前端',
    periods: [
      {
        name: '最新更新',
        features: [],
        fixes: ['电脑上左侧栏固定，滚动只发生在右侧功能页面。'],
      },
      {
        name: '往期',
        features: [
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
        ],
        fixes: [
          '顶栏用户下拉菜单点击后无法再打开。',
          '异常计件核对时，记录定位不准。',
        ],
      },
    ],
  },
  {
    name: '后端',
    periods: [
      {
        name: '最新更新',
        features: [],
        fixes: ['工资计算统一按生产计划里各工序的单价。'],
      },
      {
        name: '往期',
        features: [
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
        ],
        fixes: [
          '注册缺少字段时，不再报服务器错误，改为明确提示。',
          '注册密码改为至少 8 位，并且同时包含字母和数字。',
        ],
      },
    ],
  },
] as const;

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
  const { user, clearAuth } = useUserStore();
  const { role, canWriteCore } = useAccess();
  const { factories, currentFactory, setFactories, setCurrentFactory } = useFactoryStore();
  const isPlatformAdmin = (user?.role || '').toUpperCase() === 'SUPER_ADMIN';
  const canViewChangelog = Boolean(user?.id && ['ADMIN', 'SUPER_ADMIN'].includes((user.role || '').toUpperCase()));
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
    if (!canViewChangelog) return;
    setChangelogOpen(true);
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
          {canViewChangelog && versionEntry}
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
          {canViewChangelog && versionEntry}
        </Drawer>
      )}
      <Modal
        title="更新记录"
        open={canViewChangelog && changelogOpen}
        onCancel={() => setChangelogOpen(false)}
        footer={null}
        width={520}
        zIndex={1100}
        className="changelog-modal"
        closable={{ 'aria-label': '关闭更新记录' }}
      >
        <p className="changelog-current-version">当前版本：测试版 v0.4.2</p>
        {changelogRepositories.map((repository) => (
          <section className="changelog-repository" key={repository.name}>
            <h3>{repository.name}</h3>
            {repository.periods.map((period) => (
              <article className="changelog-period" key={period.name}>
                <h4>{period.name}</h4>
                <div className="changelog-category">
                  <h5>功能实现：</h5>
                  <ul>{period.features.length
                    ? period.features.map((feature) => <li key={feature}>{feature}</li>)
                    : <li>无</li>}
                  </ul>
                </div>
                <div className="changelog-category">
                  <h5>漏洞修复：</h5>
                  <ul>{period.fixes.length
                    ? period.fixes.map((fix) => <li key={fix}>{fix}</li>)
                    : <li>无</li>}
                  </ul>
                </div>
              </article>
            ))}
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
