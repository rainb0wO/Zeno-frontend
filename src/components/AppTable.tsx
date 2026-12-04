import { Table } from 'antd';
import type { TableProps } from 'antd';

function withCellLabels<RecordType>(
  columns: TableProps<RecordType>['columns'],
): TableProps<RecordType>['columns'] {
  return columns?.map((column) => {
    if ('children' in column) return column;
    const label = typeof column.title === 'string' ? column.title : '';
    const previous = column.onCell;
    return {
      ...column,
      onCell: (record, index) => ({
        ...(previous?.(record, index) ?? {}),
        'data-label': label,
      }),
    };
  });
}

/** 给单元格带上列名，窄屏可以把表格收成卡片，而不必横向滑动。 */
export default function AppTable<RecordType extends object>(props: TableProps<RecordType>) {
  return <Table<RecordType> {...props} columns={withCellLabels(props.columns)} />;
}
