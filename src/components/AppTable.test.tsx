import { render, screen } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { describe, expect, it } from 'vitest';
import AppTable from './AppTable';

describe('AppTable', () => {
  it('puts the column title on each cell so a narrow screen can label the value', () => {
    render(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <AppTable
          rowKey="id"
          pagination={false}
          dataSource={[{ id: '1', name: '裁剪', qty: 12 }]}
          columns={[
            { title: '名称', dataIndex: 'name' },
            { title: '数量', dataIndex: 'qty' },
          ]}
        />
      </ConfigProvider>,
    );

    expect(screen.getByText('裁剪').closest('td')).toHaveAttribute('data-label', '名称');
    expect(screen.getByText('12').closest('td')).toHaveAttribute('data-label', '数量');
  });
});
