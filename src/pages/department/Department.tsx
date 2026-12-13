import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Empty, Form, Input, Modal, Select, Spin, Tag, Tree } from 'antd';
import type { DataNode } from 'antd/es/tree';
import './Department.css';
import { readErrorMessage } from '../../domain/apiEnvelope';
import { buildOrgTree, expandableOrgIds, type OrgKind, type OrgNode } from '../../domain/departmentTree';
import { useAccess } from '../../hooks/useAccess';
import { departmentApi, type Department } from '../../services/department';
import { personnelApi, type Employee } from '../../services/personnel';
import { useFactoryStore } from '../../stores/factoryStore';

interface DepartmentForm {
  name: string;
  leaderId?: string;
}

type Draft =
  | { mode: 'create-group' }
  | { mode: 'create-position'; parentId: string; parentName: string }
  | { mode: 'edit'; node: OrgNode };

function toastText(text: string, fallback: string) {
  const value = text.trim();
  if (!value || value.toLowerCase() === 'ok') return fallback;
  return value;
}

function kindLabel(kind: OrgKind) {
  return kind === 'group' ? '组' : '岗位';
}

function leaderRole(kind: OrgKind) {
  return kind === 'group' ? '组长' : '负责人';
}

function stopTreeClick(event: { preventDefault: () => void; stopPropagation: () => void }) {
  event.preventDefault();
  event.stopPropagation();
}

const DepartmentPage = () => {
  const { message, modal } = App.useApp();
  const factory = useFactoryStore((state) => state.currentFactory);
  const { canWriteDepartment } = useAccess();
  const [form] = Form.useForm<DepartmentForm>();
  const [rows, setRows] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const requestId = useRef(0);
  const expandedFor = useRef<string | null>(null);
  const factorySeen = useRef<string | undefined>(undefined);

  const factoryId = factory?.id;
  const tree = useMemo(() => buildOrgTree(rows), [rows]);

  const load = useCallback(async () => {
    const current = ++requestId.current;
    const switched = factorySeen.current !== factoryId;
    factorySeen.current = factoryId;
    if (!factoryId) {
      setRows([]);
      setEmployees([]);
      setExpandedKeys([]);
      expandedFor.current = null;
      return;
    }
    if (switched) {
      setRows([]);
      setEmployees([]);
      setExpandedKeys([]);
      expandedFor.current = null;
    }
    setLoading(true);
    setError('');
    try {
      const [departments, people] = await Promise.all([
        departmentApi.list(),
        personnelApi.list().then((page) => page.employees).catch(() => [] as Employee[]),
      ]);
      if (current !== requestId.current) return;
      setRows(departments);
      setEmployees(people);
      if (expandedFor.current !== factoryId) {
        expandedFor.current = factoryId;
        setExpandedKeys(expandableOrgIds(buildOrgTree(departments)));
      }
    } catch (err) {
      if (current !== requestId.current) return;
      setError(readErrorMessage(err, '部门加载失败'));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [factoryId]);

  useEffect(() => {
    void load();
  }, [load]);

  const leaderNameOf = (node: OrgNode) => {
    if (node.leaderName) return node.leaderName;
    return employees.find((item) => item.id === node.leaderId)?.name || '未设置';
  };

  const openCreateGroup = () => {
    setDraft({ mode: 'create-group' });
    form.resetFields();
  };

  const openCreatePosition = (node: OrgNode) => {
    setDraft({ mode: 'create-position', parentId: node.id, parentName: node.name });
    form.resetFields();
  };

  const openEdit = (node: OrgNode) => {
    setDraft({ mode: 'edit', node });
    form.setFieldsValue({ name: node.name, leaderId: node.kind === 'group' ? node.leaderId || undefined : undefined });
  };

  const closeDraft = () => {
    if (saving) return;
    setDraft(null);
  };

  const submit = async () => {
    if (!draft || !factoryId) return;
    let values: DepartmentForm;
    try {
      values = await form.validateFields();
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(readErrorMessage(err));
      return;
    }
    const name = values.name.trim();
    const parentId = draft.mode === 'create-position'
      ? draft.parentId
      : draft.mode === 'edit'
        ? draft.node.parentId
        : null;
    const editing = draft.mode === 'edit';
    const input = {
      name,
      parentId,
      ...(draft.mode === 'create-group' || (editing && draft.node.kind === 'group')
        ? { leaderId: values.leaderId || null }
        : {}),
    };
    setSaving(true);
    try {
      const text = editing
        ? await departmentApi.update(draft.node.id, input)
        : await departmentApi.create(input);
      const fallback = draft.mode === 'create-position' ? '岗位已创建' : editing ? '已保存' : '组已创建';
      message.success(toastText(text, fallback));
      const expandParent = draft.mode === 'create-position' ? draft.parentId : null;
      setDraft(null);
      await load();
      if (expandParent) {
        setExpandedKeys((keys) => (keys.includes(expandParent) ? keys : [...keys, expandParent]));
      }
    } catch (err) {
      message.error(readErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = (node: OrgNode) => {
    const next = node.status === 0 ? 1 : 0;
    const label = kindLabel(node.kind);
    modal.confirm({
      title: next === 0 ? `停用${label}「${node.name}」？` : `启用${label}「${node.name}」？`,
      content: next === 0 ? '停用后仍显示在树上，并标为已停用。' : '启用后可以继续在树上使用。',
      okText: next === 0 ? '停用' : '启用',
      cancelText: '取消',
      okButtonProps: next === 0 ? { danger: true } : undefined,
      onOk: async () => {
        const text = await departmentApi.update(node.id, { status: next });
        message.success(toastText(text, next === 0 ? '已停用' : '已启用'));
        await load();
      },
    });
  };

  const removeNode = (node: OrgNode) => {
    const label = kindLabel(node.kind);
    const content = node.kind === 'group'
      ? '删除后，这个组、下级岗位，以及其中的员工都会被标记删除。'
      : '删除后，这个岗位和其中的员工都会被标记删除。';
    modal.confirm({
      title: `删除${label}「${node.name}」？`,
      content,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        const text = await departmentApi.remove(node.id);
        message.success(toastText(text, '已删除'));
        await load();
      },
    });
  };

  const renderNode = (node: OrgNode): DataNode => ({
    key: node.id,
    isLeaf: node.children.length === 0,
    title: (
        <div
          className={node.status === 0 ? 'department-node is-disabled' : 'department-node'}
          data-kind={node.kind}
          data-id={node.id}
          data-parent={node.parentId ?? ''}
        >
          <div className="department-node-main">
            <Tag className={node.kind === 'group' ? 'department-kind department-kind-group' : 'department-kind'}>{kindLabel(node.kind)}</Tag>
            <span className="department-node-name">{node.name}</span>
            {node.status === 0 && <Tag>已停用</Tag>}
            <span className="department-node-meta">{leaderRole(node.kind)}：{leaderNameOf(node)}</span>
            <span className="department-node-meta">人数 {node.employeeCount ?? '-'}</span>
          </div>
          {canWriteDepartment && (
            <div className="department-node-actions">
              {node.kind === 'group' && (
                <Button size="small" aria-label={`为${node.name}添加岗位`} onClick={(event) => { stopTreeClick(event); openCreatePosition(node); }}>
                  添加岗位
                </Button>
              )}
              <Button size="small" aria-label={`编辑${node.name}`} onClick={(event) => { stopTreeClick(event); openEdit(node); }}>编辑</Button>
              <Button
                size="small"
                aria-label={node.status === 0 ? `启用${node.name}` : `停用${node.name}`}
                onClick={(event) => { stopTreeClick(event); toggleStatus(node); }}
              >
                {node.status === 0 ? '启用' : '停用'}
              </Button>
              <Button size="small" danger aria-label={`删除${node.name}`} onClick={(event) => { stopTreeClick(event); removeNode(node); }}>删除</Button>
            </div>
          )}
        </div>
      ),
    children: node.children.length ? node.children.map(renderNode) : undefined,
  });
  const treeData = tree.map(renderNode);

  const draftKind: OrgKind = draft?.mode === 'edit'
    ? draft.node.kind
    : draft?.mode === 'create-position'
      ? 'position'
      : 'group';
  const draftTitle = draft?.mode === 'edit'
    ? `编辑${kindLabel(draft.node.kind)}`
    : draft?.mode === 'create-position'
      ? `在「${draft.parentName}」下添加岗位`
      : '新建组';

  const leaderOptions = useMemo(() => {
    const options = employees.map((item) => ({
      value: item.id,
      label: item.employeeId ? `${item.name}（${item.employeeId}）` : item.name,
    }));
    if (draft?.mode === 'edit' && draft.node.leaderId && !options.some((item) => item.value === draft.node.leaderId)) {
      options.unshift({
        value: draft.node.leaderId,
        label: draft.node.leaderName || `当前${leaderRole(draft.node.kind)}`,
      });
    }
    return options;
  }, [employees, draft]);

  if (!factory) {
    return <div className="page-container"><Empty description="请先在顶栏选择厂区" /></div>;
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="department-heading">
          <h1>部门</h1>
          <p className="department-lead">
            {factory.name}：组排在厂区下，岗位排在组下。没有上级的记录显示在最外层。组长用群入口给本组报工。
          </p>
        </div>
        {canWriteDepartment && (
          <Button type="primary" onClick={openCreateGroup}>新建组</Button>
        )}
      </div>
      {error && <Alert title={error} type="error" showIcon style={{ marginBottom: 16 }} />}
      <Spin spinning={loading} wrapperClassName="department-tree-wrap">
        {tree.length ? (
          <Tree
            className="department-tree"
            blockNode
            virtual={false}
            selectable={false}
            expandAction="click"
            treeData={treeData}
            expandedKeys={expandedKeys}
            onExpand={(keys) => setExpandedKeys(keys.map(String))}
          />
        ) : (
          <Empty description={loading ? '部门加载中' : '还没有组'} />
        )}
      </Spin>
      <Modal
        title={draftTitle}
        open={draft !== null}
        onCancel={closeDraft}
        onOk={submit}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="name"
            label={`${kindLabel(draftKind)}名称`}
            rules={[
              { required: true, whitespace: true, message: '请输入名称' },
              { max: 80, message: '名称不能超过 80 个字' },
            ]}
          >
            <Input placeholder={`请输入${kindLabel(draftKind)}名称`} />
          </Form.Item>
          {draftKind === 'group' && (
            <Form.Item name="leaderId" label="组长">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder={employees.length ? '请选择组长' : '暂无可选员工'}
                options={leaderOptions}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default DepartmentPage;
