import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Space, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import AppTable from '../../components/AppTable';
import { readErrorMessage } from '../../domain/apiEnvelope';
import { useAccess } from '../../hooks/useAccess';
import {
  pieceWorkAnomalyTypeLabel,
  pieceWorkApi,
  type PieceWorkAnomaly,
  type PieceWorkReviewResult,
} from '../../services/pieceWork';
import { useFactoryStore } from '../../stores/factoryStore';

const PieceWorkReview = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const navigate = useNavigate();
  const [rows, setRows] = useState<PieceWorkAnomaly[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string>();
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!factory?.id) return;
    setLoading(true);
    setError('');
    try {
      setRows(await pieceWorkApi.listAnomalies());
    } catch (err) {
      setError(readErrorMessage(err, '异常计件加载失败'));
    } finally {
      setLoading(false);
    }
  }, [factory?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const review = async (row: PieceWorkAnomaly, result: PieceWorkReviewResult) => {
    setSavingId(row.id);
    try {
      const responseMessage = await pieceWorkApi.reviewAnomaly(row.id, result);
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, status: result } : item));
      message.success(responseMessage || (result === 'VALID' ? '已核对为属实' : '已标记为需更正'));
      if (result === 'CORRECTION_REQUIRED') {
        const params = row.pieceWorkId
          ? new URLSearchParams({ editPieceWorkId: row.pieceWorkId })
          : new URLSearchParams({
            newPieceWork: '1',
            employeeId: row.employeeId,
            processId: row.processId,
            quantity: String(row.quantity),
          });
        navigate(`/capacity/${encodeURIComponent(row.planId)}?${params.toString()}`);
      }
    } catch (err) {
      message.error(readErrorMessage(err, '核对结果保存失败'));
    } finally {
      setSavingId(undefined);
    }
  };

  if (!canWriteCore) {
    return <div className="page-container"><Empty description="仅管理员和经理可核对异常计件" /></div>;
  }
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
      <AppTable
        rowKey="id"
        loading={loading}
        dataSource={rows}
        locale={{ emptyText: '暂无异常计件' }}
        scroll={{ x: 1000 }}
        columns={[
          { title: '异常类型', dataIndex: 'type', render: (value) => pieceWorkAnomalyTypeLabel(value) },
          { title: '员工', dataIndex: 'employeeName' },
          { title: '生产计划', dataIndex: 'planName' },
          { title: '工序', dataIndex: 'processName' },
          { title: '数量', dataIndex: 'quantity', align: 'right' },
          { title: '原因', dataIndex: 'reason', render: (value) => value || '—' },
          {
            title: '核对结果',
            key: 'review',
            render: (_value, row) => row.status === 'PENDING' ? (
              <Space wrap>
                <Button
                  size="small"
                  loading={savingId === row.id}
                  disabled={!!savingId && savingId !== row.id}
                  onClick={() => void review(row, 'VALID')}
                >
                  属实
                </Button>
                <Button
                  size="small"
                  type="primary"
                  loading={savingId === row.id}
                  disabled={!!savingId && savingId !== row.id}
                  onClick={() => void review(row, 'CORRECTION_REQUIRED')}
                >
                  需更正
                </Button>
              </Space>
            ) : row.status === 'VALID' ? '属实' : '需更正',
          },
        ]}
      />
    </div>
  );
};

export default PieceWorkReview;
