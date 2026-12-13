import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider, message } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from '../components/ProtectedRoute';
import { ApiError } from '../domain/apiEnvelope';
import { aiConfigApi } from '../services/aiConfig';
import { useUserStore } from '../stores/userStore';
import AiSettings from './AiSettings';

vi.mock('../services/aiConfig', () => ({
  aiConfigApi: {
    get: vi.fn(),
    update: vi.fn(),
  },
}));

function renderSettings() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/ai-settings']}>
          <Routes>
            <Route
              path="/ai-settings"
              element={
                <ProtectedRoute requiredRole="SUPER_ADMIN">
                  <AiSettings />
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

describe('智能体密钥设置', () => {
  beforeEach(() => {
    vi.mocked(aiConfigApi.get).mockReset();
    vi.mocked(aiConfigApi.update).mockReset();
  });

  it('only lets SUPER_ADMIN see and submit key settings', async () => {
    const user = userEvent.setup();
    vi.mocked(aiConfigApi.get).mockResolvedValue({
      hasApiKey: true,
      apiKey: '****1234',
      provider: 'qwen',
      apiUrl: '',
      enabled: true,
    });
    vi.mocked(aiConfigApi.update).mockResolvedValue({
      message: '智能体密钥已保存',
      hasApiKey: true,
      apiKey: '****',
    });
    useUserStore.setState({
      user: { id: 'u1', username: '平台管理员', role: 'SUPER_ADMIN', factoryId: null },
      token: 'token',
      isAuthenticated: true,
      role: 'SUPER_ADMIN',
    });

    renderSettings();
    expect(await screen.findByRole('heading', { name: '智能体密钥设置' })).toBeInTheDocument();
    expect(screen.getByText('当前密钥：****1234')).toBeInTheDocument();

    await user.type(screen.getByLabelText('API 密钥'), 'new-secret');
    await user.click(screen.getByRole('button', { name: '保存配置' }));

    expect(aiConfigApi.update).toHaveBeenCalledWith({
      provider: 'qwen',
      apiKey: 'new-secret',
    });
  });

  it.each(['ADMIN', 'MANAGER', 'HR', 'USER'] as const)(
    'does not allow %s to enter the key settings page',
    (role) => {
      useUserStore.setState({
        user: { id: 'u1', username: 'other', role, factoryId: 'f1' },
        token: 'token',
        isAuthenticated: true,
        role,
      });
      renderSettings();
      expect(screen.queryByRole('heading', { name: '智能体密钥设置' })).not.toBeInTheDocument();
      expect(screen.getByText('你的角色不能访问这个页面')).toBeInTheDocument();
      expect(aiConfigApi.get).not.toHaveBeenCalled();
    },
  );

  it('shows the backend 403 Chinese prompt', async () => {
    const user = userEvent.setup();
    vi.mocked(aiConfigApi.get).mockResolvedValue({
      hasApiKey: false,
      apiKey: '',
      provider: 'qwen',
      apiUrl: '',
      enabled: false,
    });
    vi.mocked(aiConfigApi.update).mockRejectedValue(
      new ApiError('只有平台管理员可以更改智能体密钥', 403, 403),
    );
    const errorToast = vi.spyOn(message, 'error').mockImplementation(() => ({}) as never);
    useUserStore.setState({
      user: { id: 'u1', username: '平台管理员', role: 'SUPER_ADMIN', factoryId: null },
      token: 'token',
      isAuthenticated: true,
      role: 'SUPER_ADMIN',
    });

    renderSettings();
    await user.type(await screen.findByLabelText('API 密钥'), 'test-key');
    await user.click(screen.getByRole('button', { name: '保存配置' }));
    expect(await screen.findByText('只有平台管理员可以更改智能体密钥')).toBeInTheDocument();
    expect(errorToast).toHaveBeenCalledWith('只有平台管理员可以更改智能体密钥');
    errorToast.mockRestore();
  });
});
