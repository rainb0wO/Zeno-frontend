import { useState } from 'react';
import { Button, Form, Input, Modal, Space, message } from 'antd';
import { formatUnitPrice, unitPriceError } from '../../domain/unitPrice';
import {
  styleCopyBody,
  styleCreateBody,
  styleNameError,
  styleNumberError,
  styleProcessesFromDrafts,
  styleUpdateBody,
  thumbnailFileError,
  type StyleFormSubmit,
  type StyleProcessDraft,
} from '../../domain/styleArchive';
import type { StyleDetail, StyleSummary } from '../../services/style';

type FormMode = 'create' | 'edit' | 'copy';

interface FormValues {
  styleNumber: string;
  name?: string;
  processes?: StyleProcessDraft[];
}

const unitPriceFieldRule = {
  validator: async (_rule: unknown, value: unknown) => {
    const text = unitPriceError(value);
    if (text) throw new Error(text);
  },
};

function seedProcesses(style?: StyleDetail): StyleProcessDraft[] {
  return (style?.processes ?? []).map((step) => ({
    name: step.name,
    description: step.description ?? '',
    unitPrice: formatUnitPrice(step.unitPrice),
  }));
}

export default function StyleFormModal({
  mode,
  open,
  saving,
  style,
  onCancel,
  onSubmit,
}: {
  mode: FormMode | null;
  open: boolean;
  saving: boolean;
  style?: StyleDetail | StyleSummary | null;
  onCancel: () => void;
  onSubmit: (result: StyleFormSubmit) => Promise<void>;
}) {
  return (
    <Modal
      title={mode === 'copy' ? '复制款式' : mode === 'edit' ? '编辑款式' : '新建款式'}
      open={open}
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
      width="min(720px, calc(100vw - 32px))"
    >
      {open && mode && (
        <StyleFormBody
          key={`${mode}:${style && 'id' in style ? style.id : 'new'}`}
          mode={mode}
          saving={saving}
          style={style}
          onCancel={onCancel}
          onSubmit={onSubmit}
        />
      )}
    </Modal>
  );
}

function StyleFormBody({
  mode,
  saving,
  style,
  onCancel,
  onSubmit,
}: {
  mode: FormMode;
  saving: boolean;
  style?: StyleDetail | StyleSummary | null;
  onCancel: () => void;
  onSubmit: (result: StyleFormSubmit) => Promise<void>;
}) {
  const [form] = Form.useForm<FormValues>();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const detail = style && 'processes' in style ? style : null;
  const sourceName = style?.name;
  const initialValues: FormValues = mode === 'copy'
    ? { styleNumber: '', name: '' }
    : {
        styleNumber: style?.styleNumber ?? '',
        name: style?.name ?? '',
        processes: seedProcesses(detail ?? undefined),
      };

  const finish = (values: FormValues) => {
    if (mode === 'copy') {
      const numberError = styleNumberError(values.styleNumber, '请填写新款号');
      const nameError = values.name?.trim() ? styleNameError(values.name) : null;
      if (numberError || nameError) {
        message.error(numberError || nameError || '请检查款式');
        return;
      }
      void onSubmit({ intent: 'copy', ...styleCopyBody(values.styleNumber, values.name) });
      return;
    }
    const numberError = styleNumberError(values.styleNumber);
    const nameError = styleNameError(values.name);
    if (numberError || nameError) {
      message.error(numberError || nameError || '请检查款式');
      return;
    }
    if (mode === 'create' && file) {
      const invalid = thumbnailFileError(file);
      if (invalid) {
        setFileError(invalid);
        return;
      }
    }
    if (mode === 'create' && fileError) return;
    const parsed = styleProcessesFromDrafts(values.processes);
    if (!parsed.ok) {
      message.error(parsed.message);
      return;
    }
    if (mode === 'edit') {
      void onSubmit({
        intent: 'edit',
        ...styleUpdateBody({
          styleNumber: values.styleNumber,
          name: values.name || '',
          processes: parsed.processes,
        }),
      });
      return;
    }
    void onSubmit({
      intent: 'create',
      ...styleCreateBody({
        styleNumber: values.styleNumber,
        name: values.name || '',
        processes: parsed.processes,
      }),
      file,
    });
  };

  return (
    <Form form={form} layout="vertical" initialValues={initialValues} onFinish={finish}>
      {mode === 'copy' && sourceName && (
        <p>从「{sourceName}」复制工序、默认单价和已有缩略图。新款会有自己的存档日期。</p>
      )}
      <Form.Item
        name="styleNumber"
        label={mode === 'copy' ? '新款号' : '款号'}
        rules={[
          { required: true, whitespace: true, message: mode === 'copy' ? '请填写新款号' : '请填写款号' },
          { max: 50, message: '款号不能超过 50 个字' },
        ]}
      >
        <Input maxLength={50} />
      </Form.Item>
      <Form.Item
        name="name"
        label="款名"
        extra={mode === 'copy' ? `不填则沿用「${sourceName || '原款名'}」` : undefined}
        rules={mode === 'copy'
          ? [{ max: 100, message: '款式名称不能超过 100 个字' }]
          : [
              { required: true, whitespace: true, message: '请填写款式名称' },
              { max: 100, message: '款式名称不能超过 100 个字' },
            ]}
      >
        <Input maxLength={100} />
      </Form.Item>
      {mode === 'create' && (
        <Form.Item
          label="缩略图"
          extra="可选。支持 jpg、png、webp，不超过 2MB。"
          validateStatus={fileError ? 'error' : undefined}
          help={fileError || undefined}
        >
          <input
            aria-label="缩略图"
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              event.currentTarget.value = '';
              if (!next) return;
              const invalid = thumbnailFileError(next);
              if (invalid) {
                setFile(null);
                setFileError(invalid);
                return;
              }
              setFile(next);
              setFileError(null);
            }}
          />
          {file && <div className="style-upload-name">{file.name}</div>}
          {(file || fileError) && (
            <Button type="link" onClick={() => { setFile(null); setFileError(null); }}>不上传缩略图</Button>
          )}
        </Form.Item>
      )}
      {mode !== 'copy' && (
        <>
          {mode === 'edit' && (
            <p>保存后按下面的列表整表替换工序。单价不填则记为 0。这里的修改不会改已经建好的生产计划。</p>
          )}
          <Form.List name="processes">
            {(fields, { add, remove, move }) => (
              <div>
                {fields.map((field, index) => (
                  <div className="style-process-draft" key={field.key}>
                    <Form.Item
                      name={[field.name, 'name']}
                      label="工序名称"
                      rules={[
                        { required: true, whitespace: true, message: '工序名称不能为空' },
                        { max: 100, message: '工序名称不能超过 100 个字' },
                      ]}
                    >
                      <Input maxLength={100} />
                    </Form.Item>
                    <Form.Item
                      name={[field.name, 'unitPrice']}
                      label="单价"
                      extra="单位：元。不填则为 0。"
                      rules={[unitPriceFieldRule]}
                    >
                      <Input inputMode="decimal" autoComplete="off" placeholder="0.00" suffix="元" />
                    </Form.Item>
                    <Form.Item name={[field.name, 'description']} label="说明">
                      <Input />
                    </Form.Item>
                    <Space wrap>
                      <Button
                        autoInsertSpace={false}
                        aria-label={`上移第${index + 1}道工序`}
                        disabled={index === 0}
                        onClick={() => move(index, index - 1)}
                      >
                        上移
                      </Button>
                      <Button
                        autoInsertSpace={false}
                        aria-label={`下移第${index + 1}道工序`}
                        disabled={index === fields.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        下移
                      </Button>
                      <Button autoInsertSpace={false} danger onClick={() => remove(field.name)}>移除</Button>
                    </Space>
                  </div>
                ))}
                <Button onClick={() => add({ name: '', description: '', unitPrice: '' })}>添加工序</Button>
              </div>
            )}
          </Form.List>
        </>
      )}
      <Space style={{ marginTop: 16 }}>
        <Button autoInsertSpace={false} type="primary" htmlType="submit" loading={saving} disabled={Boolean(fileError)}>保存</Button>
        <Button autoInsertSpace={false} onClick={onCancel}>取消</Button>
      </Space>
    </Form>
  );
}
