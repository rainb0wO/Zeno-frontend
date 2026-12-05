import { requireList } from '../domain/apiEnvelope';
import {
  sortStylesByArchivedAt,
  type StyleProcessInput,
} from '../domain/styleArchive';
import { parseUnitPrice } from '../domain/unitPrice';
import { endpoints } from './endpoints';
import { apiDelete, apiGet, apiPost, apiPut, apiUpload } from './http';

export interface StyleSummary {
  id: string;
  styleNumber: string;
  name: string;
  thumbnailUrl: string | null;
  archivedAt: string;
  processCount: number;
}

export interface StyleProcess {
  id: string;
  name: string;
  description: string | null;
  unitPrice: number;
  sortOrder: number;
}

export interface StyleDetail extends StyleSummary {
  createdAt?: string;
  updatedAt?: string;
  processes: StyleProcess[];
}

function normalizeSummary(row: StyleSummary): StyleSummary {
  return {
    ...row,
    thumbnailUrl: row.thumbnailUrl || null,
    processCount: Number.isFinite(Number(row.processCount)) ? Number(row.processCount) : 0,
  };
}

function normalizeProcess(row: StyleProcess): StyleProcess {
  const parsed = parseUnitPrice(row.unitPrice);
  return {
    ...row,
    description: row.description ?? null,
    unitPrice: parsed?.value ?? 0,
    sortOrder: Number.isFinite(Number(row.sortOrder)) ? Number(row.sortOrder) : 0,
  };
}

function normalizeDetail(row: StyleDetail): StyleDetail {
  const processes = (Array.isArray(row.processes) ? row.processes : []).map(normalizeProcess);
  processes.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return {
    ...normalizeSummary(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    processes,
  };
}

export const styleApi = {
  list: async () => {
    const result = await apiGet<{ styles: StyleSummary[] }>(endpoints.styles);
    return sortStylesByArchivedAt(requireList<StyleSummary>(result, 'styles').map(normalizeSummary));
  },

  get: async (id: string) => {
    const result = await apiGet<{ style: StyleDetail }>(endpoints.style(id));
    if (!result.style?.id) throw new Error('响应缺少 style');
    return normalizeDetail(result.style);
  },

  create: async (input: { styleNumber: string; name: string; processes?: StyleProcessInput[] }) => {
    const result = await apiPost<{ style: StyleDetail }>(endpoints.styles, input);
    if (!result.style?.id) throw new Error('响应缺少 style');
    return { message: result.message, style: normalizeDetail(result.style) };
  },

  update: async (id: string, input: { styleNumber?: string; name?: string; processes?: StyleProcessInput[] }) => {
    const result = await apiPut<{ style: StyleDetail }>(endpoints.style(id), input);
    if (!result.style?.id) throw new Error('响应缺少 style');
    return { message: result.message, style: normalizeDetail(result.style) };
  },

  remove: async (id: string) => {
    const result = await apiDelete(endpoints.style(id));
    return result.message;
  },

  copy: async (id: string, input: { styleNumber: string; name?: string }) => {
    const result = await apiPost<{ style: StyleDetail }>(endpoints.styleCopy(id), input);
    if (!result.style?.id) throw new Error('响应缺少 style');
    return { message: result.message, style: normalizeDetail(result.style) };
  },

  uploadThumbnail: async (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    const result = await apiUpload<{ thumbnailUrl: string }>(endpoints.styleThumbnail(id), body);
    if (typeof result.thumbnailUrl !== 'string' || !result.thumbnailUrl) throw new Error('响应缺少 thumbnailUrl');
    return { message: result.message, thumbnailUrl: result.thumbnailUrl };
  },
};
