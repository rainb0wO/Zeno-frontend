import type { Guide } from './types';

export default {
  page: '工资', version: 1,
  steps: [
    { title: '确认查看权限', purpose: '了解工资页面的查看范围。', action: '先在顶部选择厂区，查看页面提示。', result: '管理员和经理可查看本厂工资；其他人员会看到权限提示。', recovery: '需要查看时请联系管理员确认，不要使用他人账号。' },
    { title: '筛选工资', purpose: '查找指定月份的工资和计件。', action: '在页面上方选择月份，按需选择员工和生产计划。', result: '下方显示工资汇总和计件明细。', recovery: '选错时重新选择月份或清除员工、计划的选择。', access: 'core' },
    { title: '保存工资调整', purpose: '登记员工的绩效、满勤奖或罚款。', action: '在“工资汇总”中修改对应员工的数值，点击该行的“保存”。', result: '保存成功后，页面重新加载工资；满勤奖不会自动计算。', recovery: '保存前可改回原数值；保存错了请修改后再次保存并核对。', access: 'core', buttons: [{ label: '保存', source: 'src/pages/salary/Salary.tsx' }] },
  ],
} satisfies Guide;
