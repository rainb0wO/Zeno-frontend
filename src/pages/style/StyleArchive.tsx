import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Modal, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { readErrorMessage } from '../../domain/apiEnvelope';
import {
  styleCopyBody,
  styleCreateBody,
  styleUpdateBody,
  type StyleFormSubmit,
} from '../../domain/styleArchive';
import { useAccess } from '../../hooks/useAccess';
import { styleApi, type StyleDetail, type StyleSummary } from '../../services/style';
import { useFactoryStore } from '../../stores/factoryStore';
import { StyleArchiveCard } from './StyleCards';
import StyleFormModal from './StyleFormModal';
import './StyleCards.css';

type FormState =
  | { mode: 'create' }
  | { mode: 'edit'; style: StyleDetail }
  | { mode: 'copy'; style: StyleSummary };

const StyleArchivePage = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const navigate = useNavigate();
  const [rows, setRows] = useState<StyleSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState<FormState | null>(null);

  const factoryId = factory?.id;
  const load = useCallback(async () => {
    if (!factoryId) return;
    setLoading(true);
    setError('');
    try {
      setRows(await styleApi.list());
    } catch (err) {
      setError(readErrorMessage(err, '款式列表加载失败'));
    } finally {
      setLoading(false);
    }
  }, [factoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const beginEdit = async (summary: StyleSummary) => {
    try {
      setFormState({ mode: 'edit', style: await styleApi.get(summary.id) });
    } catch (err) {
      message.error(readErrorMessage(err, '款式详情加载失败'));
    }
  };

  const remove = (style: StyleSummary) => {
    Modal.confirm({
      title: `删除款式「${style.name}」？`,
      content: '删除后列表里不再显示，款号可以重新使用。已经按这款建好的生产计划不会被改掉。',
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        const text = await styleApi.remove(style.id);
        message.success(text || '款式已删除');
        await load();
      },
    });
  };

  const submit = async (result: StyleFormSubmit) => {
    setSaving(true);
    try {
      if (result.intent === 'create') {
        const created = await styleApi.create(styleCreateBody(result));
        if (result.file) {
          try {
            await styleApi.uploadThumbnail(created.style.id, result.file);
          } catch (err) {
            message.error(readErrorMessage(err, '款式已存档，但缩略图上传失败'));
            setFormState(null);
            await load();
            return;
          }
        }
        message.success(created.message || '款式已存档');
      } else if (result.intent === 'edit' && formState?.mode === 'edit') {
        const updated = await styleApi.update(formState.style.id, styleUpdateBody(result));
        message.success(updated.message || '款式已更新');
      } else if (result.intent === 'copy' && formState?.mode === 'copy') {
        const copied = await styleApi.copy(formState.style.id, styleCopyBody(result.styleNumber, result.name));
        message.success(copied.message || '款式已复制');
      }
      setFormState(null);
      await load();
    } catch (err) {
      message.error(readErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!factory) return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;

  const editing = formState?.mode === 'edit' ? formState.style : formState?.mode === 'copy' ? formState.style : null;

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>款式工艺档案</h1>
        {canWriteCore && (
          <Button type="primary" onClick={() => setFormState({ mode: 'create' })}>新建款式</Button>
        )}
      </div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      {loading && rows.length === 0 ? <p>款式加载中</p> : null}
      {!loading && rows.length === 0 ? <Empty description="还没有款式工艺档案" /> : null}
      <div className="style-grid">
        {rows.map((style) => (
          <StyleArchiveCard
            key={style.id}
            style={style}
            canWrite={canWriteCore}
            onOpen={(item) => navigate(`/styles/${item.id}`)}
            onEdit={(item) => { void beginEdit(item); }}
            onCopy={(item) => setFormState({ mode: 'copy', style: item })}
            onDelete={remove}
          />
        ))}
      </div>
      <StyleFormModal
        mode={formState?.mode ?? null}
        open={formState !== null}
        saving={saving}
        style={editing}
        onCancel={() => setFormState(null)}
        onSubmit={submit}
      />
    </div>
  );
};

export default StyleArchivePage;
