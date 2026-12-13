import { apiGetRaw, apiPutRaw } from './http';
import { endpoints } from './endpoints';

export interface AiConfig {
  hasApiKey: boolean;
  apiKey: string;
  provider: string;
  apiUrl: string;
  enabled: boolean;
}

export interface UpdateAiConfigInput {
  provider: 'qwen';
  apiKey?: string;
  enabled?: boolean;
  apiUrl?: string;
}

export const aiConfigApi = {
  get: async (): Promise<AiConfig> => {
    const response = await apiGetRaw<{ config?: Partial<AiConfig> }>(endpoints.aiConfig);
    const result = response.config ?? {};
    return {
      hasApiKey: result.hasApiKey === true,
      apiKey: typeof result.apiKey === 'string' ? result.apiKey : '',
      provider: typeof result.provider === 'string' ? result.provider : '',
      apiUrl: typeof result.apiUrl === 'string' ? result.apiUrl : '',
      enabled: result.enabled === true,
    };
  },

  update: async (input: UpdateAiConfigInput) => {
    const result = await apiPutRaw<{ message?: string }>(
      endpoints.aiConfig,
      input,
      { skipErrorToast: true },
    );
    return {
      message: typeof result.message === 'string' ? result.message : '',
    };
  },
};
