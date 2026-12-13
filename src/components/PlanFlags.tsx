import { Space, Tag } from 'antd';

export default function PlanFlags({ dueSoon, overTarget }: { dueSoon?: boolean; overTarget?: boolean }) {
  return (
    <Space size={4} wrap>
      {dueSoon === true && <Tag color="orange">即将到期</Tag>}
      {overTarget === true && <Tag color="gold">超产</Tag>}
    </Space>
  );
}
