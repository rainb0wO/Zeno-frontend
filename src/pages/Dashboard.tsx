import { useEffect, useState } from 'react';
import { Alert, Button, Card, Empty, Progress, Space, Spin, Statistic, Tag } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  boardView,
  completionPercent,
  isOverTarget,
  type DashboardOverview,
  type DashboardPlan,
} from '../domain/dashboard';
import { readErrorMessage } from '../domain/apiEnvelope';
import { getShanghaiMonth } from '../domain/salary';
import PlanFlags from '../components/PlanFlags';
import { useAccess } from '../hooks/useAccess';
import { dashboardApi } from '../services/dashboard';
import { planStatusLabel } from '../services/capacity';
import { pieceWorkApi, type PieceWorkVerificationItem } from '../services/pieceWork';
import { salaryApi } from '../services/salary';
import { useFactoryStore } from '../stores/factoryStore';
import { brand } from '../theme';
import './Dashboard.css';

const empty: DashboardOverview = {
  employee: { total: 0, momGrowthRate: 0 },
  capacity: { todayRate: 0, todayPlan: 0, todayActual: 0 },
  salary: { monthTotal: 0, momGrowthRate: 0, base: 0, bonus: 0, allowance: 0 },
  attendance: { todayRate: 0, shouldAttend: 0, actualAttend: 0 },
  production: {
    inProgressCount: null,
    todayOutput: null,
    completedQty: null,
    inProgressTargetQty: null,
    delayedCount: null,
    dueSoonCount: null,
  },
  capacityPlans: [],
};

function countText(value: number | null): string | number {
  return value == null ? '—' : value;
}

function OwnerSummary() {
  const navigate = useNavigate();
  const [month] = useState(() => getShanghaiMonth());
  const [salary, setSalary] = useState<number | null>(null);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [items, setItems] = useState<PieceWorkVerificationItem[] | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const fail = (message: string) => {
      if (active) setErrors((current) => [...current, message]);
    };
    salaryApi.report(month).then((report) => {
      const values = report.salaries.map((row) => [
        row.piecePay, row.performance ?? 0, row.attendanceBonus ?? 0, row.fine ?? 0,
      ]);
      if (values.some((row) => row.some((value) => typeof value !== 'number' || !Number.isFinite(value)))) {
        throw new Error('工资数据不完整');
      }
      if (active) setSalary(values.reduce((sum, [piece, performance, bonus, fine]) => sum + piece + performance + bonus - fine, 0));
    }).catch(() => fail('工资汇总加载失败，请前往工资页面查看。'));
    pieceWorkApi.details({ month }).then((result) => {
      if (!Number.isFinite(result.totalQuantity) || !Number.isFinite(result.totalAmount)) {
        throw new Error('计件汇总数据不完整');
      }
      if (active) {
        setQuantity(result.totalQuantity);
        setAmount(result.totalAmount);
      }
    }).catch(() => fail('计件汇总加载失败，请前往工资页面查看。'));
    pieceWorkApi.listVerification().then((result) => {
      if (active) {
        setItems(result.items);
        setNote(result.note || '');
      }
    }).catch(() => fail('异常核对汇总加载失败，请前往异常计件核对页面查看。'));
    return () => { active = false; };
  }, [month]);

  const pending = items?.filter((item) => item.status === 'PENDING');
  const money = (value: number | null) => value == null ? '—' : `¥${value.toFixed(2)}`;

  return (
    <Card title="经营汇总" style={{ marginTop: 16 }}>
      {errors.map((error) => <Alert key={error} title={error} type="error" showIcon style={{ marginBottom: 8 }} />)}
      <div className="board-stats">
        <Statistic title={`${month} 工资合计`} value={money(salary)} />
        <Statistic title={`${month} 计件件数`} value={countText(quantity)} />
        <Statistic title={`${month} 计件金额`} value={money(amount)} />
        <div>
          <Statistic title="待核对应报未报" value={countText(pending ? pending.filter((item) => item.type === 'MISSING_DAILY_REPORT').length : null)} />
          <Statistic title="待核对异常" value={countText(pending?.length ?? null)} style={{ marginTop: 12 }} />
        </div>
      </div>
      <div className="board-note">应报未报和异常为核对接口返回的待核对项，供人工核实，并非全部未填记录。{note}</div>
      <Space wrap>
        <Button type="link" onClick={() => navigate('/salary')}>工资与计件明细</Button>
        <Button type="link" onClick={() => navigate('/piece-work-review')}>异常计件核对</Button>
      </Space>
    </Card>
  );
}

function PlanProgress({ plan }: { plan: DashboardPlan }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const processes = plan.processes ?? [];
  const percent = completionPercent(plan.completedQty, plan.targetQty);
  const over = isOverTarget(plan.completedQty, plan.targetQty);
  const endDate = plan.endDate?.slice(0, 10);

  return (
    <div className="plan-card">
      <div className="plan-card-head">
        {plan.id ? (
          <button type="button" className="plan-open" onClick={() => navigate(`/capacity/${plan.id}`)}>
            {plan.name || '未命名计划'}
          </button>
        ) : (
          <span className="plan-title">{plan.name || '未命名计划'}</span>
        )}
        <Space size={4} wrap>
          {plan.status && <Tag color={plan.status === 'DELAYED' ? 'red' : undefined}>{planStatusLabel(plan.status)}</Tag>}
          <PlanFlags dueSoon={plan.dueSoon} overproduced={plan.overproduced} />
        </Space>
      </div>
      <div className="plan-meta">
        <span>
          累计完成：{plan.completedQty == null ? '待更新' : `${plan.completedQty} / ${plan.targetQty}`}
          {percent != null ? `（${percent}%）` : ''}
        </span>
        <span>
          {plan.todayOutput != null ? `今日产量：${plan.todayOutput}` : ''}
          {endDate ? `${plan.todayOutput != null ? ' · ' : ''}截止日期：${endDate}` : ''}
        </span>
      </div>
      {percent != null && (
        <Progress
          percent={Math.min(100, percent)}
          strokeColor={over ? '#d48806' : percent >= 100 ? '#52c41a' : brand.teal}
          format={() => `${percent}%`}
        />
      )}
      {processes.length > 0 && (
        <Button type="link" style={{ paddingLeft: 0 }} onClick={() => setOpen((value) => !value)}>
          {open ? '收起工序' : '展开工序'}
        </Button>
      )}
      {open && (
        <div className="process-progress">
          {processes.map((step, index) => {
            const stepPercent = completionPercent(step.completedQty, step.targetQty);
            const stepOver = isOverTarget(step.completedQty, step.targetQty);
            return (
              <div key={step.id || `${step.name}-${index}`}>
                <div className="process-progress-name">{index + 1}. {step.name}</div>
                {step.completedQty == null ? (
                  <span>累计完成：待更新</span>
                ) : (
                  <Progress
                    percent={stepPercent == null ? 0 : Math.min(100, stepPercent)}
                    strokeColor={stepOver ? '#d48806' : brand.teal}
                    format={() => stepPercent == null
                      ? `${step.completedQty} / ${step.targetQty}`
                      : `${step.completedQty} / ${step.targetQty}（${stepPercent}%）`}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const Dashboard = () => {
  const navigate = useNavigate();
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteCore } = useAccess();
  const factoryId = factory?.id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<DashboardOverview>(empty);
  const [queryId, setQueryId] = useState(factoryId);

  if (factoryId !== queryId) {
    setQueryId(factoryId);
    setLoading(true);
    setError('');
  }

  useEffect(() => {
    let alive = true;
    dashboardApi.overview()
      .then((overview) => {
        if (alive) setData(overview);
      })
      .catch((err) => {
        if (alive) setError(readErrorMessage(err, '生产看板加载失败'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [factoryId]);

  const view = boardView(data);

  return (
    <div className="page-container">
      <div className="page-header"><h1>生产看板</h1></div>
      <p className="board-lead">
        {`${factory ? `当前厂区：${factory.name}` : '统计范围是当前厂区'}。在产目标为进行中和延期计划的未完成数量。`}
      </p>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      <Spin spinning={loading}>
        <section className="board-stats" aria-label="生产指标">
          <Card>
            <Statistic title="进行中" value={countText(view.inProgressCount)} />
            {view.inProgressPartial && <div className="board-note">未返回进行中总数，仅统计已返回状态</div>}
          </Card>
          <Card>
            <Statistic title="今日产量" value={view.todayOutput} />
          </Card>
          <Card>
            <Statistic title="累计完成" value={countText(view.completedQty)} />
            <Statistic title="在产目标" value={countText(view.inProgressTargetQty)} style={{ marginTop: 12 }} />
            {view.completedQty == null && <div className="board-note">累计完成量需看板接口返回</div>}
            {view.inProgressTargetQty == null && <div className="board-note">在产目标需看板接口返回</div>}
            {view.completionPartial && <div className="board-note">以上为已返回计划的合计</div>}
          </Card>
          <Card>
            <Statistic title="延期" value={countText(view.delayedCount)} />
            <Statistic title="即将到期" value={countText(view.dueSoonCount)} style={{ marginTop: 12 }} />
          </Card>
        </section>
        {canWriteCore && factoryId && <OwnerSummary key={factoryId} />}
        <Card title="计划进度" style={{ marginTop: 16 }} extra={<Button type="link" onClick={() => navigate('/capacity')}>全部计划</Button>}>
          {data.capacityPlans.length === 0 ? (
            <Empty description="当前没有进行中的计划" />
          ) : (
            <div className="plan-list">
              {data.capacityPlans.map((plan, index) => (
                <PlanProgress key={plan.id || `${plan.name}-${index}`} plan={plan} />
              ))}
            </div>
          )}
        </Card>
      </Spin>
    </div>
  );
};

export default Dashboard;
