import type { Guide } from './types';

export default {
  page: '厂区', version: 1,
  steps: [
    { title: '查看厂区', purpose: '查看自己加入的厂区。', action: '在厂区列表中找到目标厂区，点击该行的“详情”。', result: '会打开该厂区的详情。', recovery: '看错厂区时返回列表，重新选择。', buttons: [{ label: '详情', source: 'src/pages/factory/Factory.tsx' }] },
    { title: '新建厂区', purpose: '添加一个厂区。', action: '点击页面上方的“新建厂区”，填写信息，再点窗口底部“保存”。', result: '保存成功后，列表会更新。', recovery: '不想创建时点“取消”；填错时修改后再保存。', access: 'core', buttons: [{ label: '新建厂区', source: 'src/pages/factory/Factory.tsx' }, { label: '保存', source: 'src/pages/factory/Factory.tsx' }, { label: '取消', source: 'src/pages/factory/Factory.tsx' }] },
    { title: '修改厂区', purpose: '更新已有厂区的信息。', action: '找到对应厂区，点击该行的“编辑”，修改后点窗口底部“保存”。', result: '保存后列表显示新的信息。', recovery: '选错时点“取消”，回到列表重新选择。', access: 'core', buttons: [{ label: '编辑', source: 'src/pages/factory/Factory.tsx' }, { label: '保存', source: 'src/pages/factory/Factory.tsx' }, { label: '取消', source: 'src/pages/factory/Factory.tsx' }] },
    { title: '更换群填报链接', purpose: '让旧的群填报链接失效并获取新链接。', action: '确认需要更换后，在目标厂区行点击“轮换群入口”。', result: '操作成功后页面显示新链接，旧链接立即失效。', recovery: '如果点错了，请把显示的新链接发给需要填报的人；复制失败时可手动复制。', access: 'core', buttons: [{ label: '轮换群入口', source: 'src/pages/factory/Factory.tsx' }] },
  ],
} satisfies Guide;
