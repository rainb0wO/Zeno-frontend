import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../domain/apiEnvelope';
import { PROCESS_DELETE_CONFIRM_MS } from '../../domain/processOrder';
import { UNIT_PRICE_MESSAGE } from '../../domain/unitPrice';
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

  it('shows sequence numbers and insert hints before the first row, between rows, after the last row, and on an empty list', () => {
    renderEditor();
    expect(screen.getByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByTestId('process-seq-c')).toHaveTextContent('3');

    const slots = screen.getAllByRole('button', { name: '在此增加工序' });
    expect(slots).toHaveLength(4);
    fireEvent.click(slots[0]);
    expect(screen.getByText('将添加为第 1 道工序')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    fireEvent.click(screen.getAllByRole('button', { name: '在此增加工序' })[1]);
    expect(screen.getByText('将插入为第 2 道工序')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    fireEvent.click(screen.getAllByRole('button', { name: '在此增加工序' })[3]);
    expect(screen.getByText('将添加到列表末尾')).toBeInTheDocument();
  });

  it('inserts before the first process from the top slot', async () => {
    const user = userEvent.setup();
    const { onInsert } = renderEditor();
    await user.click(screen.getAllByRole('button', { name: '在此增加工序' })[0]);
    expect(screen.getByText('将添加为第 1 道工序')).toBeInTheDocument();
    await user.type(screen.getByLabelText('名称'), '预缩');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({ position: 0, name: '预缩', description: undefined });
    });
  });

  it('reorders with up and down buttons for touch screens', async () => {
    const user = userEvent.setup();
    const { onReorder } = renderEditor();
    expect(screen.getByRole('button', { name: '上移裁剪' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '下移整烫' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: '下移裁剪' }));
    expect(screen.getAllByTestId('process-name').map((node) => node.textContent)).toEqual(['缝制', '裁剪', '整烫']);
    expect(screen.getByTestId('process-seq-a')).toHaveTextContent('2');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('1');
    expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);

    await user.click(screen.getByRole('button', { name: '上移整烫' }));
    expect(screen.getAllByTestId('process-name').map((node) => node.textContent)).toEqual(['缝制', '整烫', '裁剪']);
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'c', 'a']);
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

  it('shows each process unitPrice from the API, including a price of 0', () => {
    renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
      { id: 'b', name: '缝制', unitPrice: 0, sortOrder: 1 },
    ]);
    expect(screen.getByTestId('process-price-a')).toHaveTextContent('1.50 元');
    expect(screen.getByTestId('process-price-b')).toHaveTextContent('0.00 元');
    expect(screen.getAllByText('单价').length).toBeGreaterThan(0);
  });

  it('sends the price entered while inserting a process', async () => {
    const user = userEvent.setup();
    const { onInsert } = renderEditor();
    await user.click(screen.getAllByRole('button', { name: '在此增加工序' })[0]);
    await user.type(screen.getByLabelText('名称'), '锁边');
    await user.type(screen.getByLabelText('单价'), '0.80');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({ position: 0, name: '锁边', description: undefined, unitPrice: 0.8 });
    });
  });

  it('updates the unit price and leaves it out when only the name changes', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', description: '按纸样', unitPrice: 1.5, sortOrder: 0 },
    ]);
    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    const price = screen.getByLabelText('单价');
    expect(price).toHaveValue('1.50');
    await user.clear(price);
    await user.type(price, '2.5');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith('a', {
        name: '裁剪',
        description: '按纸样',
        unitPrice: 2.5,
      });
    });

    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    const name = screen.getByLabelText('名称');
    await user.clear(name);
    await user.type(name, '开裁');
    expect(screen.getByLabelText('单价')).toHaveValue('1.50');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onUpdate).toHaveBeenLastCalledWith('a', { name: '开裁', description: '按纸样' });
    });
    expect(onUpdate.mock.calls[1][1]).not.toHaveProperty('unitPrice');
  });

  it('keeps each price on its process when the order changes', async () => {
    const user = userEvent.setup();
    const { onReorder } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
      { id: 'b', name: '缝制', unitPrice: 3.8, sortOrder: 1 },
    ]);
    await user.click(screen.getByRole('button', { name: '下移裁剪' }));
    expect(screen.getAllByTestId(/process-price-/).map((node) => node.textContent?.replace('单价', '').trim())).toEqual(['3.80 元', '1.50 元']);
    expect(screen.getByTestId('process-price-a')).toHaveTextContent('1.50 元');
    expect(screen.getByTestId('process-price-b')).toHaveTextContent('3.80 元');
    expect(onReorder).toHaveBeenCalledWith(['b', 'a']);
  });

  it('blocks prices outside 0 to 99999999.99 or with more than two decimal places', async () => {
    const user = userEvent.setup();
    const { onInsert } = renderEditor([]);
    await user.click(screen.getByRole('button', { name: '在此增加工序' }));
    await user.type(screen.getByLabelText('名称'), '锁边');

    for (const value of ['1.234', '-1', '100000000', 'abc']) {
      const price = screen.getByLabelText('单价');
      await user.clear(price);
      await user.type(price, value);
      await user.click(screen.getByRole('button', { name: /保\s*存/ }));
      expect(await screen.findByText(UNIT_PRICE_MESSAGE)).toBeInTheDocument();
      expect(onInsert).not.toHaveBeenCalled();
    }

    const price = screen.getByLabelText('单价');
    await user.clear(price);
    await user.type(price, '99999999.99');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({
        position: 0,
        name: '锁边',
        description: undefined,
        unitPrice: 99999999.99,
      });
    });
  });

  it('shows the backend price error when the API rejects a value', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ]);
    onUpdate.mockRejectedValue(new ApiError(UNIT_PRICE_MESSAGE, 4000, 400));
    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    const price = screen.getByLabelText('单价');
    await user.clear(price);
    await user.type(price, '2');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    expect(await screen.findByText(UNIT_PRICE_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: '编辑工序' })).toBeInTheDocument();
    expect(onUpdate).toHaveBeenCalledWith('a', expect.objectContaining({ unitPrice: 2 }));
  });
});
