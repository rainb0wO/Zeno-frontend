import { requireList } from '../domain/apiEnvelope';
import { formatSalaryMonth } from '../domain/salary';
import { apiGet, apiPost, apiPut } from './http';
import { endpoints } from './endpoints';

export interface PieceWork {
  id: string;
  planId?: string;
  processId?: string;
  employeeId: string;
  quantity: number;
  completedAt?: string;
  remark?: string;
}

export interface PieceWorkInput {
  planId: string;
  processId: string;
  employeeId: string;
  quantity: number;
  completedAt?: string;
  remark?: string;
}

export interface PendingPieceWorkAttribution {
  id: string;
  date: string;
  quantity: number;
  remark?: string;
  employee: { id: string; name: string; employeeId: string };
  employeeId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface PieceWorkAllocation {
  planId: string;
  processId: string;
  quantity: number;
}

export interface PieceWorkAttributionResolution {
  message: string;
  duplicate: boolean;
  pieceWorks: PieceWork[];
}

export interface PieceWorkDetail {
  id: string;
  date: string;
  employee: { id: string; name: string };
  department: { id: string; name: string } | null;
  plan: { id: string; productName: string };
  process: { id: string; name: string };
  quantity: number;
  unitPrice: number;
  amount: number;
}

export type PieceWorkAnomalyType =
  | 'MISSING_DAILY_REPORT'
  | 'PROCESS_REVERSED'
  | 'HIGH_DAILY_OUTPUT'
  | 'HISTORICAL_CHANGE'
  | 'DOWNSTREAM_LOW'
  | 'OVER_TARGET';

export type PieceWorkReviewResult = '属实' | '需更正';
export type PieceWorkAnomalyStatus = 'PENDING' | 'CONFIRMED' | 'NEEDS_CORRECTION';

type VerificationEntity = string | {
  id?: string;
  name?: string;
  productName?: string;
};

export interface PieceWorkVerificationDetails {
  employee?: VerificationEntity;
  employeeId?: string;
  employeeName?: string;
  plan?: VerificationEntity;
  planId?: string;
  planName?: string;
  process?: VerificationEntity;
  processId?: string;
  processName?: string;
  date?: string;
  current?: number | { quantity?: number; date?: string };
  quantity?: number;
  reason?: string;
}

export interface PieceWorkVerificationItem {
  fingerprint: string;
  type: PieceWorkAnomalyType;
  status: PieceWorkAnomalyStatus;
  result?: PieceWorkReviewResult | null;
  details: PieceWorkVerificationDetails;
}

const ANOMALY_TYPE_LABEL: Record<PieceWorkAnomalyType, string> = {
  MISSING_DAILY_REPORT: '应报未报',
  PROCESS_REVERSED: '工序倒挂',
  HIGH_DAILY_OUTPUT: '单日偏高',
  HISTORICAL_CHANGE: '改历史',
  DOWNSTREAM_LOW: '后道明显偏低',
  OVER_TARGET: '累计超过目标 110%',
};

export function pieceWorkAnomalyTypeLabel(type: PieceWorkAnomalyType): string {
  return ANOMALY_TYPE_LABEL[type] || type;
}

export const pieceWorkApi = {
  listPendingAttributions: async () => {
    const result = await apiGet<{ attributions: PendingPieceWorkAttribution[] }>(
      endpoints.pendingPieceWorkAttributions,
      undefined,
      { skipErrorToast: true },
    );
    return requireList<PendingPieceWorkAttribution>(result, 'attributions');
  },

  resolveAttribution: async (id: string, allocations: PieceWorkAllocation[]): Promise<PieceWorkAttributionResolution> => {
    const result = await apiPost<PieceWorkAttributionResolution>(
      endpoints.resolvePieceWorkAttribution(id),
      { allocations },
    );
    if (typeof result.duplicate !== 'boolean') throw new Error('响应缺少 duplicate');
    return {
      message: result.message,
      duplicate: result.duplicate,
      pieceWorks: requireList<PieceWork>(result, 'pieceWorks'),
    };
  },

  list: async (planId: string) => {
    const result = await apiGet<{ pieceWorks: PieceWork[] }>(endpoints.planPieceWorks(planId));
    return requireList<PieceWork>(result, 'pieceWorks');
  },

  create: async (input: PieceWorkInput) => {
    const result = await apiPost<{ pieceWork: PieceWork }>(endpoints.pieceWorks, input);
    if (!result.pieceWork) throw new Error('响应缺少 pieceWork');
    return { message: result.message, pieceWork: result.pieceWork };
  },

  update: async (id: string, input: PieceWorkInput) => {
    const result = await apiPut(endpoints.pieceWork(id), input);
    return result.message;
  },

  listVerification: async (quiet = false) => {
    const result = await apiGet<{ items: PieceWorkVerificationItem[]; note?: string }>(
      endpoints.pieceWorkVerification,
      undefined,
      quiet ? { skipErrorToast: true } : undefined,
    );
    return {
      items: requireList<PieceWorkVerificationItem>(result, 'items'),
      note: result.note,
    };
  },

  reviewVerification: async (fingerprint: string, result: PieceWorkReviewResult) => {
    const response = await apiPost(endpoints.pieceWorkVerificationReview(fingerprint), { result });
    return response.message;
  },

  details: async (query: { month: string; employeeId?: string; planId?: string }) => {
    const result = await apiGet<{
      month: string;
      details: PieceWorkDetail[];
      totalQuantity: number;
      totalAmount: number;
    }>(endpoints.pieceWorkDetails, { ...query, month: formatSalaryMonth(query.month) });
    if (!Array.isArray(result.details)) throw new Error('响应缺少 details');
    return {
      month: result.month,
      details: result.details,
      totalQuantity: result.totalQuantity,
      totalAmount: result.totalAmount,
    };
  },
};
