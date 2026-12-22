import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guides } from './index';
import { visibleSteps } from './types';

const firstBatch = [
  '/dashboard', '/factory', '/department', '/personnel', '/styles',
  '/capacity', '/piece-work-review', '/salary', '/h5/group-capacity-entry',
];

describe('功能引导覆盖', () => {
  it('覆盖所有菜单页和群填报，且每步都有完整说明', () => {
    const layout = readFileSync('src/layouts/MainLayout.tsx', 'utf8');
    const menuPaths = [...layout.matchAll(/key: '(\/[^']+)', label:/g)].map((match) => match[1]);
    expect(menuPaths).toEqual(firstBatch.slice(0, -1));
    expect(Object.keys(guides).sort()).toEqual([...firstBatch].sort());
    for (const path of firstBatch) {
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
          if (['厂区', '计划进度', '工资汇总'].includes(mention)) continue;
          expect(step.buttons?.map((button) => button.label)).toContain(mention);
        }
        for (const button of step.buttons ?? []) {
          expect(text).toContain(`“${button.label}”`);
          const source = readFileSync(button.source, 'utf8');
          const label = button.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          expect(source).toMatch(new RegExp(`(?:>\\s*${label}\\s*<|(?:okText|cancelText|enterButton)=["']${label}["']|[?:]\\s*['"]${label}['"])`));
        }
      }
    }
  });

  it('权限与页面操作一致', () => {
    expect(visibleSteps(guides['/department'], 'HR').some((step) => step.access === 'department')).toBe(true);
    expect(visibleSteps(guides['/department'], 'USER').some((step) => step.access === 'department')).toBe(false);
    expect(visibleSteps(guides['/personnel'], 'SUPER_ADMIN').some((step) => step.access === 'employee')).toBe(false);
    expect(visibleSteps(guides['/salary'], 'USER').some((step) => step.access === 'core')).toBe(false);
    expect(visibleSteps(guides['/salary'], 'MANAGER').some((step) => step.access === 'core')).toBe(true);
    expect(visibleSteps(guides['/piece-work-review'], 'USER', false).some((step) => step.access === 'review')).toBe(false);
    expect(visibleSteps(guides['/piece-work-review'], 'USER', true).some((step) => step.access === 'review')).toBe(true);
  });
});
