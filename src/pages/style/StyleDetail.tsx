import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Modal, Space, message } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { readErrorMessage } from '../../domain/apiEnvelope';
import {
  formatArchivedAt,
  styleCopyBody,
  styleThumbnailSrc,
  styleUpdateBody,
  thumbnailFileError,
  type StyleFormSubmit,
} from '../../domain/styleArchive';
import { formatUnitPrice } from '../../domain/unitPrice';
import { useAccess } from '../../hooks/useAccess';
import { styleApi, type StyleDetail } from '../../services/style';
import { useFactoryStore } from '../../stores/factoryStore';
import StyleFormModal from './StyleFormModal';
import './StyleCards.css';

const StyleDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const [style, setStyle] = useState<StyleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMode, setFormMode] = useState<'edit' | 'copy' | null>(null);

  const factoryId = factory?.id;
  const load = useCallback(async () => {
    if (!id || !factoryId) return;
    setLoading(true);
    setError('');
    try {
      setStyle(await styleApi.get(id));
    } catch (err) {
      setStyle(null);
      setError(readErrorMessage(err, '款式详情加载失败'));
    } finally {
      setLoading(false);
    }
  }, [id, factoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onPickThumbnail = async (file: File | null) => {
    if (!file || !style) return;
    const invalid = thumbnailFileError(file);
    if (invalid) {
      message.error(invalid);
      return;
    }
    try {
      const uploaded = await styleApi.uploadThumbnail(style.id, file);
      message.success(uploaded.message || '缩略图已更新');
      setStyle({ ...style, thumbnailUrl: uploaded.thumbnailUrl });
    } catch (err) {
      message.error(readErrorMessage(err, '上传缩略图失败'));
    }
  };

  const remove = () => {
    if (!style) return;
    Modal.confirm({
      title: `删除款式「${style.name}」？`,
      content: '删除后列表里不再显示，款号可以重新使用。已经按这款建好的生产计划不会被改掉。',
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        const text = await styleApi.remove(style.id);
        message.success(text || '款式已删除');
        navigate('/styles');
      },
    });
  };

  const submit = async (result: StyleFormSubmit) => {
    if (!style) return;
    setSaving(true);
    try {
      if (result.intent === 'edit') {
        const updated = await styleApi.update(style.id, styleUpdateBody(result));
        message.success(updated.message || '款式已更新');
        setStyle(updated.style);
      } else if (result.intent === 'copy') {
        const copied = await styleApi.copy(style.id, styleCopyBody(result.styleNumber, result.name));
        message.success(copied.message || '款式已复制');
        setFormMode(null);
        navigate(`/styles/${copied.style.id}`);
        return;
      }
      setFormMode(null);
    } catch (err) {
      message.error(readErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!factory) return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;

  const thumb = styleThumbnailSrc(style?.thumbnailUrl);

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>{style?.name || '款式工艺档案'}</h1>
        <Button autoInsertSpace={false} onClick={() => navigate('/styles')}>返回</Button>
      </div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      {loading && !style ? <p>款式加载中</p> : null}
      {style && (
        <>
          <div className="style-detail">
            <div className="style-detail-thumb">
              <div className="style-thumb">
                {thumb ? <img src={thumb} alt={`${style.name}的缩略图`} /> : <span>无缩略图</span>}
              </div>
              {canWriteCore && (
                <label>
                  上传缩略图
                  <input
                    aria-label="上传缩略图"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      event.currentTarget.value = '';
                      void onPickThumbnail(file);
                    }}
                  />
                </label>
              )}
            </div>
            <div>
              <p><span className="style-meta-label">款名</span>{style.name}</p>
              <p><span className="style-meta-label">款号</span>{style.styleNumber}</p>
              <p>
                <span className="style-meta-label">存档日期</span>
                <time dateTime={style.archivedAt}>{formatArchivedAt(style.archivedAt)}</time>
              </p>
              {canWriteCore && (
                <Space wrap>
                  <Button autoInsertSpace={false} onClick={() => setFormMode('edit')}>编辑</Button>
                  <Button autoInsertSpace={false} onClick={() => setFormMode('copy')}>复制</Button>
                  <Button autoInsertSpace={false} danger onClick={remove}>删除</Button>
                </Space>
              )}
            </div>
          </div>
          <h2>工序</h2>
          {style.processes.length === 0 ? (
            <Empty description="这款还没有工序" />
          ) : (
            <div className="style-steps">
              {style.processes.map((step, index) => (
                <div className="style-step" key={step.id}>
                  <span className="style-step-seq">{index + 1}</span>
                  <span className="style-step-name">{step.name}</span>
                  <span className="style-step-price">单价 {formatUnitPrice(step.unitPrice)} 元</span>
                  <span className="style-step-desc">{step.description || '—'}</span>
                </div>
              ))}
            </div>
          )}
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 16 }}
            title="建生产计划时会复制当时的工序和默认单价。之后改这款档案，不会改已经建好的计划。"
          />
          <StyleFormModal
            mode={formMode}
            open={formMode !== null}
            saving={saving}
            style={style}
            onCancel={() => setFormMode(null)}
            onSubmit={submit}
          />
        </>
      )}
    </div>
  );
};

export default StyleDetailPage;
