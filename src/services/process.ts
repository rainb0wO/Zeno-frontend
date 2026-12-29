import { requireList } from '../domain/apiEnvelope';
import { sortProcesses } from '../domain/processOrder';
import { parseUnitPrice } from '../domain/unitPrice';
import { apiDelete, apiGet, apiPost, apiPut } from './http';
import { endpoints } from './endpoints';

export interface ProcessStep {
  name: string;
  description?: string;
  category?: string;
  /** 这张计划上这道工序的单价，人民币元。创建时不传则后端记 0；更新时不传则保留原价。 */
  unitPrice?: number;
}

export interface ProcessRecord extends ProcessStep {
  id: string;
  planId?: string;
  sortOrder?: number;
}

export interface GenerateProcessInput {
  clothingType: string;
  craftType: string;
  material: string;
  planId?: string;
}

export interface ProcessGenerationProgress {
  status: '生成中' | '完成' | '失败';
  completedSections?: number;
  totalSections?: number;
  percent?: number;
  currentSection?: string;
  processes?: ProcessStep[];
  source?: string;
  matched?: boolean;
  generationId?: string;
  error?: string;
}

export interface ProcessGenerationJob {
  jobId: string;
}

export interface ProcessInsertInput {
  name: string;
  description?: string;
  category: string;
  /** 0 起的插入下标。0 插到最前，等于当前条数时追加到末尾。 */
  position: number;
  /** 不传则后端记 0。 */
  unitPrice?: number;
}

function normalizeProcess(row: ProcessRecord): ProcessRecord {
  const raw = (row as { unitPrice?: unknown }).unitPrice;
  if (raw === undefined || raw === null) return row;
  const parsed = parseUnitPrice(raw);
  return { ...row, unitPrice: parsed?.value };
}

function writeStep(step: Partial<ProcessStep>): Partial<ProcessStep> {
  const body: Partial<ProcessStep> = {};
  if (step.name !== undefined) body.name = step.name;
  if (step.description !== undefined) body.description = step.description;
  if (step.category !== undefined) body.category = step.category;
  if (step.unitPrice !== undefined) body.unitPrice = step.unitPrice;
  return body;
}

export type ProcessReplaceInput =
  | { styleId: string; processes?: undefined }
  | { processes: ProcessStep[]; styleId?: undefined };

function replaceRequestBody(planId: string, input: { styleId?: string; processes?: ProcessStep[] }) {
  const styleId = typeof input.styleId === 'string' ? input.styleId.trim() : '';
  const hasStyle = styleId.length > 0;
  const hasProcesses = Array.isArray(input.processes);
  if (hasStyle === hasProcesses) {
    throw new Error('请只传 styleId 或 processes');
  }
  if (hasStyle) return { planId, styleId };
  return { planId, processes: (input.processes ?? []).map(writeStep) };
}

/**
 * 工序资源。单价属于这张计划上的这道工序，不在工序模板上。
 * - GET  /processes/plan/:planId
 * - POST /processes                         空计划首稿 { planId, processes }，或 { planId, styleId }。不能同时带 styleId 和 processes
 * - POST /processes/replace                 替换整表。{ planId, styleId } 或 { planId, processes }，不能同时传
 * - POST /processes/plan/:planId/insert     { name, description?, category, position, unitPrice? }，position 从 0 起
 * - PUT  /processes/plan/:planId/order      { processIds }，只改顺序，不改单价
 * - PUT  /processes/:id                     没带的字段保持原值；只改单价或类别时可只带对应字段
 * - DELETE /processes/:id                   删除工序，并级联删除该工序下的计件
 */
export const processApi = {
  listByPlan: async (planId: string) => {
    const result = await apiGet<{ processes: ProcessRecord[] }>(endpoints.planProcesses(planId));
    return sortProcesses(requireList<ProcessRecord>(result, 'processes').map(normalizeProcess));
  },

  insert: async (planId: string, input: ProcessInsertInput) => {
    const result = await apiPost<{ process: ProcessRecord }>(endpoints.planProcessInsert(planId), {
      name: input.name,
      description: input.description,
      category: input.category,
      position: input.position,
      ...(input.unitPrice !== undefined ? { unitPrice: input.unitPrice } : {}),
    });
    if (!result.process?.id) throw new Error('响应缺少 process');
    return { message: result.message, process: normalizeProcess(result.process) };
  },

  reorder: async (planId: string, processIds: string[]) => {
    const result = await apiPut(endpoints.planProcessOrder(planId), { processIds });
    return result.message;
  },

  createGenerationJob: async (input: GenerateProcessInput): Promise<ProcessGenerationJob> => {
    const result = await apiPost<{ jobId: string }>(
      endpoints.generateProcesses,
      input,
      { timeout: 5000 },
    );
    if (!result.jobId) throw new Error('未能创建工序生成任务，请重试');
    return { jobId: result.jobId };
  },

  getGenerationProgress: async (jobId: string): Promise<ProcessGenerationProgress> => {
    return apiGet<ProcessGenerationProgress>(
      endpoints.generateProcessJob(jobId),
      undefined,
      { timeout: 5000, skipErrorToast: true },
    );
  },

  save: async (planId: string, processes: ProcessStep[], generationId?: string) => {
    const result = await apiPost<{ count: number; processes: ProcessRecord[] }>(endpoints.processes, {
      planId,
      processes: processes.map(writeStep),
      ...(generationId ? { generationId } : {}),
    });
    return {
      message: result.message,
      count: result.count,
      processes: requireList<ProcessRecord>(result, 'processes').map(normalizeProcess),
    };
  },

  replace: async (planId: string, input: ProcessReplaceInput, generationId?: string) => {
    const body = replaceRequestBody(planId, input);
    const result = await apiPost<{ count: number; processes: ProcessRecord[] }>(
      endpoints.replaceProcesses,
      generationId ? { ...body, generationId } : body,
    );
    return {
      message: result.message,
      count: result.count,
      processes: requireList<ProcessRecord>(result, 'processes').map(normalizeProcess),
    };
  },

  /** 空计划从款式复制工序。请求里只有 planId 和 styleId。 */
  applyStyle: async (planId: string, styleId: string) => {
    const result = await apiPost<{ count: number; styleId: string; source: string; processes: ProcessRecord[] }>(
      endpoints.processes,
      { planId, styleId },
    );
    return {
      message: result.message,
      count: result.count,
      styleId: result.styleId,
      source: result.source,
      processes: requireList<ProcessRecord>(result, 'processes').map(normalizeProcess),
    };
  },

  update: async (id: string, input: Partial<ProcessStep>) => {
    const result = await apiPut(endpoints.process(id), writeStep(input));
    return result.message;
  },

  remove: async (id: string) => {
    const result = await apiDelete(endpoints.process(id));
    return result.message;
  },
};
