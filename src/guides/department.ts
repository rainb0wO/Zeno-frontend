import type { Guide } from './types';

export default {
  page: '部门', version: 1,
  steps: [
    { title: '查看部门', purpose: '了解厂区的小组和岗位。', action: '先在顶部选择厂区，再查看页面中的小组及其岗位。', result: '页面显示小组、岗位和相关人员信息。', recovery: '厂区选错时在顶部重新选择；列表为空时请确认厂区。' },
    { title: '新建小组', purpose: '为厂区添加小组。', action: '点击页面上方的“新建组”，填写信息后点窗口底部“保存”。', result: '保存成功后，小组会出现在列表中。', recovery: '填错时修改后再保存；不创建时点“取消”。', access: 'department', buttons: [{ label: '新建组', source: 'src/pages/department/Department.tsx' }, { label: '保存', source: 'src/pages/department/Department.tsx' }, { label: '取消', source: 'src/pages/department/Department.tsx' }] },
    { title: '添加岗位', purpose: '在小组下添加岗位。', action: '在目标小组旁点击“添加岗位”，填写信息后点窗口底部“保存”。', result: '保存成功后，岗位出现在该小组下。', recovery: '选错小组时点“取消”，在正确的小组旁重新操作。', access: 'department', buttons: [{ label: '添加岗位', source: 'src/pages/department/Department.tsx' }, { label: '保存', source: 'src/pages/department/Department.tsx' }, { label: '取消', source: 'src/pages/department/Department.tsx' }] },
    { title: '修改小组或岗位', purpose: '更新小组或岗位资料。', action: '找到目标小组或岗位，点击旁边的“编辑”，修改后点窗口底部“保存”。', result: '保存成功后，列表显示更新后的资料。', recovery: '选错时点“取消”，再选择正确的项目。', access: 'department', buttons: [{ label: '编辑', source: 'src/pages/department/Department.tsx' }, { label: '保存', source: 'src/pages/department/Department.tsx' }, { label: '取消', source: 'src/pages/department/Department.tsx' }] },
  ],
} satisfies Guide;
