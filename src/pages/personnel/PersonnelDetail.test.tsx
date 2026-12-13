import { render, screen } from '@testing-library/react';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee } from '../../services/personnel';
import PersonnelDetail from './PersonnelDetail';

const getEmployee = vi.hoisted(() => vi.fn());

vi.mock('../../services/personnel', async () => {
  const actual = await vi.importActual<typeof import('../../services/personnel')>('../../services/personnel');
  return {
    ...actual,
    personnelApi: {
      get: (...args: unknown[]) => getEmployee(...args),
    },
  };
});

const seamstress: Employee = {
  id: 'e1',
  name: '王芳',
  employeeId: 'EMP001',
  position: '车缝',
  salaryType: 'PIECE',
  pieceRate: 18.75,
  status: 'active',
};

function renderDetail() {
  return render(
    <ConfigProvider locale={zhCN} theme={{ token: { motion: false } }}>
      <AntdApp>
        <MemoryRouter initialEntries={['/personnel/e1']}>
          <Routes>
            <Route path="/personnel/:id" element={<PersonnelDetail />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </ConfigProvider>,
  );
}

describe('员工详情不再展示计件单价', () => {
  beforeEach(() => {
    getEmployee.mockReset();
    getEmployee.mockResolvedValue(seamstress);
  });

  it('保留姓名和薪资类型，不显示计件单价', async () => {
    renderDetail();

    expect(await screen.findByText('王芳')).toBeInTheDocument();
    expect(getEmployee).toHaveBeenCalledWith('e1');
    expect(screen.getByText('薪资类型')).toBeInTheDocument();
    expect(screen.getByText('计件')).toBeInTheDocument();
    expect(screen.queryByText('PIECE')).not.toBeInTheDocument();
    expect(screen.getByText('车缝')).toBeInTheDocument();
    expect(screen.queryByText('计件单价')).not.toBeInTheDocument();
    expect(screen.queryByText('18.75')).not.toBeInTheDocument();
  });
});
