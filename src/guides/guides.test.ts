import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guidePathForLocation, guides } from './index';
import { visibleSteps } from './types';

const firstBatch = [
  '/dashboard', '/factory', '/department', '/personnel', '/styles',
  '/capacity', '/piece-work-review', '/salary', '/h5/group-capacity-entry',
];
const detailRoutes = ['/factory/:id', '/personnel/:id', '/styles/:id', '/capacity/:id'];

describe('功能引导覆盖', () => {
  it('覆盖所有菜单页和群填报，且每步都有完整说明', () => {
    const layout = readFileSync('src/layouts/MainLayout.tsx', 'utf8');
    const menuPaths = [...layout.matchAll(/key: '(\/[^']+)', label:/g)].map((match) => match[1]);
    expect(menuPaths).toEqual(firstBatch.slice(0, -1));
    expect(Object.keys(guides).sort()).toEqual([...firstBatch, ...detailRoutes].sort());
    for (const path of [...firstBatch, ...detailRoutes]) {
      const guide = guides[path];
      expect(guide.page).toBeTruthy();
      expect(guide.version).toBeGreaterThan(0);
      expect(guide.steps.length).toBeGreaterThan(0);
      for (const step of guide.steps) {
        expect([step.title, step.purpose, step.action, step.result, step.recovery].every(Boolean)).toBe(true);
      }
    }
  });

  it('引导提到的按钮名称与页面源码一致', () => {
    for (const guide of Object.values(guides)) {
      for (const step of guide.steps) {
        const text = `${step.action}${step.result}${step.recovery}`;
        for (const [, mention] of text.matchAll(/“([^”]+)”/g)) {
          if (['厂区', '计划进度', '工资汇总', '成员管理', '工序', '计件'].includes(mention)) continue;
          expect(step.buttons?.map((button) => button.label)).toContain(mention);
        }
        for (const button of step.buttons ?? []) {
          expect(text).toContain(`“${button.label}”`);
          const source = readFileSync(button.source, 'utf8');
          const label = button.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          expect(source).toMatch(new RegExp(`(?:>\\s*${label}\\s*<|(?:okText|cancelText|enterButton|title|aria-label)=["']${label}["']|[?:]\\s*['"]${label}['"])`));
        }
      }
    }
  });

  it('详情页按路由模式匹配引导，普通页面仍按原路径匹配', () => {
    expect(guidePathForLocation('/factory')).toBe('/factory');
    expect(guidePathForLocation('/factory/factory-123')).toBe('/factory/:id');
    expect(guidePathForLocation('/personnel/employee-123')).toBe('/personnel/:id');
    expect(guidePathForLocation('/styles/style-123')).toBe('/styles/:id');
    expect(guidePathForLocation('/capacity/plan-123')).toBe('/capacity/:id');
    expect(guidePathForLocation('/capacity/plan-123/processes')).toBeUndefined();
    expect(guidePathForLocation('/unknown')).toBeUndefined();
  });

  it('权限与页面操作一致', () => {
    expect(visibleSteps(guides['/department'], 'HR').some((step) => step.access === 'department')).toBe(true);
    expect(visibleSteps(guides['/department'], 'USER').some((step) => step.access === 'department')).toBe(false);
    expect(visibleSteps(guides['/personnel'], 'SUPER_ADMIN').some((step) => step.access === 'employee')).toBe(false);
    expect(visibleSteps(guides['/salary'], 'USER').some((step) => step.access === 'core')).toBe(false);
    expect(visibleSteps(guides['/salary'], 'MANAGER').some((step) => step.access === 'core')).toBe(true);
    expect(visibleSteps(guides['/piece-work-review'], 'USER', false).some((step) => step.access === 'review')).toBe(false);
    expect(visibleSteps(guides['/piece-work-review'], 'USER', true).some((step) => step.access === 'review')).toBe(true);
    expect(visibleSteps(guides['/factory/:id'], 'MANAGER').some((step) => step.access === 'admin')).toBe(false);
    expect(visibleSteps(guides['/factory/:id'], 'ADMIN').some((step) => step.access === 'admin')).toBe(true);
    expect(visibleSteps(guides['/factory/:id'], 'USER').some((step) => step.access === 'core')).toBe(false);
    expect(visibleSteps(guides['/styles/:id'], 'USER').some((step) => step.access === 'core')).toBe(false);
    expect(visibleSteps(guides['/styles/:id'], 'MANAGER').some((step) => step.access === 'core')).toBe(true);
    expect(visibleSteps(guides['/capacity/:id'], 'HR').some((step) => step.access === 'core')).toBe(false);
    expect(visibleSteps(guides['/capacity/:id'], 'MANAGER').some((step) => step.access === 'core')).toBe(true);
  });
});
