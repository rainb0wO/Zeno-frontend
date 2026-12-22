import { useEffect, useRef, useState } from 'react';
import { Button, Empty, Form, Input, Modal, Select, type InputRef } from 'antd';
import { HolderOutlined } from '@ant-design/icons';
import { readErrorMessage } from '../../domain/apiEnvelope';
import {
  PROCESS_DELETE_CONFIRM_MS,
  confirmReady,
  confirmSecondsLeft,
  orderByIds,
  reorderByDrop,
  sortProcesses,
} from '../../domain/processOrder';
import {
  UNIT_PRICE_MESSAGE,
  formatUnitPrice,
  unitPriceError,
  unitPriceForCreate,
  unitPricePatch,
} from '../../domain/unitPrice';
import type { ProcessRecord, ProcessStep } from '../../services/process';
import './ProcessEditor.css';

export interface ProcessInsertRequest {
  position: number;
  name: string;
  description?: string;
  category: string;
  unitPrice?: number;
}

const PROCESS_CATEGORIES = ['裁剪', '缝制', '后整检验', '整烫', '包装', '其他'] as const;
type ProcessCategory = (typeof PROCESS_CATEGORIES)[number];
export type ProcessCategoryChange = {
  id: string;
  category: ProcessCategory;
  previousCategory: string;
};

interface ProcessFormValues {
  name: string;
  description?: string;
  category: ProcessCategory;
  unitPrice?: string;
}

const unitPriceFieldRule = {
  validator: async (_rule: unknown, value: unknown) => {
    const text = unitPriceError(value);
    if (text) throw new Error(text);
  },
};

interface ProcessEditorProps {
  processes: ProcessRecord[];
  canWrite: boolean;
  onInsert: (input: ProcessInsertRequest) => Promise<void>;
  onUpdate: (id: string, input: Partial<ProcessStep>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onReorder: (ids: string[], categoryChange?: ProcessCategoryChange) => Promise<void>;
}

function processCategory(category?: string): ProcessCategory {
  return PROCESS_CATEGORIES.includes(category as ProcessCategory)
    ? (category as ProcessCategory)
    : '其他';
}

function useAllowRowDrag() {
  const [allow, setAllow] = useState(false);
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const narrow = window.matchMedia('(max-width: 767px)');
    const update = () => setAllow(fine.matches && !narrow.matches);
    update();
    fine.addEventListener('change', update);
    narrow.addEventListener('change', update);
    return () => {
      fine.removeEventListener('change', update);
      narrow.removeEventListener('change', update);
    };
  }, []);
  return allow;
}

/** 列表里直接改单价。点或聚焦后编辑，失焦或回车保存，Esc 恢复原价。 */
function ProcessPriceCell({
  row,
  canWrite,
  onSave,
}: {
  row: ProcessRecord;
  canWrite: boolean;
  onSave: (unitPrice: number) => Promise<void>;
}) {
  const savedText = formatUnitPrice(row.unitPrice);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(savedText);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editingRef = useRef(false);
  const cancelRef = useRef(false);
  const savingRef = useRef(false);
  const inputRef = useRef<InputRef>(null);
  const errorId = `process-price-error-${row.id}`;

  const begin = () => {
    if (!canWrite || editingRef.current || savingRef.current) return;
    editingRef.current = true;
    cancelRef.current = false;
    setDraft(savedText);
    setError(null);
    setEditing(true);
  };

  const finish = () => {
    editingRef.current = false;
    setEditing(false);
  };

  const cancel = () => {
    cancelRef.current = true;
    setDraft(savedText);
    setError(null);
    finish();
  };

  const commit = async (raw: string) => {
    if (cancelRef.current) {
      cancelRef.current = false;
      return;
    }
    if (savingRef.current) return;
    const invalid = unitPriceError(raw);
    if (invalid) {
      setError(invalid);
      return;
    }
    const next = unitPricePatch(row.unitPrice ?? 0, raw);
    if (next === undefined) {
      setError(null);
      setDraft(savedText);
      finish();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      finish();
    } catch (err) {
      setError(readErrorMessage(err, '保存单价失败'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <span className="process-price" data-testid={`process-price-${row.id}`}>
      <span className="process-price-label">单价</span>
      <span className="process-price-value">
        {canWrite && editing ? (
          <Input
            ref={inputRef}
            autoFocus
            className="process-price-input"
            aria-label={`${row.name}的单价`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            value={draft}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            suffix="元"
            disabled={saving}
            status={error ? 'error' : undefined}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError(null);
            }}
            onFocus={() => inputRef.current?.select()}
            onBlur={(event) => {
              void commit(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                cancel();
                return;
              }
              if (event.key === 'Enter') {
                event.preventDefault();
                inputRef.current?.blur();
              }
            }}
          />
        ) : canWrite ? (
          <button
            type="button"
            className="process-price-button"
            aria-label={`${row.name}的单价`}
            title="修改单价"
            onMouseDown={(event) => event.preventDefault()}
            onClick={begin}
            onFocus={begin}
          >
            {savedText} 元
          </button>
        ) : (
          <span>{savedText} 元</span>
        )}
      </span>
      {error && (
        <span id={errorId} className="process-price-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

const ProcessEditor = ({
  processes,
  canWrite,
  onInsert,
  onUpdate,
  onDelete,
  onReorder,
}: ProcessEditorProps) => {
  const incoming = sortProcesses(processes);
  const incomingKey = incoming.map((row) => `${row.id}:${row.sortOrder ?? ''}:${row.name}:${row.description ?? ''}:${row.category ?? ''}:${row.unitPrice ?? ''}`).join('|');
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const [editing, setEditing] = useState<ProcessRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProcessRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<Set<ProcessCategory>>(() => new Set());
  const [incomingSeen, setIncomingSeen] = useState(incomingKey);
  const [rows, setRows] = useState(incoming);
  const dragId = useRef<string | null>(null);
  const allowRowDrag = useAllowRowDrag();
  const [insertForm] = Form.useForm<ProcessFormValues>();
  const [editForm] = Form.useForm<ProcessFormValues>();

  if (incomingKey !== incomingSeen) {
    setIncomingSeen(incomingKey);
    setRows(incoming);
  }

  const openInsert = (position: number, category?: ProcessCategory) => {
    insertForm.resetFields();
    insertForm.setFieldsValue({ category: category ?? processCategory(rows[position]?.category ?? rows[position - 1]?.category) });
    setInsertAt(position);
  };

  const submitInsert = async () => {
    if (insertAt == null) return;
    let values: ProcessFormValues;
    try {
      values = await insertForm.validateFields();
    } catch {
      return;
    }
    const unitPrice = unitPriceForCreate(values.unitPrice);
    setSaving(true);
    try {
      await onInsert({
        position: insertAt,
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        category: values.category ?? '其他',
        ...(unitPrice !== undefined ? { unitPrice } : {}),
      });
      setInsertAt(null);
    } catch (err) {
      if (readErrorMessage(err, '') === UNIT_PRICE_MESSAGE) {
        insertForm.setFields([{ name: 'unitPrice', errors: [UNIT_PRICE_MESSAGE] }]);
      }
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async () => {
    if (!editing) return;
    let values: ProcessFormValues;
    try {
      values = await editForm.validateFields();
    } catch {
      return;
    }
    const input: Partial<ProcessStep> = {
      name: values.name.trim(),
      description: values.description?.trim() || undefined,
      category: values.category ?? '其他',
    };
    setSaving(true);
    try {
      await onUpdate(editing.id, input);
      setEditing(null);
    } catch {
      // 名称和说明的失败由上层提示。
    } finally {
      setSaving(false);
    }
  };

  const commitOrder = async (nextIds: string[] | null, categoryChange?: ProcessCategoryChange) => {
    if (!canWrite || !nextIds) return;
    const previous = rows;
    const reordered = orderByIds(rows, nextIds);
    setRows(categoryChange
      ? reordered.map((row) => row.id === categoryChange.id ? { ...row, category: categoryChange.category } : row)
      : reordered);
    try {
      if (categoryChange) await onReorder(nextIds, categoryChange);
      else await onReorder(nextIds);
    } catch {
      setRows(previous);
    }
  };

  const dropOn = async (targetId: string) => {
    const fromId = dragId.current;
    dragId.current = null;
    setDraggingId(null);
    setDropTargetId(null);
    if (!fromId) return;
    const source = rows.find((row) => row.id === fromId);
    const target = rows.find((row) => row.id === targetId);
    const category = target ? processCategory(target.category) : undefined;
    await commitOrder(
      reorderByDrop(rows.map((row) => row.id), fromId, targetId),
      source && category && processCategory(source.category) !== category
        ? { id: source.id, category, previousCategory: source.category ?? '其他' }
        : undefined,
    );
  };

  const dropOnCategory = async (category: ProcessCategory) => {
    const fromId = dragId.current;
    dragId.current = null;
    setDraggingId(null);
    setDropTargetId(null);
    if (!fromId) return;
    const source = rows.find((row) => row.id === fromId);
    if (!source || processCategory(source.category) === category) return;
    await commitOrder(rows.map((row) => row.id), {
      id: source.id,
      category,
      previousCategory: source.category ?? '其他',
    });
  };

  const moveBy = (id: string, offset: -1 | 1) => {
    const row = rows.find((item) => item.id === id);
    if (!row) return;
    const group = rows.filter((item) => processCategory(item.category) === processCategory(row.category));
    const index = group.findIndex((item) => item.id === id);
    const target = group[index + offset];
    if (!target) return;
    void commitOrder(reorderByDrop(rows.map((row) => row.id), id, target.id));
  };

  const categoryGroups = PROCESS_CATEGORIES.map((category) => ({
    category,
    rows: rows.filter((row) => processCategory(row.category) === category),
  }));
  const sequenceById = new Map(rows.map((row, index) => [row.id, index + 1]));

  const insertHint = insertAt == null
    ? ''
    : rows.length === 0 || insertAt === 0
      ? '将添加为第 1 道工序'
      : insertAt >= rows.length
        ? '将添加到列表末尾'
        : `将插入为第 ${insertAt + 1} 道工序`;

  return (
    <div className={canWrite ? 'process-editor' : 'process-editor is-readonly'}>
      {rows.length === 0 ? (
        canWrite ? (
          <button type="button" className="process-slot is-visible" onClick={() => openInsert(0)}>
            在此增加工序
          </button>
        ) : (
          <Empty description="还没有工序" />
        )
      ) : (
        <div>
          <nav className="process-category-nav" aria-label="工序分类快速定位">
            {categoryGroups.map(({ category }) => (
              <a key={category} href={`#process-category-${PROCESS_CATEGORIES.indexOf(category)}`}>
                {category}
              </a>
            ))}
          </nav>
          <div className="process-head">
            <span>序号</span>
            {canWrite && <span />}
            <span>名称</span>
            <span>单价</span>
            <span>说明</span>
            {canWrite && <span>操作</span>}
          </div>
          {categoryGroups.map(({ category, rows: groupRows }) => {
            const collapsed = collapsedCategories.has(category);
            const insertionPosition = groupRows.length
              ? rows.findIndex((row) => row.id === groupRows[groupRows.length - 1].id) + 1
              : rows.length;
            return (
              <section
                key={category}
                id={`process-category-${PROCESS_CATEGORIES.indexOf(category)}`}
                className="process-category-group"
                onDragOver={(event) => {
                  if (canWrite && dragId.current) event.preventDefault();
                }}
                onDrop={(event) => {
                  if (!canWrite) return;
                  event.preventDefault();
                  event.stopPropagation();
                  void dropOnCategory(category);
                }}
              >
                <h3 className="process-category-heading">
                  <button
                    type="button"
                    className="process-category-toggle"
                    aria-expanded={!collapsed}
                    onClick={() => setCollapsedCategories((current) => {
                      const next = new Set(current);
                      if (next.has(category)) next.delete(category);
                      else next.add(category);
                      return next;
                    })}
                  >
                    <span className={`process-category-tag category-${PROCESS_CATEGORIES.indexOf(category)}`}>{category}</span>
                    <span>{groupRows.length} 道工序</span>
                    <span aria-hidden="true">{collapsed ? '展开' : '折叠'}</span>
                  </button>
                </h3>
                {!collapsed && (
                  <div className="process-category-rows">
                    {groupRows.map((row) => {
                      const groupIndex = groupRows.findIndex((item) => item.id === row.id);
                      return (
                        <div key={row.id}>
                          {canWrite && (
                            <button
                              type="button"
                              className="process-slot"
                              onClick={() => openInsert(rows.findIndex((item) => item.id === row.id), category)}
                            >
                              在此增加工序
                            </button>
                          )}
                          <div
                            className={`process-row${draggingId === row.id ? ' is-dragging' : ''}${dropTargetId === row.id ? ' is-drop-target' : ''}`}
                            draggable={canWrite && allowRowDrag}
                            onDragStart={(event) => {
                              if (!canWrite) return;
                              dragId.current = row.id;
                              setDraggingId(row.id);
                              event.dataTransfer?.setData('text/plain', row.id);
                              if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              dragId.current = null;
                              setDraggingId(null);
                              setDropTargetId(null);
                            }}
                            onDragOver={(event) => {
                              if (!canWrite) return;
                              event.preventDefault();
                              setDropTargetId(row.id);
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void dropOn(row.id);
                            }}
                          >
                            <span className="process-seq" data-testid={`process-seq-${row.id}`}>{sequenceById.get(row.id)}</span>
                            {canWrite && <HolderOutlined className="process-grip" aria-label="拖动调整顺序" />}
                            <span className="process-name" data-testid="process-name">{row.name}</span>
                            <ProcessPriceCell
                              row={row}
                              canWrite={canWrite}
                              onSave={(unitPrice) => onUpdate(row.id, { unitPrice })}
                            />
                            <span className="process-desc">{row.description || '-'}</span>
                            {canWrite && (
                              <div className="process-actions">
                                <Button className="process-move" aria-label={`上移${row.name}`} disabled={groupIndex === 0} onClick={() => moveBy(row.id, -1)}>上移</Button>
                                <Button className="process-move" aria-label={`下移${row.name}`} disabled={groupIndex === groupRows.length - 1} onClick={() => moveBy(row.id, 1)}>下移</Button>
                                <Button
                                  onClick={() => {
                                    setEditing(row);
                                    editForm.setFieldsValue({
                                      name: row.name,
                                      description: row.description,
                                      category: processCategory(row.category),
                                    });
                                  }}
                                >
                                  编辑
                                </Button>
                                <Button danger onClick={() => setPendingDelete(row)}>删除</Button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {canWrite && (
                      <button type="button" className="process-slot" onClick={() => openInsert(insertionPosition, category)}>
                        在此增加工序
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Modal
        title="增加工序"
        open={insertAt != null}
        onCancel={() => setInsertAt(null)}
        onOk={submitInsert}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <p style={{ marginTop: 0 }}>{insertHint}</p>
        <Form form={insertForm} className="process-form" layout="vertical" key={insertAt ?? 'new'}>
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入工序名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="category" label="类别" rules={[{ required: true, message: '请选择工序类别' }]}>
            <Select
              virtual={false}
              options={PROCESS_CATEGORIES.map((category) => ({ value: category, label: category }))}
            />
          </Form.Item>
          <Form.Item
            name="unitPrice"
            label="单价"
            extra="单位：元。不填则为 0。"
            rules={[unitPriceFieldRule]}
          >
            <Input inputMode="decimal" autoComplete="off" placeholder="0.00" suffix="元" />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑工序"
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={submitEdit}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={editForm} className="process-form" layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入工序名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="category" label="类别" rules={[{ required: true, message: '请选择工序类别' }]}>
            <Select
              virtual={false}
              options={PROCESS_CATEGORIES.map((category) => ({ value: category, label: category }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <DeleteProcessConfirm
        open={!!pendingDelete}
        processName={pendingDelete?.name || ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};

function DeleteProcessConfirm({
  open,
  processName,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  processName: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(PROCESS_DELETE_CONFIRM_MS / 1000));
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const session = `${open}:${processName}`;
  const [trackedSession, setTrackedSession] = useState(session);
  if (session !== trackedSession) {
    setTrackedSession(session);
    setSubmitting(false);
    setReady(false);
    setSecondsLeft(Math.ceil(PROCESS_DELETE_CONFIRM_MS / 1000));
  }

  useEffect(() => {
    if (!open) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started;
      setSecondsLeft(confirmSecondsLeft(elapsed));
      setReady(confirmReady(elapsed));
    }, 200);
    return () => window.clearInterval(timer);
  }, [open, processName]);

  return (
    <Modal
      title="删除工序"
      open={open}
      onCancel={onCancel}
      maskClosable={false}
      footer={[
        <Button key="cancel" onClick={onCancel} disabled={submitting}>取消</Button>,
        <Button
          key="ok"
          danger
          type="primary"
          disabled={!ready || submitting}
          loading={submitting}
          onClick={() => {
            setSubmitting(true);
            void onConfirm().catch(() => setSubmitting(false));
          }}
        >
          {ready ? '确认删除' : `确认删除（${secondsLeft} 秒）`}
        </Button>,
      ]}
    >
      <p>
        确认后将删除工序「{processName}」，并同时删除这道工序下的全部计件记录。计件记录会一并删除，且无法恢复。
      </p>
      {!ready && <p>请等待 {secondsLeft} 秒，然后再点击确认删除。</p>}
    </Modal>
  );
}

export default ProcessEditor;
