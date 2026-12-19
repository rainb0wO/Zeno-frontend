import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import GettingStarted from './GettingStarted';

describe('新手引导', () => {
  beforeEach(() => localStorage.clear());

  it('首次显示，跳过后不再自动显示，并可从头重新查看', () => {
    const { unmount } = render(<GettingStarted kind="group" storageKey="group-guide" />);
    expect(screen.getByText('新手引导（1/3）：选择日期和小组')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '下一步' }));
    expect(screen.getByText('新手引导（2/3）：填写产量')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '跳过引导' }));
    unmount();

    render(<GettingStarted kind="group" storageKey="group-guide" />);
    expect(screen.queryByRole('region', { name: '新手引导' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '查看新手引导' }));
    const guide = screen.getByRole('region', { name: '新手引导' });
    expect(within(guide).getByText('新手引导（1/3）：选择日期和小组')).toBeInTheDocument();
    fireEvent.click(within(guide).getByRole('button', { name: '下一步' }));
    fireEvent.click(within(guide).getByRole('button', { name: '下一步' }));
    fireEvent.click(within(guide).getByRole('button', { name: '完成引导' }));
    expect(screen.getByRole('button', { name: '查看新手引导' })).toBeInTheDocument();
    expect(localStorage.getItem('group-guide')).toBe('1');
  });

  it('不同用户的引导状态互不影响', () => {
    localStorage.setItem('user-1', '1');
    const { unmount } = render(<GettingStarted kind="platform" storageKey="user-1" />);
    expect(screen.getByRole('button', { name: '查看新手引导' })).toBeInTheDocument();
    unmount();
    render(<GettingStarted kind="platform" storageKey="user-2" />);
    expect(screen.getByText('新手引导（1/3）：选择厂区')).toBeInTheDocument();
  });
});
