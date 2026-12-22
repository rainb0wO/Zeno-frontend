import type { Guide } from './types';

export default {
  page: '员工详情',
  version: 1,
  steps: [
    {
      title: '查看员工资料',
      purpose: '核对所选员工的基本资料。',
      action: '查看姓名、工号和岗位。',
      result: '页面显示该员工的资料。',
      recovery: '页面显示错误或选错员工时，点右上方“返回”回到员工列表，再重新选择。',
      buttons: [{ label: '返回', source: 'src/pages/personnel/PersonnelDetail.tsx' }],
    },
  ],
} satisfies Guide;
