import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { guides } from '../guides';
import GettingStarted from './GettingStarted';

describe('功能引导', () => {
  beforeEach(() => localStorage.clear());

  it('首次显示，跳过后可从头重新查看，升级后重新提醒', () => {
    const guide = guides['/h5/group-capacity-entry'];
    const { unmount } = render(<GettingStarted guide={guide} storageKey="group-guide" />);
    expect(screen.getByText(/选择日期和小组/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(screen.getByText(/填写产量/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '跳过引导' }));
    unmount();

    const second = render(<GettingStarted guide={guide} storageKey="group-guide" />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '不会用？点这里，我教你' }));
    const panel = screen.getByRole('region', { name: '如何更好地操作『群填报』页面' });
    expect(within(panel).getByText(/选择日期和小组/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: '下一步' }));
    fireEvent.click(within(panel).getByRole('button', { name: '下一步' }));
    fireEvent.click(within(panel).getByRole('button', { name: '下一步' }));
    fireEvent.click(within(panel).getByRole('button', { name: '完成引导' }));
    expect(localStorage.getItem('group-guide-v1')).toBe('1');
    second.unmount();
    render(<GettingStarted guide={{ ...guide, version: 2 }} storageKey="group-guide" />);
    expect(screen.getByRole('region')).toBeInTheDocument();
  });

  it('不同用户和页面的引导状态互不影响', () => {
    localStorage.setItem('user-1-dashboard-v1', '1');
    const { unmount } = render(<GettingStarted guide={guides['/dashboard']} storageKey="user-1-dashboard" />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    unmount();
    render(<GettingStarted guide={guides['/factory']} storageKey="user-1-factory" />);
    expect(screen.getByRole('region', { name: '如何更好地操作『厂区』页面' })).toBeInTheDocument();
  });

  it('根据权限过滤不可见的操作', () => {
    const guide = guides['/personnel'];
    const { unmount } = render(<GettingStarted guide={guide} storageKey="employee" role="USER" />);
    expect(screen.getByText(/共 1 步/)).toBeInTheDocument();
    expect(screen.queryByText(/新建员工/)).not.toBeInTheDocument();
    unmount();
    render(<GettingStarted guide={guide} storageKey="employee" role="HR" />);
    expect(screen.getByText(/共 3 步/)).toBeInTheDocument();
  });
});
