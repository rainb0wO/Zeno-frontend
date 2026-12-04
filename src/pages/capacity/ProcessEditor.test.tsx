import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROCESS_DELETE_CONFIRM_MS } from '../../domain/processOrder';
import type { ProcessRecord } from '../../services/process';
import ProcessEditor from './ProcessEditor';

const rows: ProcessRecord[] = [
  { id: 'a', name: '裁剪', description: '按纸样', sortOrder: 0 },
  { id: 'b', name: '缝制', sortOrder: 1 },
  { id: 'c', name: '整烫', sortOrder: 2 },
];

function renderEditor(processes: ProcessRecord[] = rows) {
  const onInsert = vi.fn().mockResolvedValue(undefined);
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const onDelete = vi.fn().mockResolvedValue(undefined);
  const onReorder = vi.fn().mockResolvedValue(undefined);
  function Harness() {
    const [appendToken, setAppendToken] = useState(0);
    return (
      <ConfigProvider theme={{ token: { motion: false } }}>
        <button type="button" onClick={() => setAppendToken((value) => value + 1)}>增加工序</button>
        <ProcessEditor
          processes={processes}
          canWrite
          appendToken={appendToken}
          onInsert={onInsert}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onReorder={onReorder}
        />
      </ConfigProvider>
    );
  }
  render(<Harness />);
  return { onInsert, onUpdate, onDelete, onReorder };
}

describe('ProcessEditor', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows sequence numbers and insert hints between rows, after the last row, and on an empty list', () => {
    renderEditor();
    expect(screen.getByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByTestId('process-seq-c')).toHaveTextContent('3');

    const slots = screen.getAllByRole('button', { name: '在此增加工序' });
    expect(slots).toHaveLength(3);
    fireEvent.click(slots[0]);
    expect(screen.getByText('将插入为第 2 道工序')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    fireEvent.click(screen.getAllByRole('button', { name: '在此增加工序' })[2]);
    expect(screen.getByText('将添加到列表末尾')).toBeInTheDocument();
  });

  it('shows a visible insert hint when the list is empty', () => {
    renderEditor([]);
    fireEvent.click(screen.getByRole('button', { name: '在此增加工序' }));
    expect(screen.getByText('将添加为第 1 道工序')).toBeInTheDocument();
  });

  it('appends from the top-right button and renumbers after a drag', async () => {
    const user = userEvent.setup();
    const { onInsert, onReorder } = renderEditor();
    await user.click(screen.getByRole('button', { name: '增加工序' }));
    expect(screen.getByText('将添加到列表末尾')).toBeInTheDocument();
    await user.type(screen.getByLabelText('名称'), '包装');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({ position: 3, name: '包装', description: undefined });
    });

    const cutting = screen.getByText('裁剪').closest('.process-row');
    const sewing = screen.getByText('缝制').closest('.process-row');
    expect(cutting).toBeTruthy();
    expect(sewing).toBeTruthy();
    fireEvent.dragStart(cutting!);
    fireEvent.dragOver(sewing!);
    fireEvent.drop(sewing!);
    expect(screen.getAllByTestId('process-name').map((node) => node.textContent)).toEqual(['缝制', '裁剪', '整烫']);
    expect(screen.getByTestId('process-seq-a')).toHaveTextContent('2');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('1');
    expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
  });

  it('waits 10 seconds before the delete confirmation can be clicked', async () => {
    vi.useFakeTimers();
    const { onDelete } = renderEditor([rows[0]]);
    fireEvent.click(screen.getByRole('button', { name: /删\s*除/ }));
    expect(screen.getByText(/并同时删除这道工序下的全部计件记录/)).toBeInTheDocument();
    const waiting = screen.getByRole('button', { name: '确认删除（10 秒）' });
    expect(waiting).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROCESS_DELETE_CONFIRM_MS - 1);
    });
    expect(screen.getByRole('button', { name: '确认删除（1 秒）' })).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const confirm = screen.getByRole('button', { name: '确认删除' });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onDelete).toHaveBeenCalledWith('a');
  });
});
