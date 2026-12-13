import { apiGet, apiPut } from './http';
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
    const result = await apiGet<AiConfig>(endpoints.aiConfig);
    return {
      hasApiKey: result.hasApiKey === true,
      apiKey: typeof result.apiKey === 'string' ? result.apiKey : '',
      provider: typeof result.provider === 'string' ? result.provider : '',
      apiUrl: typeof result.apiUrl === 'string' ? result.apiUrl : '',
      enabled: result.enabled === true,
    };
  },

  update: async (input: UpdateAiConfigInput) => {
    const result = await apiPut<{ hasApiKey?: boolean; apiKey?: string }>(
      endpoints.aiConfig,
      input,
      { skipErrorToast: true },
    );
    return {
      message: result.message,
      hasApiKey: result.hasApiKey,
      apiKey: typeof result.apiKey === 'string' ? result.apiKey : '',
    };
  },
};
