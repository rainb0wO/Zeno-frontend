import type { Guide } from './types';

export default {
  page: '厂区详情',
  version: 1,
  steps: [
    {
      title: '查看厂区信息',
      purpose: '核对当前厂区资料和你在厂区中的角色。',
      action: '查看页面中的名称、地址、联系人、电话、管理模式、我的角色、创建时间和更新时间。',
      result: '页面显示所选厂区的资料。',
      recovery: '页面显示错误时，点右上方“返回”回到厂区列表，再重新选择。',
      buttons: [{ label: '返回', source: 'src/pages/factory/FactoryDetail.tsx' }],
    },
    {
      title: '轮换微信群产量入口链接',
      purpose: '让旧入口失效并取得新链接。',
      action: '确认需要换链接后，点“轮换并获取链接”。生成后马上复制保存，不要把链接发到公开的地方。',
      result: '新链接会显示在按钮下方的文本框中，旧链接立即失效；把新链接发给需要填报的人。',
      recovery: '不需要新链接就不要点。点错或没保存时，重新生成并马上复制保存，再发给填报的人。',
      access: 'core',
      buttons: [{ label: '轮换并获取链接', source: 'src/pages/factory/FactoryDetail.tsx' }],
    },
    {
      title: '生成邀请链接',
      purpose: '邀请新成员加入这个厂区。',
      action: '在“成员管理”中选择员工、人事或经理，填写有效时间（小时），再点“生成邀请链接”。生成后马上复制保存，不要把链接发到公开的地方。',
      result: '邀请链接会显示在下方文本框中，可以复制后私下发给对方。邀请码只返回一次，过期后需要重新生成。',
      recovery: '点错或没保存时，重新填写角色和有效时间，再点“生成邀请链接”并马上复制保存。',
      access: 'admin',
      buttons: [{ label: '生成邀请链接', source: 'src/pages/factory/FactoryDetail.tsx' }],
    },
  ],
} satisfies Guide;
