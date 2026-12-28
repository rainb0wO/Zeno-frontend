import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Space, message } from 'antd';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { useNavigate } from 'react-router-dom';
import AppTable from '../../components/AppTable';
import { readErrorMessage } from '../../domain/apiEnvelope';
import { useAccess } from '../../hooks/useAccess';
import { pieceWorkAnomalyTypeLabel, pieceWorkApi, type PieceWorkVerificationItem, type PieceWorkReviewResult } from '../../services/pieceWork';
import { useFactoryStore } from '../../stores/factoryStore';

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
  const isPlatformAdmin = role?.toUpperCase() === 'SUPER_ADMIN';
  const canReview = canWriteCore || isPlatformAdmin || rows.length > 0;
  const pending = rows.filter((row) => row.status === 'PENDING');
  const missingCount = pending.filter((row) => row.type === 'MISSING_DAILY_REPORT').length;
  const quantityCount = pending.filter((row) => (
    row.type === 'PROCESS_REVERSED'
    || row.type === 'HIGH_DAILY_OUTPUT'
    || row.type === 'DOWNSTREAM_LOW'
    || row.type === 'OVER_TARGET'
  )).length;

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

  useEffect(() => {
    void load();
  }, [load]);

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
        <Button onClick={() => void load()} loading={loading}>刷新</Button>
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
      {!loading && !error && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={`待核对：应报未报 ${missingCount} 项，数量异常 ${quantityCount} 项`}
          description="数量异常包括工序倒挂、单日偏高、后道明显偏低及累计超过目标；请结合下方详情人工核实。"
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
            title: '日期',
            render: (_value, row) => row.details.date
              || (typeof row.details.current === 'object' && row.details.current !== null ? row.details.current.date : undefined)
              || '—',
          },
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

function entityId(value?: string | { id?: string }): string | undefined {
  return typeof value === 'string' ? undefined : value?.id;
}

function entityLabel(value?: string | { name?: string; productName?: string }): string {
  if (typeof value === 'string') return value;
  return value?.name || value?.productName || '';
}

export default PieceWorkReview;
