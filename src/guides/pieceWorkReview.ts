import type { Guide } from './types';

export default {
  page: '计件异常核对', version: 1,
  steps: [
    { title: '查看异常', purpose: '了解需要人工核对的计件。', action: '先在顶部选择厂区，再查看列表中的员工、计划、数量和原因。点击右上方“刷新”可重新加载。', result: '页面显示当前的异常记录；异常不会自动扣工资。', recovery: '列表为空或加载失败时，确认厂区并点击“刷新”；仍有疑问请联系管理员。', buttons: [{ label: '刷新', source: 'src/pages/capacity/PieceWorkReview.tsx' }] },
    { title: '记录核对结果', purpose: '告诉其他人异常是否属实。', action: '找到待核对的记录，在该行点击“属实”或“需更正”。', result: '页面保存核对结果；选择“需更正”不会自动修改计件。', recovery: '点错后请联系管理员核实处理，不要重复猜测操作。', access: 'review', buttons: [{ label: '属实', source: 'src/pages/capacity/PieceWorkReview.tsx' }, { label: '需更正', source: 'src/pages/capacity/PieceWorkReview.tsx' }] },
  ],
} satisfies Guide;
