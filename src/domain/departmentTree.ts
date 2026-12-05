/**
 * 厂区下的组织树。
 * 没有上级（或上级不在当前列表里）的记录是组，挂在组下面的是岗位。
 * 嵌套只看 parentId；接口若已带回 children，先摊平再按 parentId 重新挂接，避免重复。
 */

export type OrgKind = 'group' | 'position';

export interface DepartmentNodeInput {
  id: string;
  name: string;
  parentId?: string | null;
  leaderId?: string | null;
  status?: number | null;
  employeeCount?: number | null;
  leader?: { id?: string; name?: string | null } | null;
  children?: DepartmentNodeInput[];
}

export interface OrgNode {
  id: string;
  name: string;
  parentId: string | null;
  leaderId: string | null;
  leaderName: string | null;
  /** 1 启用，0 停用。缺省视为启用。 */
  status: number;
  employeeCount: number | null;
  kind: OrgKind;
  children: OrgNode[];
}

function blankToNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function flatten(nodes: DepartmentNodeInput[] | undefined, into: DepartmentNodeInput[]) {
  if (!nodes) return;
  nodes.forEach((node) => {
    if (!node?.id) return;
    into.push(node);
    if (node.children?.length) flatten(node.children, into);
  });
}

/** 沿 parentId 向上走。上级缺失、指向自己或成环时，这条记录留在厂区下作为组。 */
function resolvedParent(id: string, byId: Map<string, DepartmentNodeInput>): string | null {
  const parentId = blankToNull(byId.get(id)?.parentId);
  if (!parentId || parentId === id || !byId.has(parentId)) return null;
  const seen = new Set<string>([id]);
  let cursor: string | null = parentId;
  while (cursor) {
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    const next = blankToNull(byId.get(cursor)?.parentId);
    if (!next || !byId.has(next)) return parentId;
    cursor = next;
  }
  return parentId;
}

export function buildOrgTree(records: DepartmentNodeInput[]): OrgNode[] {
  const flat: DepartmentNodeInput[] = [];
  flatten(records, flat);
  const byId = new Map<string, DepartmentNodeInput>();
  flat.forEach((record) => {
    if (!byId.has(record.id)) byId.set(record.id, record);
  });

  const nodes = new Map<string, OrgNode>();
  byId.forEach((record, id) => {
    const parentId = resolvedParent(id, byId);
    const leaderName = record.leader?.name?.trim() || null;
    nodes.set(id, {
      id,
      name: record.name?.trim() || '未命名',
      parentId,
      leaderId: blankToNull(record.leaderId),
      leaderName,
      status: record.status === 0 ? 0 : 1,
      employeeCount: typeof record.employeeCount === 'number' ? record.employeeCount : null,
      kind: parentId ? 'position' : 'group',
      children: [],
    });
  });

  const roots: OrgNode[] = [];
  byId.forEach((_record, id) => {
    const node = nodes.get(id);
    if (!node) return;
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) {
      parent.children.push(node);
      return;
    }
    node.parentId = null;
    node.kind = 'group';
    roots.push(node);
  });
  return roots;
}

export function expandableOrgIds(nodes: OrgNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: OrgNode[]) => {
    list.forEach((node) => {
      if (!node.children.length) return;
      ids.push(node.id);
      walk(node.children);
    });
  };
  walk(nodes);
  return ids;
}
