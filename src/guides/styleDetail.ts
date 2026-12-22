import type { Guide } from './types';

export default {
  page: '款式详情',
  version: 1,
  steps: [
    {
      title: '查看款式信息和工序',
      purpose: '了解这款档案的基本信息和工序。',
      action: '查看款名、款号、存档日期、缩略图（如有）和下方工序列表中的序号、名称、单价及说明。',
      result: '没有工序时页面会提示这款还没有工序。建生产计划时会复制当时的工序和默认单价；之后改款式档案，不会改已经建好的计划。',
      recovery: '页面加载失败或选错款式时，点顶部“返回”回到款式列表，再重新选择。',
      buttons: [{ label: '返回', source: 'src/pages/style/StyleDetail.tsx' }],
    },
    {
      title: '编辑款式',
      purpose: '修改款号、款名和工序列表。',
      action: '点“编辑”，在弹窗中修改款号、款名和工序列表，再点“保存”。',
      result: '保存后会按弹窗里的列表整表替换工序；单价不填记为 0。这里的修改不会改已经建好的生产计划。',
      recovery: '不想修改时点“取消”放弃本次修改。',
      access: 'core',
      buttons: [
        { label: '编辑', source: 'src/pages/style/StyleDetail.tsx' },
        { label: '保存', source: 'src/pages/style/StyleFormModal.tsx' },
        { label: '取消', source: 'src/pages/style/StyleFormModal.tsx' },
      ],
    },
    {
      title: '复制款式',
      purpose: '用当前款式的资料新建一款。',
      action: '点“复制”，填写必填的新款号；款名可以不填，不填则沿用原款名。然后点“保存”。',
      result: '新款会复制原款的工序、默认单价和已有缩略图，并自动打开新款详情。',
      recovery: '不想复制时点“取消”放弃。',
      access: 'core',
      buttons: [
        { label: '复制', source: 'src/pages/style/StyleDetail.tsx' },
        { label: '保存', source: 'src/pages/style/StyleFormModal.tsx' },
        { label: '取消', source: 'src/pages/style/StyleFormModal.tsx' },
      ],
    },
    {
      title: '删除款式',
      purpose: '移除不再使用的款式档案。',
      action: '点“删除”，在确认窗口中再次点“删除”。',
      result: '页面回到款式列表，这款不再显示，款号可以重新使用；已经按这款建好的生产计划不会被改。',
      recovery: '还没确认时点“取消”放弃删除。',
      access: 'core',
      buttons: [{ label: '删除', source: 'src/pages/style/StyleDetail.tsx' }, { label: '取消', source: 'src/pages/style/StyleDetail.tsx' }],
    },
    {
      title: '上传缩略图',
      purpose: '为款式添加或更换缩略图。',
      action: '点缩略图下方的“上传缩略图”，选择本地 jpg、png 或 webp 图片。',
      result: '上传成功后，款式详情会显示新缩略图。',
      recovery: '文件太大或格式不支持时，页面会提示原因；换一张不超过 2MB 的 jpg、png 或 webp 图片再试。',
      access: 'core',
      buttons: [{ label: '上传缩略图', source: 'src/pages/style/StyleDetail.tsx' }],
    },
  ],
} satisfies Guide;
