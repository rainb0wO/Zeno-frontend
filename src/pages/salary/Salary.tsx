import { useEffect, useState } from 'react';
import { Alert, Button, Card, DatePicker, Empty, InputNumber, Select, Space, Table, message } from 'antd';
import type { TableProps } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { readErrorMessage } from '../../domain/apiEnvelope';
import { getShanghaiMonth } from '../../domain/salary';
import { useAccess } from '../../hooks/useAccess';
import { capacityApi, type ProductionPlan } from '../../services/capacity';
import { personnelApi, type Employee } from '../../services/personnel';
import { pieceWorkApi, type PieceWorkDetail } from '../../services/pieceWork';
import { salaryApi, type SalaryReportRow } from '../../services/salary';
import { useFactoryStore } from '../../stores/factoryStore';

type SalaryDraft = Pick<SalaryReportRow, 'performance' | 'attendanceBonus' | 'fine'>;

const formatAmount = (value: number) => `¥${Number(value ?? 0).toFixed(2)}`;

const SalaryPage = () => {
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const [month, setMonth] = useState<Dayjs>(() => dayjs(`${getShanghaiMonth()}-01`));
  const [employeeId, setEmployeeId] = useState<string>();
  const [planId, setPlanId] = useState<string>();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [plans, setPlans] = useState<ProductionPlan[]>([]);
  const [salaries, setSalaries] = useState<SalaryReportRow[]>([]);
  const [details, setDetails] = useState<PieceWorkDetail[]>([]);
  const [totalQuantity, setTotalQuantity] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, SalaryDraft>>({});
  const [loading, setLoading] = useState(false);
  const [savingEmployeeId, setSavingEmployeeId] = useState<string>();
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const monthValue = month.format('YYYY-MM');

  useEffect(() => {
    if (!factory?.id || !canWriteCore) return;
    let active = true;
    const loadFilters = async () => {
      try {
        const [employeePage, planRows] = await Promise.all([
          personnelApi.list({ page: 1, pageSize: 100 }),
          capacityApi.list(),
        ]);
        const allEmployees = [...employeePage.employees];
        for (let page = 2; page <= Math.ceil(employeePage.total / 100); page += 1) {
          const nextPage = await personnelApi.list({ page, pageSize: 100 });
          allEmployees.push(...nextPage.employees);
        }
        if (active) {
          setEmployees(allEmployees);
          setPlans(planRows);
        }
      } catch (err) {
        if (active) setError(readErrorMessage(err, '筛选数据加载失败'));
      }
    };
    void loadFilters();
    return () => {
      active = false;
    };
  }, [factory?.id, canWriteCore]);

  useEffect(() => {
    if (!factory?.id || !canWriteCore) return;
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      salaryApi.report(monthValue, employeeId),
      pieceWorkApi.details({ month: monthValue, employeeId, planId }),
    ])
      .then(([report, detailResult]) => {
        if (!active) return;
        setSalaries(report.salaries);
        setDetails(detailResult.details);
        setTotalQuantity(detailResult.totalQuantity);
        setTotalAmount(detailResult.totalAmount);
        setDrafts(Object.fromEntries(report.salaries.map((row) => [
          row.employeeId,
          {
            performance: row.performance ?? 0,
            attendanceBonus: row.attendanceBonus ?? 0,
            fine: row.fine ?? 0,
          },
        ])));
      })
      .catch((err) => {
        if (active) setError(readErrorMessage(err, '工资或计件明细加载失败'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [factory?.id, canWriteCore, monthValue, employeeId, planId, reloadKey]);

  const updateDraft = (id: string, field: keyof SalaryDraft, value: number | null) => {
    setDrafts((current) => ({
      ...current,
      [id]: { ...current[id], [field]: value ?? 0 },
    }));
  };

  const saveAdjustment = async (row: SalaryReportRow) => {
    const draft = drafts[row.employeeId] ?? {
      performance: row.performance ?? 0,
      attendanceBonus: row.attendanceBonus ?? 0,
      fine: row.fine ?? 0,
    };
    if (draft.fine < 0 || !Number.isFinite(draft.fine)) {
      message.error('罚款必须是非负数');
      return;
    }
    setSavingEmployeeId(row.employeeId);
    try {
      await salaryApi.saveAdjustment({ employeeId: row.employeeId, month: monthValue, ...draft });
      message.success('工资调整已保存');
      setReloadKey((key) => key + 1);
    } catch (err) {
      message.error(readErrorMessage(err, '工资调整保存失败'));
    } finally {
      setSavingEmployeeId(undefined);
    }
  };

  const salaryColumns: TableProps<SalaryReportRow>['columns'] = [
    {
      title: '员工',
      dataIndex: 'employeeName',
      render: (_name, row) => (
        <Button type="link" onClick={() => setEmployeeId(row.employeeId)}>{row.employeeName}</Button>
      ),
    },
    { title: '计件件数', dataIndex: 'quantity', align: 'right' },
    { title: '计件工资', dataIndex: 'piecePay', align: 'right', render: formatAmount },
    {
      title: '绩效',
      dataIndex: 'performance',
      align: 'right',
      render: (_value, row) => (
        <InputNumber
          aria-label={`${row.employeeName}绩效`}
          value={drafts[row.employeeId]?.performance ?? row.performance ?? 0}
          onChange={(value) => updateDraft(row.employeeId, 'performance', value)}
        />
      ),
    },
    {
      title: '满勤奖',
      dataIndex: 'attendanceBonus',
      align: 'right',
      render: (_value, row) => (
        <InputNumber
          aria-label={`${row.employeeName}满勤奖`}
          value={drafts[row.employeeId]?.attendanceBonus ?? row.attendanceBonus ?? 0}
          onChange={(value) => updateDraft(row.employeeId, 'attendanceBonus', value)}
        />
      ),
    },
    {
      title: '罚款',
      dataIndex: 'fine',
      align: 'right',
      render: (_value, row) => (
        <InputNumber
          aria-label={`${row.employeeName}罚款`}
          min={0}
          value={drafts[row.employeeId]?.fine ?? row.fine ?? 0}
          onChange={(value) => updateDraft(row.employeeId, 'fine', value)}
        />
      ),
    },
    {
      title: '员工工资',
      dataIndex: 'totalSalary',
      align: 'right',
      render: (_value, row) => formatAmount(
        row.piecePay
          + (drafts[row.employeeId]?.performance ?? row.performance ?? 0)
          + (drafts[row.employeeId]?.attendanceBonus ?? row.attendanceBonus ?? 0)
          - (drafts[row.employeeId]?.fine ?? row.fine ?? 0),
      ),
    },
    {
      title: '操作',
      key: 'action',
      render: (_value, row) => (
        <Button
          type="primary"
          size="small"
          loading={savingEmployeeId === row.employeeId}
          onClick={() => void saveAdjustment(row)}
        >
          保存
        </Button>
      ),
    },
  ];

  const detailColumns: TableProps<PieceWorkDetail>['columns'] = [
    { title: '日期', dataIndex: 'date', render: (value: string) => value.slice(0, 10) },
    { title: '员工', dataIndex: ['employee', 'name'] },
    { title: '部门', dataIndex: ['department', 'name'], render: (value: string | null) => value || '—' },
    { title: '生产计划', dataIndex: ['plan', 'productName'] },
    { title: '工序', dataIndex: ['process', 'name'] },
    { title: '件数', dataIndex: 'quantity', align: 'right' },
    { title: '工序工价', dataIndex: 'unitPrice', align: 'right', render: formatAmount },
    { title: '金额', dataIndex: 'amount', align: 'right', render: formatAmount },
  ];

  if (!canWriteCore) {
    return <div className="page-container"><Empty description="仅管理员和经理可查看本厂工资与计件明细" /></div>;
  }
  if (!factory) return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;

  return (
    <div className="page-container">
      <div className="page-header"><h1>工资查询与计件明细</h1></div>
      <p style={{ color: '#737373' }}>
        计件工资 = Σ（每个生产计划中每道工序的计件数 × 该生产计划中该道工序的单价）。员工工资 = 计件工资 + 绩效 + 满勤奖 − 罚款；罚款按正数录入。本厂工资仅计件，满勤奖暂不自动计算。
      </p>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      <Card>
        <Space wrap>
          <DatePicker
            picker="month"
            value={month}
            inputReadOnly
            onChange={(value) => value && setMonth(value)}
            aria-label="月份"
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={employeeId}
            placeholder="本厂全部员工"
            style={{ minWidth: 200 }}
            options={employees.map((employee) => ({
              value: employee.id,
              label: `${employee.name}${employee.employeeId ? `（${employee.employeeId}）` : ''}`,
            }))}
            onChange={setEmployeeId}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={planId}
            placeholder="全部生产计划"
            style={{ minWidth: 200 }}
            options={plans.map((plan) => ({ value: plan.id, label: plan.productName }))}
            onChange={setPlanId}
          />
        </Space>
      </Card>
      <Card title="工资汇总" style={{ marginTop: 16 }}>
        <Table<SalaryReportRow>
          rowKey="employeeId"
          loading={loading}
          columns={salaryColumns}
          dataSource={salaries}
          pagination={false}
          locale={{ emptyText: '本月暂无工资记录' }}
          scroll={{ x: 900 }}
        />
      </Card>
      <Card title="计件明细" style={{ marginTop: 16 }}>
        <Table<PieceWorkDetail>
          rowKey="id"
          loading={loading}
          columns={detailColumns}
          dataSource={details}
          pagination={false}
          locale={{ emptyText: '本月暂无计件明细' }}
          scroll={{ x: 900 }}
        />
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          合计件数：{totalQuantity}；合计金额：{formatAmount(totalAmount)}
        </div>
      </Card>
    </div>
  );
};

export default SalaryPage;
