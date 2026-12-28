import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Empty, InputNumber, Modal, Select, Space, message } from 'antd';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { useNavigate } from 'react-router-dom';
import AppTable from '../../components/AppTable';
import { ApiError, readErrorMessage } from '../../domain/apiEnvelope';
import { useAccess } from '../../hooks/useAccess';
import { capacityApi, planStatusLabel, type ProductionPlan } from '../../services/capacity';
import {
  pieceWorkAnomalyTypeLabel,
  pieceWorkApi,
  type PendingPieceWorkAttribution,
  type PieceWorkAllocation,
  type PieceWorkVerificationItem,
  type PieceWorkReviewResult,
} from '../../services/pieceWork';
import { processApi, type ProcessRecord } from '../../services/process';
import { useFactoryStore } from '../../stores/factoryStore';

interface AllocationDraft {
  planId: string;
  processId: string;
  quantity: number | null;
}

dayjs.extend(utc);
dayjs.extend(timezone);

const PieceWorkReview = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const { role, canWriteCore } = useAccess();
  const navigate = useNavigate();
  const [rows, setRows] = useState<PieceWorkVerificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string>();
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [pendingRows, setPendingRows] = useState<PendingPieceWorkAttribution[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const pendingRequest = useRef(0);
  const [resolvingAttribution, setResolvingAttribution] = useState<PendingPieceWorkAttribution | null>(null);
  const [attributionNotice, setAttributionNotice] = useState<{ text: string; type: 'success' | 'info' }>();
  const isPlatformAdmin = role?.toUpperCase() === 'SUPER_ADMIN';
  const canReview = canWriteCore || isPlatformAdmin || rows.length > 0;

  const load = useCallback(async () => {
    if (!factory?.id) return;
    setLoading(true);
    setError('');
    try {
      const result = await pieceWorkApi.listVerification();
      setRows(result.items);
      setNote(result.note || '');
    } catch (err) {
      setError(readErrorMessage(err, '异常计件加载失败'));
    } finally {
      setLoading(false);
    }
  }, [factory?.id]);

  const loadPendingAttributions = useCallback(async () => {
    if (!factory?.id || !canWriteCore) return;
    const request = ++pendingRequest.current;
    setPendingLoading(true);
    setPendingError('');
    try {
      const items = await pieceWorkApi.listPendingAttributions();
      if (request === pendingRequest.current) setPendingRows(items);
    } catch (err) {
      if (request === pendingRequest.current) setPendingError(readErrorMessage(err, '待归属报工加载失败'));
    } finally {
      if (request === pendingRequest.current) setPendingLoading(false);
    }
  }, [canWriteCore, factory?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPendingRows([]);
    void loadPendingAttributions();
    return () => { pendingRequest.current += 1; };
  }, [loadPendingAttributions]);

  const review = async (row: PieceWorkVerificationItem, result: PieceWorkReviewResult) => {
    setSavingId(row.fingerprint);
    let responseMessage: string;
    try {
      responseMessage = await pieceWorkApi.reviewVerification(row.fingerprint, result);
    } catch (err) {
      message.error(readErrorMessage(err, '核对结果保存失败'));
      setSavingId(undefined);
      return;
    }

    const status = result === '属实' ? 'CONFIRMED' : 'NEEDS_CORRECTION';
    setRows((current) => current.map((item) => item.fingerprint === row.fingerprint
      ? { ...item, status, result }
      : item));
    message.success(responseMessage || `已核对为${result}`);

    if (result === '需更正') {
      if (!canWriteCore) {
        message.info('核对结果已保存。当前账号没有修改计件权限，请由有权限的管理员或经理修改。');
        setSavingId(undefined);
        return;
      }

      if (row.type === 'MISSING_DAILY_REPORT') {
        message.info('核对结果已保存。漏报项缺少计划编号，无法定位单条计件，请由有权限的管理员或经理核实后处理。');
        setSavingId(undefined);
        return;
      }

      if (row.type !== 'HIGH_DAILY_OUTPUT' && row.type !== 'HISTORICAL_CHANGE') {
        message.info('核对结果已保存。该异常涉及计划或工序整体，没有可直接定位的单条计件，请由有权限的管理员或经理核查处理。');
        setSavingId(undefined);
        return;
      }

      if (row.type === 'HISTORICAL_CHANGE') {
        message.info('核对结果已保存。未能唯一定位对应计件，请由有权限的管理员或经理核实后修改。');
        setSavingId(undefined);
        return;
      }

      const { details } = row;
      const planId = details.planId || entityId(details.plan);
      const employeeId = details.employeeId || entityId(details.employee);
      const processId = details.processId || entityId(details.process);
      if (!planId || !employeeId || !processId || !details.date) {
        message.info('核对结果已保存。异常信息不足以定位单条计件，请到计划详情里人工选择并修改。');
        setSavingId(undefined);
        return;
      }

      try {
        const pieces = (await pieceWorkApi.list(planId)).filter((piece) => (
          piece.employeeId === employeeId
          && piece.processId === processId
        ));
        const candidates = pieces.filter((piece) => piece.completedAt
          && dayjs(piece.completedAt).isValid()
          && dayjs(piece.completedAt).tz('Asia/Shanghai').format('YYYY-MM-DD') === details.date);
        if (candidates.length === 1 && pieces.every((piece) => piece.completedAt && dayjs(piece.completedAt).isValid())) {
          navigate(`/capacity/${encodeURIComponent(planId)}?${new URLSearchParams({
            editPieceWorkId: candidates[0].id,
          }).toString()}`);
        } else {
          message.info('核对结果已保存。未能唯一定位对应计件，请到计划详情里人工选择并修改。');
        }
      } catch {
        message.info('核对结果已保存，但计件列表加载失败，请由有权限的管理员或经理核实后修改。');
      }
    }
    setSavingId(undefined);
  };

  if (!factory) return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h1>异常计件核对</h1>
        <Button onClick={() => { void load(); void loadPendingAttributions(); }} loading={loading || pendingLoading}>刷新</Button>
      </div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        title="异常仅供组长或管理员辅助核对，由人工判断；不会自动扣工资，也不会拦截计件上报。"
      />
      {!canWriteCore && !isPlatformAdmin && rows.length === 0 && !loading && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title="当前没有待核对异常。列表为空时无法区分组长暂无异常和无核对权限账号；如需核对权限，请联系管理员确认。"
        />
      )}
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      {note && <Alert title={note} type="info" showIcon style={{ marginBottom: 16 }} />}
      {canWriteCore && (
        <Card title="待归属报工" style={{ marginBottom: 16 }}>
          {attributionNotice && (
            <Alert
              type={attributionNotice.type}
              showIcon
              closable
              onClose={() => setAttributionNotice(undefined)}
              title={attributionNotice.text}
              style={{ marginBottom: 12 }}
            />
          )}
          {pendingError && <Alert title={pendingError} type="error" showIcon style={{ marginBottom: 12 }} />}
          <AppTable
            rowKey="id"
            loading={pendingLoading}
            dataSource={pendingRows}
            locale={{ emptyText: '暂无待归属报工' }}
            scroll={{ x: 760 }}
            columns={[
              { title: '日期', dataIndex: 'date' },
              {
                title: '员工',
                render: (_value, row) => `${row.employee.name}${row.employee.employeeId ? `（工号 ${row.employee.employeeId}）` : ''}`,
              },
              { title: '数量', dataIndex: 'quantity', align: 'right' },
              { title: '备注', dataIndex: 'remark', render: (value) => value || '—' },
              { title: '状态', render: () => '待处理' },
              {
                title: '操作',
                render: (_value, row) => (
                  <Button size="small" type="primary" onClick={() => {
                    setAttributionNotice(undefined);
                    setResolvingAttribution(row);
                  }}>
                    处理归属
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}
      {resolvingAttribution && (
        <AttributionResolveModal
          key={resolvingAttribution.id}
          attribution={resolvingAttribution}
          onCancel={() => setResolvingAttribution(null)}
          onResolved={(result, summary) => {
            setResolvingAttribution(null);
            setAttributionNotice(result.duplicate
              ? { type: 'info', text: '这条报工已由其他请求处理，本次未重复计件；请刷新列表确认最新状态。' }
              : { type: 'success', text: `归属已保存：${summary}` });
            void loadPendingAttributions();
          }}
        />
      )}
      <AppTable
        rowKey="fingerprint"
        loading={loading}
        dataSource={rows}
        locale={{ emptyText: '暂无异常计件' }}
        scroll={{ x: 1000 }}
        columns={[
          { title: '异常类型', dataIndex: 'type', render: (value) => pieceWorkAnomalyTypeLabel(value) },
          { title: '员工', render: (_value, row) => entityLabel(row.details.employeeName || row.details.employee) || '—' },
          { title: '生产计划', render: (_value, row) => entityLabel(row.details.planName || row.details.plan) || '—' },
          { title: '工序', render: (_value, row) => entityLabel(row.details.processName || row.details.process) || '—' },
          {
            title: '数量',
            render: (_value, row) => {
              const current = row.details.current;
              const quantity = typeof current === 'object' && current !== null
                ? current.quantity
                : current;
              return (row.type === 'HISTORICAL_CHANGE' ? quantity : row.details.quantity) ?? '—';
            },
            align: 'right',
          },
          { title: '原因', render: (_value, row) => row.details.reason || '—' },
          {
            title: '核对结果',
            key: 'review',
            render: (_value, row) => row.status === 'PENDING' && canReview ? (
              <Space wrap>
                <Button
                  size="small"
                  loading={savingId === row.fingerprint}
                  disabled={!!savingId && savingId !== row.fingerprint}
                  onClick={() => void review(row, '属实')}
                >
                  属实
                </Button>
                <Button
                  size="small"
                  type="primary"
                  loading={savingId === row.fingerprint}
                  disabled={!!savingId && savingId !== row.fingerprint}
                  onClick={() => void review(row, '需更正')}
                >
                  需更正
                </Button>
              </Space>
            ) : row.result || (row.status === 'CONFIRMED' ? '属实' : row.status === 'NEEDS_CORRECTION' ? '需更正' : '待核对'),
          },
        ]}
      />
    </div>
  );
};

function AttributionResolveModal({
  attribution,
  onCancel,
  onResolved,
}: {
  attribution: PendingPieceWorkAttribution;
  onCancel: () => void;
  onResolved: (result: Awaited<ReturnType<typeof pieceWorkApi.resolveAttribution>>, summary: string) => void;
}) {
  const [plans, setPlans] = useState<ProductionPlan[]>([]);
  const [processesByPlan, setProcessesByPlan] = useState<Record<string, ProcessRecord[]>>({});
  const [allocations, setAllocations] = useState<AllocationDraft[]>([
    { planId: '', processId: '', quantity: attribution.quantity },
  ]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingProcesses, setLoadingProcesses] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    capacityApi.list()
      .then((items) => {
        if (active) setPlans(items);
      })
      .catch((err) => {
        if (active) setError(readErrorMessage(err, '生产计划加载失败'));
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => { active = false; };
  }, []);

  const updateAllocation = (index: number, patch: Partial<AllocationDraft>) => {
    setAllocations((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, ...patch } : item
    )));
  };

  const choosePlan = async (index: number, planId: string) => {
    updateAllocation(index, { planId, processId: '' });
    if (!planId || processesByPlan[planId] || loadingProcesses[planId]) return;
    setLoadingProcesses((current) => ({ ...current, [planId]: true }));
    try {
      const processes = await processApi.listByPlan(planId);
      setProcessesByPlan((current) => ({ ...current, [planId]: processes }));
    } catch (err) {
      setError(readErrorMessage(err, '工序加载失败'));
    } finally {
      setLoadingProcesses((current) => ({ ...current, [planId]: false }));
    }
  };

  const submit = async () => {
    setError('');
    if (!allocations.length || allocations.some((item) => (
      !item.planId || !item.processId || !Number.isInteger(item.quantity) || (item.quantity ?? 0) <= 0
    ))) {
      setError('请为每一行选择生产计划、工序，并填写正整数数量。');
      return;
    }
    const total = allocations.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
    if (total !== attribution.quantity) {
      setError(`分配数量合计必须等于日报数量 ${attribution.quantity}，当前合计 ${total}。`);
      return;
    }
    const combinations = allocations.map((item) => `${item.planId}\u0000${item.processId}`);
    if (new Set(combinations).size !== combinations.length) {
      setError('同一生产计划和工序不能重复添加，请合并数量。');
      return;
    }

    const payload: PieceWorkAllocation[] = allocations.map((item) => ({
      planId: item.planId,
      processId: item.processId,
      quantity: item.quantity as number,
    }));
    setSaving(true);
    try {
      const result = await pieceWorkApi.resolveAttribution(attribution.id, payload);
      const summary = payload.map((item) => {
        const plan = plans.find((candidate) => candidate.id === item.planId);
        const process = processesByPlan[item.planId]?.find((candidate) => candidate.id === item.processId);
        return `${plan?.productName || '生产计划'} / ${process?.name || '工序'}：${item.quantity}`;
      }).join('；');
      onResolved(result, summary);
    } catch (err) {
      if (err instanceof ApiError && err.code === 4090) {
        const count = Number(err.data?.unlinkedPieceWorkCount);
        setError(Number.isInteger(count) && count > 0
          ? `该员工在日报日期还有 ${count} 条未关联的旧计件，请先核对旧计件；系统不会猜测其来源。`
          : '这条记录的状态已变化，请刷新待归属列表后重试。');
      } else {
        setError(readErrorMessage(err, '归属处理失败'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`处理待归属报工：${attribution.employee.name} · ${attribution.date}`}
      open
      onCancel={onCancel}
      onOk={() => void submit()}
      confirmLoading={saving}
      okText="确认归属"
      cancelText="取消"
      width="min(760px, calc(100vw - 32px))"
    >
      <p>日报数量：{attribution.quantity}；请把全部数量分配到一个或多个生产计划和工序。</p>
      {attribution.remark && <p>备注：{attribution.remark}</p>}
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 12 }} />}
      {allocations.map((allocation, index) => (
        <div key={index} style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) minmax(140px, 1fr) 100px auto', gap: 8, marginBottom: 8 }}>
          <Select
            aria-label={`第 ${index + 1} 行生产计划`}
            placeholder="选择生产计划"
            loading={loadingPlans}
            value={allocation.planId || undefined}
            options={plans.map((plan) => ({
              value: plan.id,
              label: `${plan.productName}（${planStatusLabel(plan.status)}，${plan.startDate?.slice(0, 10) || '未设置'} 至 ${plan.endDate?.slice(0, 10) || '未设置'}，编号 ${plan.id}）`,
            }))}
            onChange={(value) => void choosePlan(index, value)}
          />
          <Select
            aria-label={`第 ${index + 1} 行工序`}
            placeholder="选择工序"
            disabled={!allocation.planId}
            loading={loadingProcesses[allocation.planId]}
            value={allocation.processId || undefined}
            options={(processesByPlan[allocation.planId] || []).map((process) => ({
              value: process.id,
              label: process.name,
            }))}
            onChange={(value) => updateAllocation(index, { processId: value })}
          />
          <InputNumber
            aria-label={`第 ${index + 1} 行数量`}
            min={1}
            precision={0}
            value={allocation.quantity}
            onChange={(value) => updateAllocation(index, { quantity: typeof value === 'number' ? value : null })}
          />
          <Button
            aria-label={`删除第 ${index + 1} 行`}
            disabled={allocations.length === 1}
            onClick={() => setAllocations((current) => current.filter((_, itemIndex) => itemIndex !== index))}
          >
            删除
          </Button>
        </div>
      ))}
      <Space wrap>
        <Button onClick={() => setAllocations((current) => [...current, { planId: '', processId: '', quantity: null }])}>
          添加分配行
        </Button>
        <span>已分配：{allocations.reduce((sum, item) => sum + (item.quantity || 0), 0)} / {attribution.quantity}</span>
      </Space>
    </Modal>
  );
}

function entityId(value?: string | { id?: string }): string | undefined {
  return typeof value === 'string' ? undefined : value?.id;
}

function entityLabel(value?: string | { name?: string; productName?: string }): string {
  if (typeof value === 'string') return value;
  return value?.name || value?.productName || '';
}

export default PieceWorkReview;
