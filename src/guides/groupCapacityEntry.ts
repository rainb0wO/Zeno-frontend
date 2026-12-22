import type { Guide } from './types';

export default {
  page: '群填报', version: 1,
  steps: [
    { title: '选择日期和小组', purpose: '找到要填报的人员。', action: '在页面上方选择填报日期；有多个小组时，再选择小组。', result: '下方显示所选小组的员工；匿名使用时只能选择当天。', recovery: '选错日期或小组时重新选择；链接失效时向管理员索取新链接。' },
    { title: '填写产量', purpose: '记录每位员工今天的完成数量。', action: '在员工姓名旁填写数量；当天不上班时勾选该员工下方的“今日不上班”。', result: '填写的数量或不上班状态会显示在对应员工旁。', recovery: '填错时在保存前修改数字，或取消错误的勾选。', buttons: [{ label: '今日不上班', source: 'src/pages/capacity/GroupCapacityEntry.tsx' }] },
    { title: '保存产量', purpose: '提交填写的结果。', action: '核对每个人的信息后，点击屏幕底部的“保存今日产量”。', result: '页面会提示保存结果。', recovery: '保存失败时检查链接和提示，再重试；保存错了请重新填写并保存。', buttons: [{ label: '保存今日产量', source: 'src/pages/capacity/GroupCapacityEntry.tsx' }] },
    { title: '询问产量', purpose: '查询小组的填报情况。', action: '在页面上方的小助手输入框写下问题，点击旁边的“问一下”。', result: '小助手会显示回答；它只查数，不会代填产量。', recovery: '问题写错时重新输入再问；查不到时确认日期和小组。', buttons: [{ label: '问一下', source: 'src/pages/capacity/GroupCapacityEntry.tsx' }] },
  ],
} satisfies Guide;
