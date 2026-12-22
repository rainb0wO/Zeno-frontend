import type { Guide } from './types';

export default {
  page: '生产计划', version: 1,
  steps: [
    { title: '查看计划', purpose: '了解厂区的生产安排。', action: '先在顶部选择厂区，再查看计划列表中的产品、数量和状态。', result: '页面显示该厂区的计划。', recovery: '找不到计划时先确认厂区是否选对。' },
    { title: '查看工序与计件', purpose: '了解某个计划的工序和计件。', action: '找到目标计划，点击该行的“工序与计件”。', result: '会打开该计划的详情。', recovery: '选错计划时返回列表，重新选择。', buttons: [{ label: '工序与计件', source: 'src/pages/capacity/Capacity.tsx' }] },
    { title: '新建计划', purpose: '安排新的生产任务。', action: '点击页面上方的“新建计划”，填写产品、数量和日期后点窗口底部“保存”。', result: '保存成功后，新计划会出现在列表中。', recovery: '填错时修改后再保存；不创建时点“取消”。', access: 'core', buttons: [{ label: '新建计划', source: 'src/pages/capacity/Capacity.tsx' }, { label: '保存', source: 'src/pages/capacity/Capacity.tsx' }, { label: '取消', source: 'src/pages/capacity/Capacity.tsx' }] },
  ],
} satisfies Guide;
