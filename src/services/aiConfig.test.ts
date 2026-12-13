import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aiConfigApi } from './aiConfig';
import { endpoints } from './endpoints';
import { apiGetRaw, apiPutRaw } from './http';

vi.mock('./http', () => ({
  apiGetRaw: vi.fn(),
  apiPutRaw: vi.fn(),
}));

describe('aiConfigApi', () => {
  beforeEach(() => {
    vi.mocked(apiGetRaw).mockReset();
    vi.mocked(apiPutRaw).mockReset();
  });

  it('reads masked key status and submits only the key update fields', async () => {
    vi.mocked(apiGetRaw).mockResolvedValue({
      config: {
        hasApiKey: true,
        apiKey: '****1234',
        provider: 'qwen',
        apiUrl: '',
        enabled: true,
      },
    });

    await expect(aiConfigApi.get()).resolves.toMatchObject({
      hasApiKey: true,
      apiKey: '****1234',
      provider: 'qwen',
    });
    expect(apiGetRaw).toHaveBeenCalledWith(endpoints.aiConfig);

    vi.mocked(apiPutRaw).mockResolvedValue({
      message: '智能体密钥已保存',
    });

    await aiConfigApi.update({ provider: 'qwen', apiKey: '****' });
    expect(apiPutRaw).toHaveBeenCalledWith(
      endpoints.aiConfig,
      { provider: 'qwen', apiKey: '****' },
      { skipErrorToast: true },
    );
  });

  it('can submit an empty key to clear it', async () => {
    vi.mocked(apiPutRaw).mockResolvedValue({
      message: '智能体密钥已清除',
    });

    await aiConfigApi.update({ provider: 'qwen', apiKey: '' });
    expect(apiPutRaw).toHaveBeenCalledWith(
      endpoints.aiConfig,
      { provider: 'qwen', apiKey: '' },
      { skipErrorToast: true },
    );
  });
});
