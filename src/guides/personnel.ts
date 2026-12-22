import type { Guide } from './types';

export default {
  page: '员工', version: 1,
  steps: [
    { title: '查看员工', purpose: '查找当前厂区的员工。', action: '先在顶部选择厂区，再查看员工列表中的姓名、部门和岗位。', result: '列表显示该厂区的员工信息。', recovery: '找不到员工时先确认顶部的厂区是否正确。' },
    { title: '新建员工', purpose: '为厂区添加员工。', action: '点击页面上方的“新建员工”，填写姓名、部门等信息后点窗口底部“保存”。', result: '保存成功后，员工会出现在列表中。', recovery: '填错时修改后再保存；不创建时点“取消”。', access: 'employee', buttons: [{ label: '新建员工', source: 'src/pages/personnel/Personnel.tsx' }, { label: '保存', source: 'src/pages/personnel/Personnel.tsx' }, { label: '取消', source: 'src/pages/personnel/Personnel.tsx' }] },
    { title: '修改员工', purpose: '更新员工资料。', action: '找到员工，点击该行的“编辑”，修改后点窗口底部“保存”。', result: '保存成功后，列表显示更新后的资料。', recovery: '选错员工时点“取消”，重新选择。', access: 'employee', buttons: [{ label: '编辑', source: 'src/pages/personnel/Personnel.tsx' }, { label: '保存', source: 'src/pages/personnel/Personnel.tsx' }, { label: '取消', source: 'src/pages/personnel/Personnel.tsx' }] },
  ],
} satisfies Guide;
