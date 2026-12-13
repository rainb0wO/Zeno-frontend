import { describe, expect, it } from 'vitest';
import { boardView, completionPercent, isOverTarget, readDashboard } from './dashboard';

describe('dashboard', () => {
  it('reads the original statistics object and ignores invented aliases', () => {
    const overview = readDashboard({
      code: 0,
      message: 'ok',
      employeeCount: 99,
      employee: { total: 3, momGrowthRate: 0 },
      capacity: { todayRate: 1, todayPlan: 10, todayActual: 8 },
      salary: { monthTotal: 20, momGrowthRate: 0, base: 0, bonus: 0, allowance: 0 },
      attendance: { todayRate: 1, shouldAttend: 3, actualAttend: 3 },
      capacityPlans: [{ name: '圆领T恤', plan: 10, actual: 8, rate: 0.8 }],
    });
    expect(overview.employee.total).toBe(3);
    expect(overview.capacity.todayActual).toBe(8);
    expect(overview.salary.monthTotal).toBe(20);
    expect(overview.capacityPlans[0].name).toBe('圆领T恤');
    expect(overview.capacityPlans[0].targetQty).toBe(10);
    expect(overview.capacityPlans[0].completedQty).toBeNull();
    expect(overview.capacityPlans[0].todayOutput).toBe(8);
    expect(overview.production.completedQty).toBeNull();
  });

  it('prefers all-time completion fields and keeps every returned plan', () => {
    const overview = readDashboard({
      production: {
        inProgressCount: 4,
        todayOutput: 30,
        completedQty: 180,
        inProgressTargetQty: 200,
        delayedCount: 1,
        dueSoonCount: 2,
      },
      capacity: { todayActual: 3, todayPlan: 9, todayRate: 0 },
      capacityPlans: [
        {
          id: 'p1',
          name: '甲',
          plan: 10,
          actual: 1,
          targetQty: 100,
          completedQty: 120,
          todayOutput: 5,
          status: 'IN_PROGRESS',
          processes: [{ id: 's1', name: '裁剪', completedQty: 120, targetQty: 100 }],
        },
        { id: 'p2', name: '乙', targetQty: 40, actualQty: 20 },
        { planId: 'p3', name: '丙', plan: 30, actual: 0 },
        { id: 'p4', name: '丁', plan: 30, actual: 9, status: 'DELAYED', dueSoon: true },
      ],
    });
    expect(overview.production).toEqual({
      inProgressCount: 4,
      todayOutput: 30,
      completedQty: 180,
      inProgressTargetQty: 200,
      delayedCount: 1,
      dueSoonCount: 2,
    });
    expect(overview.capacityPlans).toHaveLength(4);
    expect(overview.capacityPlans[0].completedQty).toBe(120);
    expect(overview.capacityPlans[0].todayOutput).toBe(5);
    expect(overview.capacityPlans[0].processes[0].name).toBe('裁剪');
    expect(overview.capacityPlans[1].completedQty).toBe(20);
    expect(overview.capacityPlans[2].id).toBe('p3');
    expect(overview.capacityPlans[2].completedQty).toBeNull();
    expect(overview.capacityPlans[2].todayOutput).toBe(0);

    const view = boardView(overview);
    expect(view.todayOutput).toBe(30);
    expect(view.completedQty).toBe(180);
    expect(view.inProgressTargetQty).toBe(200);
    expect(view.inProgressPartial).toBe(false);
    expect(completionPercent(120, 100)).toBe(120);
    expect(isOverTarget(120, 100)).toBe(true);
    expect(completionPercent(null, 100)).toBeNull();
  });

  it('does not turn today actual into cumulative completion when the new fields are absent', () => {
    const overview = readDashboard({
      capacity: { todayActual: 8, todayPlan: 100, todayRate: 0.08 },
      capacityPlans: [
        { name: '甲', plan: 100, actual: 8, rate: 0.08 },
        { name: '乙', plan: 50, actual: 50, rate: 1 },
        { name: '丙', plan: 20, actual: 0, rate: 0 },
        { name: '丁', plan: 10, actual: 1, rate: 0.1 },
      ],
    });
    const view = boardView(overview);
    expect(view.todayOutput).toBe(8);
    expect(view.completedQty).toBeNull();
    expect(view.inProgressTargetQty).toBeNull();
    expect(view.inProgressCount).toBeNull();
    expect(view.inProgressPartial).toBe(true);
    expect(view.delayedCount).toBeNull();
    expect(overview.capacityPlans.every((plan) => plan.completedQty == null)).toBe(true);
  });

  it('sums all-time plan completion when the summary block is absent', () => {
    const overview = readDashboard({
      capacity: { todayActual: 2, todayPlan: 10, todayRate: 0.2 },
      capacityPlans: [
        { id: 'a', name: '甲', status: 'IN_PROGRESS', completedQty: 3, targetQty: 5, actual: 1 },
        { id: 'b', name: '乙', status: 'DELAYED', completedQty: 4, targetQty: 5, actual: 1 },
      ],
    });
    expect(boardView(overview)).toMatchObject({
      todayOutput: 2,
      completedQty: 7,
      inProgressTargetQty: 3,
      completionPartial: true,
    });
    expect(overview.capacityPlans[0].todayOutput).toBeNull();
  });

  it('reads the production board contract and does not treat actual as today output', () => {
    const overview = readDashboard({
      capacity: { todayPlan: 100, todayActual: 10, todayRate: 0.1 },
      productionBoard: {
        inProgressCount: 4,
        todayOutput: 10,
        completedQty: 120,
        inProgressTargetQty: 100,
        delayedCount: 1,
        dueSoonCount: 2,
        plans: [{ id: 'from-board', name: '不应优先于 capacityPlans', targetQty: 1, completedQty: 1 }],
      },
      capacityPlans: [{
        id: 'p1',
        name: '圆领T恤',
        status: 'IN_PROGRESS',
        plan: 100,
        targetQty: 100,
        actual: 120,
        completedQty: 120,
        todayQty: 10,
        rate: 1.2,
        delayed: false,
        dueSoon: true,
        processes: [{ id: 's1', name: '裁剪', completedQty: 130, todayQty: 4, targetQty: 100, rate: 1.3 }],
      }],
    });
    expect(overview.production).toMatchObject({
      inProgressCount: 4,
      todayOutput: 10,
      completedQty: 120,
      inProgressTargetQty: 100,
      delayedCount: 1,
      dueSoonCount: 2,
    });
    expect(overview.capacityPlans).toHaveLength(1);
    expect(overview.capacityPlans[0].id).toBe('p1');
    expect(overview.capacityPlans[0].completedQty).toBe(120);
    expect(overview.capacityPlans[0].todayOutput).toBe(10);
    expect(overview.capacityPlans[0].processes[0].completedQty).toBe(130);
    expect(boardView(overview)).toMatchObject({
      inProgressCount: 4,
      inProgressPartial: false,
      todayOutput: 10,
      completedQty: 120,
      inProgressTargetQty: 100,
      delayedCount: 1,
      dueSoonCount: 2,
    });
    expect(completionPercent(120, 100)).toBe(120);
    expect(isOverTarget(130, 100)).toBe(true);
  });

  it('reads plans from productionBoard when capacityPlans is absent', () => {
    const overview = readDashboard({
      productionBoard: {
        inProgressCount: 1,
        plans: [{ id: 'p9', name: '马甲', targetQty: 20, completedQty: 5, todayQty: 2 }],
      },
    });
    expect(overview.capacityPlans[0]).toMatchObject({
      id: 'p9',
      name: '马甲',
      completedQty: 5,
      todayOutput: 2,
      targetQty: 20,
    });
  });

  it('reads summary counts placed on the capacity block', () => {
    const overview = readDashboard({
      capacity: {
        todayActual: 4,
        inProgressCount: 6,
        completedQty: 50,
        targetQty: 80,
        delayedCount: 2,
        dueSoonCount: 1,
      },
      capacityPlans: [],
    });
    expect(boardView(overview)).toMatchObject({
      inProgressCount: 6,
      inProgressPartial: false,
      todayOutput: 4,
      completedQty: 50,
      inProgressTargetQty: null,
      delayedCount: 2,
      dueSoonCount: 1,
    });
  });

  it('counts statuses separately and sums only unfinished active quantities', () => {
    const overview = readDashboard({
      capacityPlans: [
        { id: 'a', status: 'IN_PROGRESS', targetQty: 100, completedQty: 30, dueSoon: true, overproduced: false, delayed: true },
        { id: 'b', status: 'DELAYED', targetQty: 50, completedQty: 20, dueSoon: false },
        { id: 'c', status: 'IN_PROGRESS', targetQty: 10, completedQty: 15, overTarget: true },
        { id: 'd', status: 'COMPLETED', targetQty: 10, completedQty: 10 },
        { id: 'e', status: 'PENDING', targetQty: 100, completedQty: 0 },
      ],
    });
    expect(boardView(overview)).toMatchObject({
      inProgressCount: 2, delayedCount: 1, dueSoonCount: 1,
      completedQty: 65, inProgressTargetQty: 100, completionPartial: true,
    });
    expect(overview.capacityPlans[0]).toMatchObject({ dueSoon: true, overproduced: false });
    expect(overview.capacityPlans[2].overproduced).toBeUndefined();
  });

  it('reads the backend overproduced flag and ignores the obsolete overTarget field', () => {
    const overview = readDashboard({
      capacityPlans: [
        { id: 'backend-flag', targetQty: 10, completedQty: 1, overproduced: true },
        { id: 'obsolete-flag', targetQty: 10, completedQty: 20, overTarget: true },
      ],
    });
    expect(overview.capacityPlans.map((plan) => plan.overproduced)).toEqual([true, undefined]);
  });

  it('does not invent a remaining target when required fields are missing', () => {
    for (const plan of [
      { status: 'IN_PROGRESS', completedQty: 5 },
      { status: 'IN_PROGRESS', targetQty: 10 },
      { targetQty: 10, completedQty: 5 },
      { status: 'UNKNOWN', targetQty: 10, completedQty: 5 },
    ]) {
      expect(boardView(readDashboard({ capacityPlans: [plan] })).inProgressTargetQty).toBeNull();
    }
  });
});