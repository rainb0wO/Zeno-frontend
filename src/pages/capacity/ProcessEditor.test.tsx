import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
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

function renderEditor(processes: ProcessRecord[] = rows, canWrite = true) {
  const onInsert = vi.fn().mockResolvedValue(undefined);
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const onDelete = vi.fn().mockResolvedValue(undefined);
  const onReorder = vi.fn().mockResolvedValue(undefined);
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ProcessEditor
        processes={processes}
        canWrite={canWrite}
        onInsert={onInsert}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onReorder={onReorder}
      />
    </ConfigProvider>,
  );
  return { onInsert, onUpdate, onDelete, onReorder };
}

async function editPrice(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: `${name}的单价` }));
  return screen.findByRole('textbox', { name: `${name}的单价` });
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

    const otherGroup = document.getElementById('process-category-5')!;
    const slots = within(otherGroup).getAllByRole('button', { name: '在此增加工序' });
    expect(slots).toHaveLength(4);
    fireEvent.click(slots[0]);
    expect(screen.getByText('将添加为第 1 道工序')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    fireEvent.click(within(otherGroup).getAllByRole('button', { name: '在此增加工序' })[1]);
    expect(screen.getByText('将插入为第 2 道工序')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    fireEvent.click(within(otherGroup).getAllByRole('button', { name: '在此增加工序' })[3]);
    expect(screen.getByText('将添加到列表末尾')).toBeInTheDocument();
  });

  it('inserts before the first process from the top slot', async () => {
    const user = userEvent.setup();
    const { onInsert } = renderEditor();
    await user.click(within(document.getElementById('process-category-5')!).getAllByRole('button', { name: '在此增加工序' })[0]);
    expect(screen.getByText('将添加为第 1 道工序')).toBeInTheDocument();
    await user.type(screen.getByLabelText('名称'), '预缩');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({ position: 0, name: '预缩', description: undefined, category: '其他' });
    });
  });

  it('defaults a new process to its group and allows selecting another category', async () => {
    const user = userEvent.setup();
    const { onInsert } = renderEditor([
      { id: 'a', name: '裁片', category: '裁剪', sortOrder: 0 },
      { id: 'b', name: '车缝', category: '缝制', sortOrder: 1 },
    ]);
    const cuttingGroup = document.getElementById('process-category-0');
    await user.click(within(cuttingGroup!).getAllByRole('button', { name: '在此增加工序' }).at(-1)!);
    const dialog = screen.getByRole('dialog', { name: '增加工序' });
    expect(within(dialog).getByText('裁剪')).toBeInTheDocument();
    fireEvent.mouseDown(dialog.querySelector('.ant-select-content')!, { button: 0 });
    await user.click(await screen.findByRole('option', { name: '包装' }));
    await user.type(screen.getByLabelText('名称'), '装袋');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({
        position: 1,
        name: '装袋',
        description: undefined,
        category: '包装',
      });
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

  it('renumbers after a drag and does not offer a top-level add button', () => {
    const { onReorder } = renderEditor();
    expect(screen.queryByRole('button', { name: '增加工序' })).not.toBeInTheDocument();

    const cutting = screen.getAllByTestId('process-name').find((node) => node.textContent === '裁剪')?.closest('.process-row');
    const sewing = screen.getAllByTestId('process-name').find((node) => node.textContent === '缝制')?.closest('.process-row');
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

  it('groups processes in the fixed category order while keeping backend sequence numbers', () => {
    renderEditor([
      { id: 'a', name: '包装复核', category: '包装', sortOrder: 0 },
      { id: 'b', name: '裁片', category: '裁剪', sortOrder: 1 },
      { id: 'c', name: '返修', category: '其他', sortOrder: 2 },
      { id: 'd', name: '车缝', category: '缝制', sortOrder: 3 },
    ]);

    expect(screen.getAllByTestId('process-name').map((node) => node.textContent)).toEqual([
      '裁片', '车缝', '包装复核', '返修',
    ]);
    expect(screen.getByTestId('process-seq-a')).toHaveTextContent('1');
    expect(screen.getByTestId('process-seq-b')).toHaveTextContent('2');
    expect(screen.getByTestId('process-seq-c')).toHaveTextContent('3');
    expect(screen.getByTestId('process-seq-d')).toHaveTextContent('4');
    expect(screen.getByRole('navigation', { name: '工序分类快速定位' }).querySelectorAll('a')).toHaveLength(6);
  });

  it('collapses a category and provides category quick-jump links', async () => {
    const user = userEvent.setup();
    renderEditor([
      { id: 'a', name: '裁片', category: '裁剪', sortOrder: 0 },
      { id: 'b', name: '车缝', category: '缝制', sortOrder: 1 },
    ]);
    const sewingHeader = screen.getByRole('button', { name: /缝制.*1 道工序/ });
    expect(sewingHeader).toHaveAttribute('aria-expanded', 'true');
    await user.click(sewingHeader);
    expect(sewingHeader).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('车缝')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: '工序分类快速定位' })).toHaveTextContent('缝制');
  });

  it('changes category when a process is dragged into another category', async () => {
    const { onReorder } = renderEditor([
      { id: 'a', name: '裁片', category: '裁剪', sortOrder: 0 },
      { id: 'b', name: '车缝', category: '缝制', sortOrder: 1 },
      { id: 'c', name: '剪线', category: '裁剪', sortOrder: 2 },
    ]);
    const cutting = screen.getByText('裁片').closest('.process-row');
    const sewing = screen.getByText('车缝').closest('.process-row');
    fireEvent.dragStart(cutting!);
    fireEvent.dragOver(sewing!);
    fireEvent.drop(sewing!);

    await waitFor(() => {
      expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c'], {
        id: 'a',
        category: '缝制',
        previousCategory: '裁剪',
      });
    });
    expect(screen.getAllByTestId('process-name').map((node) => node.textContent)).toEqual(['剪线', '车缝', '裁片']);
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
    await user.click(within(document.getElementById('process-category-5')!).getAllByRole('button', { name: '在此增加工序' })[0]);
    await user.type(screen.getByLabelText('名称'), '锁边');
    await user.type(screen.getByLabelText('单价'), '0.80');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onInsert).toHaveBeenCalledWith({ position: 0, name: '锁边', description: undefined, category: '其他', unitPrice: 0.8 });
    });
  });

  it('saves a unit price from the list on enter and on blur', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', description: '按纸样', unitPrice: 1.5, sortOrder: 0 },
    ]);
    const price = await editPrice(user, '裁剪');
    expect(price).toHaveValue('1.50');
    await user.clear(price);
    await user.type(price, '2.5');
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith('a', { unitPrice: 2.5 });
    });
    expect(screen.queryByRole('dialog', { name: '编辑工序' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '裁剪的单价' })).toHaveTextContent('1.50 元');

    const again = await editPrice(user, '裁剪');
    await user.clear(again);
    await user.type(again, '0');
    await user.tab();
    await waitFor(() => {
      expect(onUpdate).toHaveBeenLastCalledWith('a', { unitPrice: 0 });
    });
  });

  it('reverts an unsaved price on escape and ignores a cleared or unchanged value', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ]);
    const price = await editPrice(user, '裁剪');
    await user.clear(price);
    await user.type(price, '9.9');
    await user.keyboard('{Escape}');
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '裁剪的单价' })).toHaveTextContent('1.50 元');
    expect(screen.queryByRole('textbox', { name: '裁剪的单价' })).not.toBeInTheDocument();

    const cleared = await editPrice(user, '裁剪');
    await user.clear(cleared);
    await user.keyboard('{Enter}');
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '裁剪的单价' })).toHaveTextContent('1.50 元');

    const same = await editPrice(user, '裁剪');
    await user.clear(same);
    await user.type(same, '1.50');
    await user.keyboard('{Enter}');
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('blocks an inline price outside 0 to 99999999.99 or with more than two decimal places', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ]);
    const price = await editPrice(user, '裁剪');
    for (const value of ['1.234', '-1', '100000000', 'abc']) {
      await user.clear(price);
      await user.type(price, value);
      await user.keyboard('{Enter}');
      expect(await screen.findByText(UNIT_PRICE_MESSAGE)).toBeInTheDocument();
      expect(onUpdate).not.toHaveBeenCalled();
    }

    await user.clear(price);
    await user.type(price, '99999999.99');
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith('a', { unitPrice: 99999999.99 });
    });
  });

  it('edits the name in the dialog and does not send a unit price', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', description: '按纸样', unitPrice: 1.5, sortOrder: 0 },
    ]);
    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    const dialog = screen.getByRole('dialog', { name: '编辑工序' });
    expect(within(dialog).getByLabelText('名称')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('说明')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('单价')).not.toBeInTheDocument();
    const name = screen.getByLabelText('名称');
    await user.clear(name);
    await user.type(name, '开裁');
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    await waitFor(() => {
      expect(onUpdate).toHaveBeenCalledWith('a', { name: '开裁', description: '按纸样', category: '其他' });
    });
    expect(onUpdate.mock.calls[0][1]).not.toHaveProperty('unitPrice');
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
        category: '其他',
        unitPrice: 99999999.99,
      });
    });
  });

  it('shows the backend price error when the API rejects a value', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ]);
    onUpdate.mockRejectedValueOnce(new ApiError(UNIT_PRICE_MESSAGE, 4000, 400));
    const price = await editPrice(user, '裁剪');
    await user.clear(price);
    await user.type(price, '2');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(UNIT_PRICE_MESSAGE);
    expect(screen.queryByRole('dialog', { name: '编辑工序' })).not.toBeInTheDocument();
    expect(onUpdate).toHaveBeenCalledWith('a', { unitPrice: 2 });
    expect(screen.getByRole('textbox', { name: '裁剪的单价' })).toHaveValue('2');
  });

  it('shows a Chinese error when saving the price fails', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ]);
    onUpdate.mockRejectedValueOnce(new ApiError('保存单价失败', 5000, 500));
    const price = await editPrice(user, '裁剪');
    await user.clear(price);
    await user.type(price, '4');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('保存单价失败');
    expect(onUpdate).toHaveBeenCalledWith('a', { unitPrice: 4 });
    expect(screen.getByRole('textbox', { name: '裁剪的单价' })).toBeInTheDocument();
  });

  it('shows the price as text when the list is read only', () => {
    const { onUpdate } = renderEditor([
      { id: 'a', name: '裁剪', unitPrice: 1.5, sortOrder: 0 },
    ], false);
    expect(screen.getByTestId('process-price-a')).toHaveTextContent('1.50 元');
    expect(screen.queryByRole('button', { name: '裁剪的单价' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /编\s*辑/ })).not.toBeInTheDocument();
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
