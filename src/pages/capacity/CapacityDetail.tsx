import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Descriptions, Form, Input, InputNumber, Modal, Progress, Select, Space, message } from 'antd';
import AppTable from '../../components/AppTable';
import PlanFlags from '../../components/PlanFlags';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError, readErrorMessage } from '../../domain/apiEnvelope';
import { sortProcesses } from '../../domain/processOrder';
import { useAccess } from '../../hooks/useAccess';
import { capacityApi, planStatusLabel, type ProductionPlan } from '../../services/capacity';
import { personnelApi, type Employee } from '../../services/personnel';
import { pieceWorkApi, type PieceWork } from '../../services/pieceWork';
import { processApi, type ProcessRecord, type ProcessStep } from '../../services/process';
import { styleApi, type StyleSummary } from '../../services/style';
import { useFactoryStore } from '../../stores/factoryStore';
import { StylePicker } from '../style/StyleCards';
import ProcessEditor, { type ProcessCategoryChange, type ProcessInsertRequest } from './ProcessEditor';

const REPLACE_CONFIRM_TEXT = '将替换全部现有工序，并且这些工序下已有计件会一并删除。';
const GENERATION_TIMEOUT_MS = 180_000;
const MAX_PROGRESS_RETRIES = 3;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function processSaveError(err: unknown, fallback: string): string {
  const backendMessage = readErrorMessage(err, fallback);
  if (err instanceof ApiError && err.status === 409 && backendMessage.includes('生成预览已失效')) {
    return '生成预览已失效，请重新生成';
  }
  return backendMessage;
}

function generationSourceLabel(source?: string): string {
  switch ((source || '').trim().toUpperCase()) {
    case 'GENERATED':
      return '智能体生成';
    case 'TEMPLATE':
      return '已保存模板';
    case 'FALLBACK':
      return '固定清单';
    default:
      return '';
  }
}

const CapacityDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const [generateForm] = Form.useForm<{ clothingType: string; craftType: string; material: string }>();
  const [pieceForm] = Form.useForm<{ processId: string; employeeId: string; quantity: number; remark?: string }>();
  const [plan, setPlan] = useState<ProductionPlan | null>(null);
  const [processes, setProcesses] = useState<ProcessRecord[]>([]);
  const [drafts, setDrafts] = useState<ProcessStep[]>([]);
  const [pieceWorks, setPieceWorks] = useState<PieceWork[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [pieceOpen, setPieceOpen] = useState(false);
  const [editingPiece, setEditingPiece] = useState<PieceWork | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [styles, setStyles] = useState<StyleSummary[]>([]);
  const [stylesLoading, setStylesLoading] = useState(false);
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);
  const [styleError, setStyleError] = useState('');
  const [styleSaving, setStyleSaving] = useState(false);
  const location = useLocation();
  const [generationId, setGenerationId] = useState<string | undefined>();
  const [generationSource, setGenerationSource] = useState('');
  const [generationProgress, setGenerationProgress] = useState<{
    percent?: number;
    completedSections: number;
    totalSections: number;
    currentSection: string;
  } | null>(null);
  const [generationError, setGenerationError] = useState('');
  const generationInProgress = useRef(false);
  const generationRun = useRef(0);

  const factoryId = factory?.id;
  const orderedProcesses = sortProcesses(processes);
  const load = useCallback(async () => {
    if (!id || !factoryId) return;
    setLoading(true);
    setError('');
    try {
      const [planItem, processRows, pieceRows, employeeRows] = await Promise.all([
        capacityApi.get(id),
        processApi.listByPlan(id),
        pieceWorkApi.list(id),
        personnelApi.list().then((page) => page.employees),
      ]);
      setPlan(planItem);
      setProcesses(processRows);
      setPieceWorks(pieceRows);
      setEmployees(employeeRows);
    } catch (err) {
      setError(readErrorMessage(err, '计划详情加载失败'));
    } finally {
      setLoading(false);
    }
  }, [id, factoryId]);

  useEffect(() => {
    void load();
    return () => {
      generationRun.current += 1;
      generationInProgress.current = false;
    };
  }, [load]);

  const openPieceEditor = useCallback((piece?: PieceWork) => {
    setEditingPiece(piece ?? null);
    if (piece) {
      pieceForm.setFieldsValue({
        processId: piece.processId || '',
        employeeId: piece.employeeId,
        quantity: piece.quantity,
        remark: piece.remark,
      });
    } else {
      pieceForm.resetFields();
    }
    setPieceOpen(true);
  }, [pieceForm]);

  useEffect(() => {
    if (loading || !location.search) return;
    const params = new URLSearchParams(location.search);
    const pieceWorkId = params.get('editPieceWorkId');
    if (!pieceWorkId) return;

    if (!canWriteCore) {
      message.info('当前账号没有修改计件权限，请由有权限的管理员或经理修改。');
    } else {
      const piece = pieceWorks.find((item) => item.id === pieceWorkId);
      if (piece) openPieceEditor(piece);
      else message.error('计件记录不存在，无法修改');
    }
    navigate(location.pathname, { replace: true });
  }, [canWriteCore, loading, location.pathname, location.search, navigate, openPieceEditor, pieceForm, pieceWorks]);

  const openGenerate = () => {
    generateForm.setFieldsValue({
      clothingType: plan?.clothingType || '',
      craftType: plan?.craftType || '',
      material: plan?.material || '',
    });
    setDrafts([]);
    setGenerationId(undefined);
    setGenerationSource('');
    setGenerationError('');
    setGenerationProgress(null);
    setReplaceConfirmOpen(false);
    setGenerateOpen(true);
  };

  const generate = async () => {
    if (generationInProgress.current) return;
    let values;
    try {
      values = await generateForm.validateFields();
    } catch {
      return;
    }

    generationInProgress.current = true;
    const run = ++generationRun.current;
    setDrafts([]);
    setGenerationId(undefined);
    setGenerationSource('');
    setGenerationError('');
    setGenerationProgress({
      completedSections: 0,
      totalSections: 5,
      currentSection: '',
    });

    try {
      const { jobId } = await processApi.createGenerationJob({ ...values, planId: id });
      const deadline = Date.now() + GENERATION_TIMEOUT_MS;
      let consecutiveFailures = 0;
      while (generationRun.current === run) {
        if (Date.now() >= deadline) {
          throw new Error('工序生成超时，请重试');
        }
        let progress;
        try {
          progress = await processApi.getGenerationProgress(jobId);
          consecutiveFailures = 0;
        } catch (err) {
          consecutiveFailures += 1;
          if ((err instanceof ApiError && err.status && err.status < 500)
            || consecutiveFailures > MAX_PROGRESS_RETRIES
            || Date.now() >= deadline) {
            throw err;
          }
          await delay(1000);
          continue;
        }
        if (generationRun.current !== run) return;

        if (progress.status === '失败') {
          setGenerationProgress(null);
          setGenerationError(progress.error || '工序生成失败');
          return;
        }

        if (progress.status === '完成') {
          const generatedProcesses = Array.isArray(progress.processes) ? progress.processes : [];
          if (!generatedProcesses.length) {
            setGenerationProgress(null);
            setGenerationError('工序生成不完整，请重试');
            return;
          }
          setGenerationProgress({
            percent: Number.isFinite(Number(progress.percent))
              ? Math.min(100, Math.max(0, Number(progress.percent)))
              : 100,
            completedSections: progress.completedSections ?? progress.totalSections ?? 5,
            totalSections: progress.totalSections ?? 5,
            currentSection: progress.currentSection || '',
          });
          setDrafts(generatedProcesses);
          setGenerationId(progress.generationId);
          setGenerationSource(progress.source || '');
          message.success(progress.matched ? '已匹配工序模板，确认后保存' : `已生成 ${generatedProcesses.length} 道工序，确认后保存`);
          await new Promise((resolve) => window.setTimeout(resolve, 350));
          if (generationRun.current === run) setGenerationProgress(null);
          return;
        }

        const backendPercent = Number(progress.percent);
        setGenerationProgress({
          percent: Number.isFinite(backendPercent) ? Math.min(99, Math.max(0, backendPercent)) : 0,
          completedSections: progress.completedSections ?? 0,
          totalSections: progress.totalSections ?? 5,
          currentSection: progress.currentSection || '',
        });
        await delay(1000);
      }
    } catch (err) {
      if (generationRun.current === run) {
        setGenerationProgress(null);
        const text = err instanceof Error && err.message === '工序生成超时，请重试'
          ? err.message
          : err instanceof ApiError && !err.status
            ? '查询生成进度失败，请稍后重试'
            : readErrorMessage(err, '生成工序失败');
        setGenerationError(text);
      }
    } finally {
      if (generationRun.current === run) generationInProgress.current = false;
    }
  };

  const openStylePick = async () => {
    if (orderedProcesses.length > 0) {
      message.warning('计划里已有工序，不能整表覆盖');
      return;
    }
    setSelectedStyleId(null);
    setStyleError('');
    setStyleOpen(true);
    setStylesLoading(true);
    try {
      setStyles(await styleApi.list());
    } catch (err) {
      setStyles([]);
      setStyleError(readErrorMessage(err, '款式加载失败'));
    } finally {
      setStylesLoading(false);
    }
  };

  const applyStyle = async () => {
    if (!id) return;
    if (orderedProcesses.length > 0) {
      message.warning('计划里已有工序，不能整表覆盖');
      setStyleOpen(false);
      return;
    }
    if (!selectedStyleId) {
      setStyleError('请选择款式');
      return;
    }
    setStyleSaving(true);
    setStyleError('');
    try {
      const saved = await processApi.applyStyle(id, selectedStyleId);
      message.success(saved.message || '已按款式写入工序');
      setStyleOpen(false);
      await load();
    } catch (err) {
      const text = readErrorMessage(err, '写入工序失败');
      setStyleError(text);
      message.error(text);
    } finally {
      setStyleSaving(false);
    }
  };

  const closeGenerate = () => {
    generationRun.current += 1;
    generationInProgress.current = false;
    setGenerationProgress(null);
    setReplaceConfirmOpen(false);
    setGenerateOpen(false);
  };

  const persistDrafts = () => {
    if (!id || !drafts.length) return;
    if (orderedProcesses.length > 0) {
      setReplaceConfirmOpen(true);
      return;
    }
    void saveFirstDraft();
  };

  const saveFirstDraft = async () => {
    if (!id || !drafts.length) return;
    try {
      const saved = await processApi.save(id, drafts, generationId);
      message.success(saved.message);
      setDrafts([]);
      closeGenerate();
      await load();
    } catch (err) {
      message.error(processSaveError(err, '保存工序失败'));
    }
  };

  const confirmReplace = async () => {
    if (!id || !drafts.length) return;
    try {
      await processApi.replace(id, { processes: drafts }, generationId);
      message.success('已重新生成工序');
      setDrafts([]);
      closeGenerate();
      await load();
    } catch (err) {
      message.error(processSaveError(err, '重新生成工序失败'));
    }
  };

  const insertProcess = async (input: ProcessInsertRequest) => {
    if (!id) return;
    try {
      const saved = await processApi.insert(id, input);
      message.success(saved.message || '已增加工序');
      await load();
    } catch (err) {
      message.error(readErrorMessage(err, '增加工序失败'));
      throw err;
    }
  };

  const updateProcess = async (processId: string, input: Partial<ProcessStep>) => {
    try {
      message.success(await processApi.update(processId, input));
      await load();
    } catch (err) {
      message.error(readErrorMessage(err, '保存工序失败'));
      throw err;
    }
  };

  const deleteProcess = async (processId: string) => {
    try {
      message.success(await processApi.remove(processId));
      await load();
    } catch (err) {
      message.error(readErrorMessage(err, '删除工序失败'));
      throw err;
    }
  };

  const reorderProcesses = async (ids: string[], categoryChange?: ProcessCategoryChange) => {
    if (!id) return;
    let categoryUpdated = false;
    try {
      if (categoryChange) {
        await processApi.update(categoryChange.id, { category: categoryChange.category });
        categoryUpdated = true;
      }
      await processApi.reorder(id, ids);
      await load();
    } catch (err) {
      let rollbackFailed = false;
      if (categoryUpdated && categoryChange) {
        try {
          await processApi.update(categoryChange.id, { category: categoryChange.previousCategory });
        } catch {
          rollbackFailed = true;
        }
      }
      await load();
      const error = readErrorMessage(err, '调整工序顺序失败');
      message.error(rollbackFailed ? `${error}；类别回滚失败，请检查工序类别` : error);
      throw err;
    }
  };

  const savePiece = async () => {
    if (!id) return;
    const values = await pieceForm.validateFields();
    try {
      const input = { planId: id, ...values };
      if (editingPiece) {
        message.success(await pieceWorkApi.update(editingPiece.id, input));
      } else {
        const created = await pieceWorkApi.create(input);
        message.success(created.message);
      }
      setPieceOpen(false);
      setEditingPiece(null);
      await load();
    } catch (err) {
      message.error(readErrorMessage(err));
    }
  };

  const employeeName = (employeeId: string) => employees.find((item) => item.id === employeeId)?.name || employeeId;
  const processName = (processId?: string) => orderedProcesses.find((item) => item.id === processId)?.name || processId || '-';

  return (
    <div className="page-container frontline-page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h1>{plan?.productName || '生产计划'}</h1>
        <Button onClick={() => navigate('/capacity')}>返回</Button>
      </div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      {plan && (
        <Descriptions bordered size="small" column={1} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="目标产量">{plan.targetQty}</Descriptions.Item>
          <Descriptions.Item label="日期">{plan.startDate?.slice(0, 10)} 至 {plan.endDate?.slice(0, 10)}</Descriptions.Item>
          <Descriptions.Item label="状态">{planStatusLabel(plan.status)}</Descriptions.Item>
          <Descriptions.Item label="标记"><PlanFlags dueSoon={plan.dueSoon} overproduced={plan.overproduced} /></Descriptions.Item>
          <Descriptions.Item label="款式">{[plan.clothingType, plan.craftType, plan.material].filter(Boolean).join(' / ') || '-'}</Descriptions.Item>
        </Descriptions>
      )}
      {plan?.styleId && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title="工序和默认单价是从款式档案复制来的。在这张计划里改单价，不会改回款式。"
        />
      )}

      <Card
        title="工序"
        loading={loading}
        extra={canWriteCore && !loading && (
          orderedProcesses.length > 0 ? (
            <Button onClick={openGenerate}>重新生成</Button>
          ) : (
            <Space>
              <Button onClick={() => { void openStylePick(); }}>从款式写入</Button>
              <Button onClick={openGenerate}>生成工序</Button>
            </Space>
          )
        )}
        style={{ marginBottom: 16 }}
      >
        <ProcessEditor
          processes={orderedProcesses}
          canWrite={canWriteCore}
          onInsert={insertProcess}
          onUpdate={updateProcess}
          onDelete={deleteProcess}
          onReorder={reorderProcesses}
        />
      </Card>

      <Card
        title="计件"
        extra={canWriteCore && <Button onClick={() => { pieceForm.resetFields(); setPieceOpen(true); }} disabled={!orderedProcesses.length}>登记计件</Button>}
      >
        <AppTable
          rowKey="id"
          dataSource={pieceWorks}
          locale={{ emptyText: '还没有计件记录' }}
          pagination={false}
          columns={[
            { title: '员工', dataIndex: 'employeeId', render: (value: string) => employeeName(value) },
            { title: '工序', dataIndex: 'processId', render: (value) => processName(value) },
            { title: '数量', dataIndex: 'quantity' },
            { title: '备注', dataIndex: 'remark', render: (value) => value || '-' },
            {
              title: '操作',
              render: (_value, row) => canWriteCore
                ? <Button size="small" onClick={() => openPieceEditor(row)}>编辑计件</Button>
                : '—',
            },
          ]}
        />
      </Card>

      <Modal title="生成并保存工序" open={generateOpen} onCancel={closeGenerate} footer={null} destroyOnHidden>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={orderedProcesses.length > 0
            ? '工序模板不含单价，保存后每道工序单价为 0 元，请在这张计划的工序里填写。'
            : '只用于第一稿。工序模板不含单价，保存后每道工序单价为 0 元，请在这张计划的工序里填写。'}
        />
        <Form form={generateForm} layout="vertical">
          <Form.Item name="clothingType" label="服装类型" rules={[{ required: true, message: '请填写服装类型' }]}><Input /></Form.Item>
          <Form.Item name="craftType" label="工艺" rules={[{ required: true, message: '请填写工艺' }]}><Input /></Form.Item>
          <Form.Item name="material" label="面料" rules={[{ required: true, message: '请填写面料' }]}><Input /></Form.Item>
          {generationProgress && (
            <div aria-live="polite" style={{ marginBottom: 16 }}>
              <p style={{ marginBottom: 4, fontWeight: 600 }}>正在生成工序</p>
              {generationProgress.currentSection && (
                <p style={{ marginBottom: 4 }}>正在生成：{generationProgress.currentSection}</p>
              )}
              <p style={{ marginBottom: 8 }}>
                已完成 {generationProgress.completedSections}/{generationProgress.totalSections} 个环节
              </p>
              <Progress percent={generationProgress.percent} />
            </div>
          )}
          {generationError && (
            <Alert type="error" showIcon style={{ marginBottom: 16 }} title={generationError} />
          )}
          {replaceConfirmOpen ? (
            <div
              role="alertdialog"
              aria-labelledby="replace-confirm-title"
              style={{ padding: 12, background: '#fff7e6', border: '1px solid #ffd591', borderRadius: 8 }}
            >
              <p id="replace-confirm-title" style={{ fontWeight: 600, marginBottom: 8 }}>确认重新生成</p>
              <p>{REPLACE_CONFIRM_TEXT}</p>
              <Space wrap>
                <Button onClick={() => setReplaceConfirmOpen(false)}>取消</Button>
                <Button danger type="primary" onClick={() => void confirmReplace()}>确认替换</Button>
              </Space>
            </div>
          ) : (
            <Space wrap>
              <Button onClick={generate} loading={Boolean(generationProgress)} disabled={Boolean(generationProgress)}>
                生成预览
              </Button>
              <Button type="primary" disabled={!drafts.length} onClick={persistDrafts}>保存到计划</Button>
            </Space>
          )}
        </Form>
        {drafts.length > 0 && (
          <>
            {generationSourceLabel(generationSource) && (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: 16 }}
                title={`来源：${generationSourceLabel(generationSource)}`}
              />
            )}
            <AppTable
              style={{ marginTop: 16 }}
              rowKey={(_, index) => String(index)}
              pagination={false}
              dataSource={drafts}
              columns={[
                { title: '序号', render: (_, __, index) => index + 1 },
                { title: '工序', dataIndex: 'name' },
                { title: '单价', render: () => '0.00 元' },
                { title: '说明', dataIndex: 'description', render: (value) => value || '-' },
              ]}
            />
          </>
        )}
      </Modal>

      <Modal
        title="从款式写入工序"
        open={styleOpen}
        onCancel={() => setStyleOpen(false)}
        onOk={() => { void applyStyle(); }}
        confirmLoading={styleSaving}
        okText="写入工序"
        cancelText="取消"
        okButtonProps={{ disabled: !selectedStyleId }}
        width="min(880px, calc(100vw - 32px))"
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title="把所选款式当前的工序和默认单价复制到这张还没有工序的计划。之后在计划里改单价，不会改回款式。款式若还没有工序，无法写入。"
        />
        {styleError && <Alert title={styleError} type="error" showIcon style={{ marginBottom: 16 }} />}
        <StylePicker
          styles={styles}
          loading={stylesLoading}
          value={selectedStyleId}
          onChange={(styleId) => {
            setSelectedStyleId(styleId);
            setStyleError('');
          }}
        />
      </Modal>

      <Modal
        title={editingPiece ? '修改计件' : '登记计件'}
        open={pieceOpen}
        onCancel={() => { setPieceOpen(false); setEditingPiece(null); }}
        onOk={savePiece}
        okText="保存"
        cancelText="取消"
      >
        <Form form={pieceForm} layout="vertical">
          <Form.Item name="employeeId" label="员工" rules={[{ required: true, message: '请选择员工' }]}>
            <Select options={employees.map((item) => ({ value: item.id, label: item.name }))} />
          </Form.Item>
          <Form.Item name="processId" label="工序" rules={[{ required: true, message: '请选择工序' }]}>
            <Select options={orderedProcesses.map((item, index) => ({ value: item.id, label: `${index + 1}. ${item.name}` }))} />
          </Form.Item>
          <Form.Item name="quantity" label="数量" rules={[{ required: true, message: '请输入数量' }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remark" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CapacityDetail;
