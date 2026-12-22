import type { Guide } from './types';

export default {
  page: '款式工艺档案', version: 1,
  steps: [
    { title: '查看款式', purpose: '查看厂区的款式和工艺。', action: '在顶部选择厂区，点击页面中想查看的款式卡片。', result: '会打开该款式的详情。', recovery: '选错款式时返回列表，重新选择。' },
    { title: '新建款式', purpose: '添加款式档案。', action: '点击页面上方的“新建款式”，填写信息后点窗口底部“保存”。', result: '保存成功后，列表会显示新款式。', recovery: '填错时修改后再保存；不创建时点“取消”。', access: 'core', buttons: [{ label: '新建款式', source: 'src/pages/style/StyleArchive.tsx' }, { label: '保存', source: 'src/pages/style/StyleFormModal.tsx' }, { label: '取消', source: 'src/pages/style/StyleFormModal.tsx' }] },
    { title: '复制款式', purpose: '以已有款式为基础创建档案。', action: '找到目标款式，在卡片上点击“复制”。', result: '会打开复制款式的填写窗口。', recovery: '选错时关闭窗口，重新选择款式。', access: 'core', buttons: [{ label: '复制', source: 'src/pages/style/StyleCards.tsx' }] },
  ],
} satisfies Guide;
