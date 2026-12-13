import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aiConfigApi } from './aiConfig';
import { endpoints } from './endpoints';
import { apiGet, apiPut } from './http';

vi.mock('./http', () => ({
  apiGet: vi.fn(),
  apiPut: vi.fn(),
}));

describe('aiConfigApi', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPut).mockReset();
  });

  it('reads masked key status and submits only the key update fields', async () => {
    vi.mocked(apiGet).mockResolvedValue({
      code: 0,
      message: 'ok',
      hasApiKey: true,
      apiKey: '****1234',
      provider: 'qwen',
      apiUrl: '',
      enabled: true,
    });

    await expect(aiConfigApi.get()).resolves.toMatchObject({
      hasApiKey: true,
      apiKey: '****1234',
      provider: 'qwen',
    });
    expect(apiGet).toHaveBeenCalledWith(endpoints.aiConfig);

    vi.mocked(apiPut).mockResolvedValue({
      code: 0,
      message: '智能体密钥已保存',
      hasApiKey: true,
      apiKey: '****',
    });

    await aiConfigApi.update({ provider: 'qwen', apiKey: '****' });
    expect(apiPut).toHaveBeenCalledWith(
      endpoints.aiConfig,
      { provider: 'qwen', apiKey: '****' },
      { skipErrorToast: true },
    );
  });

  it('can submit an empty key to clear it', async () => {
    vi.mocked(apiPut).mockResolvedValue({
      code: 0,
      message: '智能体密钥已清除',
      hasApiKey: false,
      apiKey: '',
    });

    await aiConfigApi.update({ provider: 'qwen', apiKey: '' });
    expect(apiPut).toHaveBeenCalledWith(
      endpoints.aiConfig,
      { provider: 'qwen', apiKey: '' },
      { skipErrorToast: true },
    );
  });
});
