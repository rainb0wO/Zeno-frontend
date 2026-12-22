import { canWriteCore, canWriteDepartment, canWriteEmployee, isFactoryAdmin } from '../domain/roles';

export type GuideAccess = 'core' | 'department' | 'employee' | 'admin' | 'review';

export interface GuideStep {
  title: string;
  purpose: string;
  action: string;
  result: string;
  recovery: string;
  access?: GuideAccess;
  buttons?: { label: string; source: string }[];
}

export interface Guide {
  page: string;
  version: number;
  steps: GuideStep[];
}

export function visibleSteps(guide: Guide, role: string | null, canReview = false): GuideStep[] {
  const allowed: Record<GuideAccess, boolean> = {
    core: canWriteCore(role),
    department: canWriteDepartment(role),
    employee: canWriteEmployee(role),
    admin: isFactoryAdmin(role),
    review: canReview,
  };
  return guide.steps.filter((step) => !step.access || allowed[step.access]);
}
