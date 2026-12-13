export interface DashboardProcessProgress {
  id: string;
  name: string;
  /** 累计完工。旧接口没有该字段时为 null，不能用当日产量代替。 */
  completedQty: number | null;
  targetQty: number;
}

export interface DashboardPlan {
  id: string;
  name: string;
  targetQty: number;
  targetKnown?: boolean;
  completedQty: number | null;
  /** 该计划在统计日内的产量。新字段是 todayQty；旧接口才把 actual 当作今日产量。 */
  todayOutput: number | null;
  status?: string;
  endDate?: string;
  dueSoon?: boolean;
  overproduced?: boolean;
  processes: DashboardProcessProgress[];
}

export interface ProductionSnapshot {
  inProgressCount: number | null;
  todayOutput: number | null;
  completedQty: number | null;
  inProgressTargetQty: number | null;
  delayedCount: number | null;
  dueSoonCount: number | null;
}

export interface DashboardOverview {
  employee: { total: number; momGrowthRate: number };
  capacity: { todayRate: number; todayPlan: number; todayActual: number };
  salary: { monthTotal: number; momGrowthRate: number; base: number; bonus: number; allowance: number };
  attendance: { todayRate: number; shouldAttend: number; actualAttend: number };
  /** 生产看板汇总。旧接口没有这些字段时为 null。 */
  production: ProductionSnapshot;
  capacityPlans: DashboardPlan[];
}

export interface BoardView {
  inProgressCount: number | null;
  /** 接口没给进行中总数时，只统计已返回的计划。 */
  inProgressPartial: boolean;
  todayOutput: number;
  completedQty: number | null;
  inProgressTargetQty: number | null;
  /** 汇总缺失、只能把已返回计划相加时为 true。 */
  completionPartial: boolean;
  delayedCount: number | null;
  dueSoonCount: number | null;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function block(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function optionalNum(source: Record<string, unknown>, key: string): number | null {
  if (!Object.prototype.hasOwnProperty.call(source, key) || source[key] == null || source[key] === '') return null;
  return num(source[key]);
}

function readText(source: Record<string, unknown>, key: string): string | undefined {
  return typeof source[key] === 'string' && source[key] ? source[key] : undefined;
}

function readFlag(source: Record<string, unknown>, key: string): boolean | undefined {
  if (!Object.prototype.hasOwnProperty.call(source, key) || source[key] == null) return undefined;
  return source[key] === true;
}

/** 累计完工优先 completedQty，其次与计划资源一致的 actualQty。不把当日 actual 当成累计。 */
function readCompleted(source: Record<string, unknown>): number | null {
  const completed = optionalNum(source, 'completedQty');
  if (completed != null) return completed;
  return optionalNum(source, 'actualQty');
}

/**
 * 今日产量。新看板用 todayQty / todayOutput。
 * 只有旧快照（没有累计完工字段）才把 actual 当作今日产量；新接口的 actual 与 completedQty 一样是历史计件。
 */
function readToday(source: Record<string, unknown>): number | null {
  const today = optionalNum(source, 'todayOutput') ?? optionalNum(source, 'todayQty');
  if (today != null) return today;
  if (readCompleted(source) != null) return null;
  return optionalNum(source, 'actual');
}

function firstNum(sources: Record<string, unknown>[], key: string): number | null {
  for (const source of sources) {
    const value = optionalNum(source, key);
    if (value != null) return value;
  }
  return null;
}

function readTarget(source: Record<string, unknown>): number {
  const target = optionalNum(source, 'targetQty');
  if (target != null) return target;
  return num(source.plan);
}

function readProcess(item: unknown): DashboardProcessProgress | null {
  const row = block(item);
  const id = readText(row, 'id') || '';
  const name = readText(row, 'name') || (id ? '未命名工序' : '');
  if (!name) return null;
  return {
    id,
    name,
    completedQty: readCompleted(row),
    targetQty: readTarget(row),
  };
}

function readPlan(item: unknown): DashboardPlan {
  const row = block(item);
  const processes = Array.isArray(row.processes) ? row.processes.flatMap((entry) => {
    const process = readProcess(entry);
    return process ? [process] : [];
  }) : [];
  return {
    id: readText(row, 'id') || readText(row, 'planId') || '',
    name: typeof row.name === 'string' ? row.name : '',
    targetQty: readTarget(row),
    targetKnown: optionalNum(row, 'targetQty') != null || optionalNum(row, 'plan') != null,
    completedQty: readCompleted(row),
    todayOutput: readToday(row),
    status: readText(row, 'status'),
    endDate: readText(row, 'endDate'),
    dueSoon: readFlag(row, 'dueSoon'),
    overproduced: readFlag(row, 'overproduced'),
    processes,
  };
}

const emptyProduction = (): ProductionSnapshot => ({
  inProgressCount: null,
  todayOutput: null,
  completedQty: null,
  inProgressTargetQty: null,
  delayedCount: null,
  dueSoonCount: null,
});

/** 读取看板接口。累计完工用 completedQty；只有旧快照没有累计字段时，才把 actual 当作今日产量。 */
export function readDashboard(body: unknown): DashboardOverview {
  const source = block(body);
  const employee = block(source.employee);
  const capacity = block(source.capacity);
  const salary = block(source.salary);
  const attendance = block(source.attendance);
  const production = block(source.production);
  const board = block(source.productionBoard);
  const plans = Array.isArray(source.capacityPlans) && source.capacityPlans.length > 0
    ? source.capacityPlans
    : Array.isArray(board.plans) && board.plans.length > 0
      ? board.plans
      : Array.isArray(source.capacityPlans)
        ? source.capacityPlans
        : Array.isArray(board.plans)
          ? board.plans
          : [];
  const summarySources = [board, production, capacity];
  return {
    employee: { total: num(employee.total), momGrowthRate: num(employee.momGrowthRate) },
    capacity: {
      todayRate: num(capacity.todayRate),
      todayPlan: num(capacity.todayPlan),
      todayActual: num(capacity.todayActual),
    },
    salary: {
      monthTotal: num(salary.monthTotal),
      momGrowthRate: num(salary.momGrowthRate),
      base: num(salary.base),
      bonus: num(salary.bonus),
      allowance: num(salary.allowance),
    },
    attendance: {
      todayRate: num(attendance.todayRate),
      shouldAttend: num(attendance.shouldAttend),
      actualAttend: num(attendance.actualAttend),
    },
    production: {
      ...emptyProduction(),
      inProgressCount: firstNum(summarySources, 'inProgressCount'),
      todayOutput: firstNum(summarySources, 'todayOutput'),
      completedQty: firstNum(summarySources, 'completedQty'),
      inProgressTargetQty: firstNum(summarySources, 'inProgressTargetQty'),
      delayedCount: firstNum(summarySources, 'delayedCount'),
      dueSoonCount: firstNum(summarySources, 'dueSoonCount'),
    },
    capacityPlans: plans.map(readPlan),
  };
}

export function boardView(overview: DashboardOverview): BoardView {
  const { production, capacityPlans } = overview;
  const inProgressPartial = production.inProgressCount == null;
  const withStatus = capacityPlans.filter((plan) => ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'DELAYED'].includes(plan.status ?? ''));
  const activePlans = capacityPlans.filter((plan) => plan.status === 'IN_PROGRESS' || plan.status === 'DELAYED');
  let completedQty = production.completedQty;
  let inProgressTargetQty = production.inProgressTargetQty;
  let completionPartial = false;
  if ((completedQty == null || inProgressTargetQty == null)
    && capacityPlans.length > 0 && withStatus.length === capacityPlans.length
    && activePlans.every((plan) => plan.completedQty != null && plan.targetKnown !== false)) {
    completedQty ??= activePlans.reduce((sum, plan) => sum + (plan.completedQty ?? 0), 0);
    inProgressTargetQty ??= activePlans.reduce((sum, plan) => sum + Math.max(0, plan.targetQty - (plan.completedQty ?? 0)), 0);
    completionPartial = true;
  }

  let delayedCount = production.delayedCount;
  let dueSoonCount = production.dueSoonCount;
  if (delayedCount == null && withStatus.length > 0) {
    delayedCount = withStatus.filter((plan) => plan.status === 'DELAYED').length;
  }
  if (dueSoonCount == null && capacityPlans.some((plan) => plan.dueSoon != null)) {
    dueSoonCount = capacityPlans.filter((plan) => plan.dueSoon === true).length;
  }

  return {
    inProgressCount: production.inProgressCount ?? (withStatus.length > 0 ? withStatus.filter((plan) => plan.status === 'IN_PROGRESS').length : null),
    inProgressPartial,
    todayOutput: production.todayOutput ?? overview.capacity.todayActual,
    completedQty,
    inProgressTargetQty,
    completionPartial,
    delayedCount,
    dueSoonCount,
  };
}

export function isOverTarget(completed: number | null, target: number): boolean {
  return completed != null && completed > target;
}

/** 完成百分比。没有累计完工时返回 null，避免把今日产量画成整单进度。 */
export function completionPercent(completed: number | null, target: number): number | null {
  if (completed == null) return null;
  if (target <= 0) return completed === 0 ? 0 : null;
  return Math.round((completed / target) * 100);
}
