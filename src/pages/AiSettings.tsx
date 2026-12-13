import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Input, Space, Typography, message } from 'antd';
import { readErrorMessage } from '../domain/apiEnvelope';
import { aiConfigApi, type AiConfig } from '../services/aiConfig';

const emptyConfig: AiConfig = {
  hasApiKey: false,
  apiKey: '',
  provider: 'qwen',
  apiUrl: '',
  enabled: false,
};

const AiSettings = () => {
  const [config, setConfig] = useState<AiConfig>(emptyConfig);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form] = Form.useForm<{ apiKey?: string }>();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const value = await aiConfigApi.get();
      setConfig(value);
      form.resetFields();
    } catch (err) {
      setError(readErrorMessage(err, '智能体配置加载失败'));
    } finally {
      setLoading(false);
    }
  }, [form]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (apiKey?: string) => {
    const values = await form.validateFields();
    setSaving(true);
    setError('');
    try {
      const result = await aiConfigApi.update({
        provider: 'qwen',
        ...(apiKey !== undefined ? { apiKey } : (values.apiKey ? { apiKey: values.apiKey } : {})),
      });
      message.success(result.message || '智能体配置已保存');
      form.setFieldValue('apiKey', undefined);
      await load();
    } catch (err) {
      const text = readErrorMessage(err, '智能体配置保存失败');
      setError(text);
      message.error(text);
    } finally {
      setSaving(false);
    }
  };

  const clearKey = () => {
    void save('');
  };

  return (
    <div className="page-container">
      <div className="page-header"><h1>智能体密钥设置</h1></div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      <Card loading={loading}>
        <Typography.Paragraph type="secondary">
          当前密钥：{config.hasApiKey ? (config.apiKey || '****') : '未配置'}
        </Typography.Paragraph>
        <Typography.Paragraph type="secondary">
          服务商：{config.provider === 'qwen' ? '阿里云百炼' : (config.provider || '未设置')}
        </Typography.Paragraph>
        <Form form={form} layout="vertical">
          <Form.Item name="apiKey" label="API 密钥">
            <Input.Password
              autoComplete="off"
              placeholder={config.hasApiKey ? '留空保留原密钥；提交 **** 也会保留原密钥' : '请输入密钥'}
            />
          </Form.Item>
          <Space wrap>
            <Button type="primary" loading={saving} onClick={() => { void save(); }}>保存配置</Button>
            {config.hasApiKey && (
              <Button danger loading={saving} onClick={clearKey}>清除密钥</Button>
            )}
          </Space>
        </Form>
      </Card>
    </div>
  );
};

export default AiSettings;
