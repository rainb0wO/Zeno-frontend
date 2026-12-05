import { Button, Empty } from 'antd';
import { formatArchivedAt, styleThumbnailSrc } from '../../domain/styleArchive';
import type { StyleSummary } from '../../services/style';
import './StyleCards.css';

export function StyleCardFace({ style }: { style: StyleSummary }) {
  const src = styleThumbnailSrc(style.thumbnailUrl);
  const archived = formatArchivedAt(style.archivedAt);
  return (
    <>
      <div className="style-thumb">
        {src ? <img src={src} alt={`${style.name}的缩略图`} /> : <span>无缩略图</span>}
      </div>
      <div className="style-name">{style.name}</div>
      <div className="style-meta">
        <span className="style-meta-label">款号</span>
        <span>{style.styleNumber}</span>
      </div>
      <div className="style-meta">
        <span className="style-meta-label">存档日期</span>
        <time dateTime={style.archivedAt}>{archived}</time>
      </div>
      <div className="style-meta">{style.processCount} 道工序</div>
    </>
  );
}

export function StyleArchiveCard({
  style,
  canWrite,
  onOpen,
  onEdit,
  onCopy,
  onDelete,
}: {
  style: StyleSummary;
  canWrite: boolean;
  onOpen: (style: StyleSummary) => void;
  onEdit: (style: StyleSummary) => void;
  onCopy: (style: StyleSummary) => void;
  onDelete: (style: StyleSummary) => void;
}) {
  return (
    <article className="style-card-shell" data-testid="style-card">
      <button type="button" className="style-card-body" onClick={() => onOpen(style)}>
        <StyleCardFace style={style} />
      </button>
      {canWrite && (
        <div className="style-card-actions">
          <Button size="small" autoInsertSpace={false} onClick={() => onEdit(style)}>编辑</Button>
          <Button size="small" autoInsertSpace={false} onClick={() => onCopy(style)}>复制</Button>
          <Button size="small" autoInsertSpace={false} danger onClick={() => onDelete(style)}>删除</Button>
        </div>
      )}
    </article>
  );
}

export function StylePicker({
  styles,
  value,
  loading,
  onChange,
}: {
  styles: StyleSummary[];
  value: string | null;
  loading?: boolean;
  onChange: (styleId: string | null) => void;
}) {
  const selected = styles.find((style) => style.id === value) ?? null;
  return (
    <div className="style-picker">
      {loading ? <p className="style-picker-status">款式加载中</p> : null}
      {!loading && styles.length === 0 ? <Empty description="还没有款式工艺档案" /> : null}
      {styles.length > 0 && (
        <div className="style-grid">
          {styles.map((style) => {
            const pressed = style.id === value;
            return (
              <button
                key={style.id}
                type="button"
                className={pressed ? 'style-card is-selected' : 'style-card'}
                data-testid="style-card"
                aria-pressed={pressed}
                onClick={() => onChange(pressed ? null : style.id)}
              >
                <StyleCardFace style={style} />
              </button>
            );
          })}
        </div>
      )}
      <p className="style-picker-status">
        {selected ? `已选择「${selected.name}」，款号 ${selected.styleNumber}` : '未选择款式'}
      </p>
    </div>
  );
}
