import type { Guide } from './types';

export default {
  page: '生产看板', version: 1,
  steps: [
    { title: '查看厂区进度', purpose: '了解当前厂区的生产情况。', action: '在页面顶部的“厂区”选择厂区，再看下方的数字和计划卡片。', result: '页面会显示所选厂区的产量和计划进度。', recovery: '选错厂区时，在顶部重新选择即可。' },
    { title: '查看工序进度', purpose: '了解计划中各道工序的完成情况。', action: '在“计划进度”中找到计划，有工序时点击卡片上的“展开工序”。', result: '卡片下方显示各工序的完成情况，按钮变成“收起工序”。', recovery: '展开错了时点击“收起工序”；没有按钮说明该计划没有显示工序。', buttons: [{ label: '展开工序', source: 'src/pages/Dashboard.tsx' }, { label: '收起工序', source: 'src/pages/Dashboard.tsx' }] },
    { title: '查看全部计划', purpose: '找到更多生产计划。', action: '点击“计划进度”右上方的“全部计划”。', result: '会进入生产计划页面。', recovery: '进入后不需要查看时，可用浏览器返回。', buttons: [{ label: '全部计划', source: 'src/pages/Dashboard.tsx' }] },
  ],
} satisfies Guide;
