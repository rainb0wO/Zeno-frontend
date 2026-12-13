import { describe, expect, it } from 'vitest';
import { buildOrgTree, type DepartmentNodeInput } from './departmentTree';

const group = (patch: Partial<DepartmentNodeInput> & { id: string; name: string }): DepartmentNodeInput => ({
  parentId: null,
  status: 1,
  ...patch,
});

describe('buildOrgTree', () => {
  it('nests positions under their group and keeps records without a parent at the top', () => {
    const tree = buildOrgTree([
      group({
        id: 'g1',
        name: '缝制一组',
        leaderId: 'e1',
        leader: { id: 'e1', name: '张师傅' },
        employeeCount: 4,
      }),
      group({ id: 'p1', name: '车缝', parentId: 'g1', employeeCount: 2 }),
      group({ id: 'loose', name: '整烫', parentId: 'missing', employeeCount: 0 }),
      group({ id: 'blank', name: '包装', parentId: '  ' }),
    ]);

    expect(tree.map((node) => node.id)).toEqual(['g1', 'loose', 'blank']);
    expect(tree[0]).toMatchObject({
      kind: 'group',
      leaderName: '张师傅',
      leaderId: 'e1',
      employeeCount: 4,
    });
    expect(tree[0].children).toEqual([
      expect.objectContaining({ id: 'p1', kind: 'position', parentId: 'g1', employeeCount: 2 }),
    ]);
    expect(tree[1]).toMatchObject({ id: 'loose', kind: 'group', parentId: null, employeeCount: 0 });
    expect(tree[2]).toMatchObject({ id: 'blank', kind: 'group', parentId: null });
  });

  it('rebuilds a server tree from parentId without duplicating children', () => {
    const tree = buildOrgTree([
      group({
        id: 'g1',
        name: '缝制一组',
        children: [
          group({ id: 'p1', name: '车缝', parentId: 'g1' }),
          group({
            id: 'p2',
            name: '锁眼',
            parentId: 'g1',
            children: [group({ id: 'p3', name: '旧的下级', parentId: 'p2' })],
          }),
        ],
      }),
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((node) => node.id)).toEqual(['p1', 'p2']);
    expect(tree[0].children[1].children).toEqual([
      expect.objectContaining({ id: 'p3', kind: 'position', parentId: 'p2' }),
    ]);
  });

  it('keeps a cycle as top-level groups instead of looping', () => {
    const tree = buildOrgTree([
      group({ id: 'a', name: '甲', parentId: 'b' }),
      group({ id: 'b', name: '乙', parentId: 'a' }),
    ]);
    expect(tree.map((node) => ({ id: node.id, kind: node.kind, children: node.children }))).toEqual([
      { id: 'a', kind: 'group', children: [] },
      { id: 'b', kind: 'group', children: [] },
    ]);
  });

  it('treats a missing status as enabled and keeps a disabled record', () => {
    const tree = buildOrgTree([
      group({ id: 'on', name: '启用组', status: undefined }),
      group({ id: 'off', name: '停用组', status: 0 }),
    ]);
    expect(tree.find((node) => node.id === 'on')?.status).toBe(1);
    expect(tree.find((node) => node.id === 'off')?.status).toBe(0);
  });
});
