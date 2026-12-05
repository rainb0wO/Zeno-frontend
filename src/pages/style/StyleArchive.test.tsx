import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFactoryStore } from '../../stores/factoryStore';
import { useUserStore } from '../../stores/userStore';
import StyleArchive from './StyleArchive';
import StyleDetail from './StyleDetail';

const list = vi.hoisted(() => vi.fn());
const get = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
const update = vi.hoisted(() => vi.fn());
const remove = vi.hoisted(() => vi.fn());
const copy = vi.hoisted(() => vi.fn());
const uploadThumbnail = vi.hoisted(() => vi.fn());

vi.mock('../../services/style', () => ({
  styleApi: {
    list: (...args: unknown[]) => list(...args),
    get: (...args: unknown[]) => get(...args),
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
    remove: (...args: unknown[]) => remove(...args),
    copy: (...args: unknown[]) => copy(...args),
    uploadThumbnail: (...args: unknown[]) => uploadThumbnail(...args),
  },
}));

const withImage = {
  id: 's1',
  styleNumber: 'ZC-01',
  name: '圆领T恤',
  thumbnailUrl: '/api/styles/files/0123456789abcdef0123456789abcdef.png',
  archivedAt: '2026-12-04T16:30:00.000Z',
  processCount: 2,
};

const withoutImage = {
  id: 's2',
  styleNumber: 'ZC-02',
  name: '连帽卫衣',
  thumbnailUrl: null,
  archivedAt: '2026-11-02T01:00:00.000Z',
  processCount: 0,
};

const detail = {
  ...withImage,
  processes: [
    { id: 'p1', name: '裁剪', description: '按纸样', unitPrice: 1.5, sortOrder: 0 },
    { id: 'p2', name: '缝合', description: null, unitPrice: 0, sortOrder: 1 },
  ],
};

function renderArchive() {
  return render(
    <ConfigProvider locale={zhCN} theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/styles']}>
          <Routes>
            <Route path="/styles" element={<StyleArchive />} />
            <Route path="/styles/:id" element={<StyleDetail />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

function signIn(role: string) {
  useFactoryStore.setState({ currentFactory: { id: 'f1', name: '一厂' }, factories: [] });
  useUserStore.setState({
    user: { id: 'u1', username: 'demo', role, factoryId: 'f1' },
    token: 'token',
    isAuthenticated: true,
    role: role as 'ADMIN',
  });
}

describe('款式工艺档案卡片', () => {
  beforeEach(() => {
    list.mockReset();
    get.mockReset();
    create.mockReset();
    update.mockReset();
    remove.mockReset();
    copy.mockReset();
    uploadThumbnail.mockReset();
    list.mockResolvedValue([withImage, withoutImage]);
    get.mockResolvedValue(detail);
    signIn('ADMIN');
  });

  it('shows 款名, 款号, 存档日期, and a thumbnail when the style has one', async () => {
    renderArchive();

    const cards = await screen.findAllByTestId('style-card');
    expect(cards).toHaveLength(2);

    const pictured = cards[0];
    expect(pictured).toHaveTextContent('圆领T恤');
    expect(pictured).toHaveTextContent('款号');
    expect(pictured).toHaveTextContent('ZC-01');
    expect(pictured).toHaveTextContent('存档日期');
    expect(pictured).toHaveTextContent('2026-12-05');
    expect(within(pictured).getByRole('img', { name: '圆领T恤的缩略图' })).toHaveAttribute(
      'src',
      '/api/styles/files/0123456789abcdef0123456789abcdef.png',
    );

    const plain = cards[1];
    expect(plain).toHaveTextContent('连帽卫衣');
    expect(plain).toHaveTextContent('ZC-02');
    expect(plain).toHaveTextContent('2026-11-02');
    expect(within(plain).getByText('无缩略图')).toBeInTheDocument();
    expect(within(plain).queryByRole('img')).not.toBeInTheDocument();
  });

  it('hides create, edit, copy, delete, and upload from members who cannot write', async () => {
    const user = userEvent.setup();
    signIn('HR');
    const hrView = renderArchive();
    expect(await screen.findByText('圆领T恤')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新建款式' })).not.toBeInTheDocument();
    hrView.unmount();

    signIn('USER');
    renderArchive();

    expect(await screen.findByText('圆领T恤')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新建款式' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '编辑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '复制' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '删除' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /圆领T恤/ }));
    expect(await screen.findByRole('heading', { name: '圆领T恤' })).toBeInTheDocument();
    expect(screen.getByText('裁剪')).toBeInTheDocument();
    expect(screen.getByText('单价 1.50 元')).toBeInTheDocument();
    expect(screen.queryByLabelText('上传缩略图')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '编辑' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '复制' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '删除' })).not.toBeInTheDocument();
  });

  it('lets a manager copy a style with a new 款号 and keep the source name', async () => {
    const user = userEvent.setup();
    signIn('MANAGER');
    renderArchive();
    const card = (await screen.findAllByTestId('style-card'))[0];
    expect(within(card).getByRole('button', { name: '编辑' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: '删除' })).toBeInTheDocument();
    copy.mockResolvedValue({ message: '款式已复制', style: { ...detail, id: 's9' } });

    await user.click(within(card).getByRole('button', { name: '复制' }));
    await user.type(screen.getByLabelText('新款号'), 'ZC-09');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(copy).toHaveBeenCalledWith('s1', { styleNumber: 'ZC-09' });
    expect(copy.mock.calls[0][1]).not.toHaveProperty('name');
  });

  it('does not upload or create when the thumbnail is larger than 2MB', async () => {
    const user = userEvent.setup();
    renderArchive();
    await user.click(await screen.findByRole('button', { name: '新建款式' }));
    await user.type(screen.getByLabelText('款号'), 'ZC-09');
    await user.type(screen.getByLabelText('款名'), '新款风衣');
    const oversized = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('缩略图'), oversized);

    expect(screen.getByText('缩略图不能超过 2MB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
    expect(create).not.toHaveBeenCalled();
    expect(uploadThumbnail).not.toHaveBeenCalled();
  });
});
