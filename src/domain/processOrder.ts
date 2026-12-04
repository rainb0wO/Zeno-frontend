export const PROCESS_DELETE_CONFIRM_MS = 10_000;

export function sortProcesses<T extends { sortOrder?: number }>(rows: T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (a.row.sortOrder ?? 0) - (b.row.sortOrder ?? 0) || a.index - b.index)
    .map((item) => item.row);
}

/** 把 fromId 拖到 toId 所在位置。顺序没变时返回 null。 */
export function reorderByDrop(ids: string[], fromId: string, toId: string): string[] | null {
  if (!fromId || !toId || fromId === toId) return null;
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0) return null;
  const next = ids.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function orderByIds<T extends { id: string }>(rows: T[], ids: string[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

export function confirmSecondsLeft(elapsedMs: number, waitMs = PROCESS_DELETE_CONFIRM_MS): number {
  return Math.ceil(Math.max(0, waitMs - elapsedMs) / 1000);
}

export function confirmReady(elapsedMs: number, waitMs = PROCESS_DELETE_CONFIRM_MS): boolean {
  return elapsedMs >= waitMs;
}
