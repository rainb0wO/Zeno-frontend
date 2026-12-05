import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { unitPriceError, unitPriceForCreate } from './unitPrice';
import { apiBaseUrl } from '../services/apiBase';

dayjs.extend(utc);
dayjs.extend(timezone);

export const STYLE_NUMBER_MAX = 50;
export const STYLE_NAME_MAX = 100;
export const STYLE_PROCESS_NAME_MAX = 100;
export const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;

const SHANGHAI = 'Asia/Shanghai';
const THUMBNAIL_EXT = /\.(jpe?g|png|webp)$/i;
const THUMBNAIL_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface StyleProcessDraft {
  name?: string;
  description?: string;
  unitPrice?: string;
}

export interface StyleProcessInput {
  name: string;
  description?: string;
  unitPrice?: number;
}

/** 存档日期用款式创建或复制的时间，按上海时区显示日期。 */
export function formatArchivedAt(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = dayjs(value);
  if (!parsed.isValid()) return '—';
  return parsed.tz(SHANGHAI).format('YYYY-MM-DD');
}

/**
 * 后端返回的 thumbnailUrl 以 /api/styles/files/ 开头。
 * API 根是绝对地址时，把图片指到同一台服务；根是 /api 时沿用这条相对路径。
 */
export function styleThumbnailSrc(
  thumbnailUrl: string | null | undefined,
  apiBase: string = apiBaseUrl,
): string | null {
  if (!thumbnailUrl) return null;
  const trimmed = thumbnailUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (/^https?:\/\//i.test(apiBase)) {
    const base = apiBase.endsWith('/') ? apiBase : `${apiBase}/`;
    return new URL(path, base).toString();
  }
  return path;
}

export function thumbnailFileError(file: File): string | null {
  const type = file.type.trim().toLowerCase();
  const extOk = THUMBNAIL_EXT.test(file.name);
  if (type) {
    if (!THUMBNAIL_MIME.has(type)) return '缩略图只支持 jpg、png、webp';
  } else if (!extOk) {
    return '缩略图只支持 jpg、png、webp';
  }
  if (file.size > THUMBNAIL_MAX_BYTES) return '缩略图不能超过 2MB';
  return null;
}

export function styleNumberError(raw: unknown, emptyMessage = '请填写款号'): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return emptyMessage;
  if (raw.trim().length > STYLE_NUMBER_MAX) return '款号不能超过 50 个字';
  return null;
}

export function styleNameError(raw: unknown, emptyMessage = '请填写款式名称'): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return emptyMessage;
  if (raw.trim().length > STYLE_NAME_MAX) return '款式名称不能超过 100 个字';
  return null;
}

export function styleProcessesFromDrafts(
  drafts: StyleProcessDraft[] | undefined,
): { ok: true; processes: StyleProcessInput[] } | { ok: false; message: string } {
  const processes: StyleProcessInput[] = [];
  for (const draft of drafts ?? []) {
    const name = typeof draft?.name === 'string' ? draft.name.trim() : '';
    if (!name) return { ok: false, message: '工序名称不能为空' };
    if (name.length > STYLE_PROCESS_NAME_MAX) return { ok: false, message: '工序名称不能超过 100 个字' };
    const priceMessage = unitPriceError(draft?.unitPrice);
    if (priceMessage) return { ok: false, message: priceMessage };
    const description = typeof draft.description === 'string' ? draft.description.trim() : '';
    const unitPrice = unitPriceForCreate(draft.unitPrice);
    processes.push({
      name,
      ...(description ? { description } : {}),
      ...(unitPrice !== undefined ? { unitPrice } : {}),
    });
  }
  return { ok: true, processes };
}

export function styleCreateBody(input: {
  styleNumber: string;
  name: string;
  processes?: StyleProcessInput[];
}): { styleNumber: string; name: string; processes?: StyleProcessInput[] } {
  const body: { styleNumber: string; name: string; processes?: StyleProcessInput[] } = {
    styleNumber: input.styleNumber.trim(),
    name: input.name.trim(),
  };
  if (input.processes && input.processes.length > 0) body.processes = input.processes;
  return body;
}

export function styleUpdateBody(input: {
  styleNumber: string;
  name: string;
  processes: StyleProcessInput[];
}): { styleNumber: string; name: string; processes: StyleProcessInput[] } {
  return {
    styleNumber: input.styleNumber.trim(),
    name: input.name.trim(),
    processes: input.processes,
  };
}

/** 款名为空时不传，后端沿用被复制款式的名称。 */
export function styleCopyBody(styleNumber: string, name?: string): { styleNumber: string; name?: string } {
  const body: { styleNumber: string; name?: string } = { styleNumber: styleNumber.trim() };
  const trimmed = name?.trim();
  if (trimmed) body.name = trimmed;
  return body;
}

export function sortStylesByArchivedAt<T extends { id: string; archivedAt: string }>(styles: T[]): T[] {
  return styles.slice().sort((a, b) => {
    const delta = Date.parse(b.archivedAt) - Date.parse(a.archivedAt);
    if (Number.isFinite(delta) && delta !== 0) return delta;
    if (a.id === b.id) return 0;
    return a.id < b.id ? 1 : -1;
  });
}

/** 没选款式时用后端原文。选了款式时说明复制了多少道工序。 */
export type StyleFormSubmit =
  | { intent: 'create'; styleNumber: string; name: string; processes?: StyleProcessInput[]; file: File | null }
  | { intent: 'edit'; styleNumber: string; name: string; processes: StyleProcessInput[] }
  | { intent: 'copy'; styleNumber: string; name?: string };

export function productionPlanCreatedText(message: string, copiedProcessCount?: number): string {
  if (typeof copiedProcessCount !== 'number') return message || '生产计划创建成功';
  if (copiedProcessCount === 0) {
    return '生产计划创建成功。该款式还没有工序，计划上暂无工序';
  }
  return `生产计划创建成功，已复制 ${copiedProcessCount} 道工序。单价可以在这张计划里继续修改`;
}
