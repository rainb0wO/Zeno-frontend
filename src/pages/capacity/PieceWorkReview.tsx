import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Space, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import AppTable from '../../components/AppTable';
import { readErrorMessage } from '../../domain/apiEnvelope';
import {
  pieceWorkAnomalyTypeLabel,
  pieceWorkApi,
  type PieceWorkVerificationItem,
  type PieceWorkReviewResult,
} from '../../services/pieceWork';
import { useFactoryStore } from '../../stores/factoryStore';

const PieceWorkReview = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const navigate = useNavigate();
  const [rows, setRows] = useState<PieceWorkVerificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string>();
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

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
    try {
      const responseMessage = await pieceWorkApi.reviewVerification(row.fingerprint, result);
      const status = result === '属实' ? 'CONFIRMED' : 'NEEDS_CORRECTION';
      setRows((current) => current.map((item) => item.fingerprint === row.fingerprint
        ? { ...item, status, result }
        : item));
      message.success(responseMessage || `已核对为${result}`);
      if (result === '需更正') {
        const details = row.details;
        const pieceWorkId = details.pieceWorkId;
        const planId = details.planId || entityId(details.plan);
        if (!planId) {
          message.error('核对结果已保存，但异常记录缺少计划编号，无法打开修改计件');
          return;
        }
        const params = pieceWorkId
          ? new URLSearchParams({ editPieceWorkId: pieceWorkId })
          : new URLSearchParams({
            newPieceWork: '1',
            employeeId: details.employeeId || entityId(details.employee) || '',
            processId: details.processId || entityId(details.process) || '',
            quantity: details.quantity == null ? '' : String(details.quantity),
          });
        navigate(`/capacity/${encodeURIComponent(planId)}?${params.toString()}`);
      }
    } catch (err) {
      message.error(readErrorMessage(err, '核对结果保存失败'));
    } finally {
      setSavingId(undefined);
    }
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
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      {note && <Alert title={note} type="info" showIcon style={{ marginBottom: 16 }} />}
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
          { title: '数量', render: (_value, row) => row.details.quantity ?? '—', align: 'right' },
          { title: '原因', render: (_value, row) => row.details.reason || '—' },
          {
            title: '核对结果',
            key: 'review',
            render: (_value, row) => row.status === 'PENDING' ? (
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
            ) : row.result || (row.status === 'CONFIRMED' ? '属实' : '需更正'),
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
