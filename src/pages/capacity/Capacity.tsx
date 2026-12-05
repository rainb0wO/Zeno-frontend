import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Select, Space, message } from 'antd';
import AppTable from '../../components/AppTable';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { readErrorMessage } from '../../domain/apiEnvelope';
import { productionPlanCreatedText } from '../../domain/styleArchive';
import { useAccess } from '../../hooks/useAccess';
import { capacityApi, planStatusLabel, type PlanInput, type ProductionPlan } from '../../services/capacity';
import { styleApi, type StyleSummary } from '../../services/style';
import { useFactoryStore } from '../../stores/factoryStore';
import { StylePicker } from '../style/StyleCards';

interface PlanForm {
  productName: string;
  targetQty: number;
  range: [dayjs.Dayjs, dayjs.Dayjs];
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'DELAYED';
  clothingType?: string;
  craftType?: string;
  material?: string;
}

const CapacityPage = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore, isFactoryAdmin } = useAccess();
  const navigate = useNavigate();
  const [form] = Form.useForm<PlanForm>();
  const [rows, setRows] = useState<ProductionPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [styles, setStyles] = useState<StyleSummary[]>([]);
  const [stylesLoading, setStylesLoading] = useState(false);
  const [stylesError, setStylesError] = useState('');
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);

  const factoryId = factory?.id;
  const load = useCallback(async () => {
    if (!factoryId) return;
    setLoading(true);
    setError('');
    try {
      setRows(await capacityApi.list());
    } catch (err) {
      setError(readErrorMessage(err, '生产计划加载失败'));
    } finally {
      setLoading(false);
    }
  }, [factoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadStyles = async () => {
    setStylesLoading(true);
    setStylesError('');
    try {
      setStyles(await styleApi.list());
    } catch (err) {
      setStyles([]);
      setStylesError(readErrorMessage(err, '款式加载失败'));
    } finally {
      setStylesLoading(false);
    }
  };

  const openCreate = () => {
    form.resetFields();
    setSelectedStyleId(null);
    setOpen(true);
    void loadStyles();
  };

  const submit = async () => {
    if (!factory?.id) return;
    let values: PlanForm;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const input: PlanInput = {
      productName: values.productName.trim(),
      targetQty: values.targetQty,
      startDate: values.range[0].format('YYYY-MM-DD'),
      endDate: values.range[1].format('YYYY-MM-DD'),
      status: values.status,
      clothingType: values.clothingType?.trim(),
      craftType: values.craftType?.trim(),
      material: values.material?.trim(),
      ...(selectedStyleId ? { styleId: selectedStyleId } : {}),
    };
    setSaving(true);
    try {
      const created = await capacityApi.create(input);
      message.success(productionPlanCreatedText(
        created.message,
        selectedStyleId ? created.copiedProcessCount ?? 0 : undefined,
      ));
      setOpen(false);
      await load();
    } catch (err) {
      message.error(readErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!factory) return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <h1>生产计划</h1>
        {canWriteCore && <Button type="primary" onClick={openCreate}>新建计划</Button>}
      </div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      <AppTable
        rowKey="id"
        loading={loading}
        dataSource={rows}
        locale={{ emptyText: '还没有生产计划' }}
        scroll={{ x: 800 }}
        columns={[
          { title: '款式 / 产品', dataIndex: 'productName' },
          { title: '目标产量', dataIndex: 'targetQty' },
          { title: '开始', dataIndex: 'startDate', render: (value: string) => value?.slice(0, 10) },
          { title: '结束', dataIndex: 'endDate', render: (value: string) => value?.slice(0, 10) },
          { title: '状态', dataIndex: 'status', render: (value) => planStatusLabel(value) },
          {
            title: '操作',
            render: (_, row) => (
              <Space wrap>
                <Button size="small" onClick={() => navigate(`/capacity/${row.id}`)}>工序与计件</Button>
                {isFactoryAdmin && (
                  <Button size="small" danger onClick={() => Modal.confirm({
                    title: `删除计划「${row.productName}」？`,
                    okText: '删除',
                    okType: 'danger',
                    cancelText: '取消',
                    onOk: async () => {
                      message.success(await capacityApi.remove(row.id));
                      await load();
                    },
                  })}>删除</Button>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Modal
        title="新建生产计划"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={submit}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        width="min(880px, calc(100vw - 32px))"
      >
        <Form form={form} layout="vertical">
          <Form.Item label="款式" extra="可选。选中后，新建计划会复制该款式的工序和默认单价。之后改款式不会改这张计划，计划上的单价仍可修改。">
            {stylesError && <Alert title={stylesError} type="error" showIcon style={{ marginBottom: 8 }} />}
            <StylePicker
              styles={styles}
              loading={stylesLoading}
              value={selectedStyleId}
              onChange={setSelectedStyleId}
            />
          </Form.Item>
          <Form.Item name="productName" label="产品名称" rules={[{ required: true, message: '请输入产品名称' }]}><Input /></Form.Item>
          <Form.Item name="targetQty" label="目标产量" rules={[{ required: true, message: '请输入目标产量' }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="range" label="起止日期" rules={[{ required: true, message: '请选择日期' }]}><DatePicker.RangePicker inputReadOnly style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="status" label="状态" initialValue="IN_PROGRESS" rules={[{ required: true, message: '请选择状态' }]}>
            <Select options={[
              { value: 'PENDING', label: '待开始' },
              { value: 'IN_PROGRESS', label: '进行中' },
              { value: 'COMPLETED', label: '已完成' },
              { value: 'DELAYED', label: '延期' },
            ]} />
          </Form.Item>
          <Form.Item name="clothingType" label="服装类型"><Input placeholder="用于生成工序，例如衬衫" /></Form.Item>
          <Form.Item name="craftType" label="工艺"><Input placeholder="例如平车" /></Form.Item>
          <Form.Item name="material" label="面料"><Input placeholder="例如纯棉" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CapacityPage;
