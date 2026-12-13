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
  | 'MISSING_REPORT'
  | 'PROCESS_INVERSION'
  | 'HIGH_DAILY_QUANTITY'
  | 'HISTORICAL_CHANGE'
  | 'LOW_DOWNSTREAM_QUANTITY'
  | 'OVER_TARGET_110';

export type PieceWorkReviewResult = 'VALID' | 'CORRECTION_REQUIRED';
export type PieceWorkAnomalyStatus = 'PENDING' | PieceWorkReviewResult;

export interface PieceWorkAnomaly {
  id: string;
  pieceWorkId?: string | null;
  type: PieceWorkAnomalyType;
  employeeId: string;
  employeeName: string;
  planId: string;
  planName: string;
  processId: string;
  processName: string;
  quantity: number;
  reason: string;
  status: PieceWorkAnomalyStatus;
}

const ANOMALY_TYPE_LABEL: Record<PieceWorkAnomalyType, string> = {
  MISSING_REPORT: '应报未报',
  PROCESS_INVERSION: '工序倒挂',
  HIGH_DAILY_QUANTITY: '单日偏高',
  HISTORICAL_CHANGE: '改历史',
  LOW_DOWNSTREAM_QUANTITY: '后道明显偏低',
  OVER_TARGET_110: '累计超过目标 110%',
};

export function pieceWorkAnomalyTypeLabel(type: PieceWorkAnomalyType): string {
  return ANOMALY_TYPE_LABEL[type] || type;
}

export const pieceWorkApi = {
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

  listAnomalies: async () => {
    const result = await apiGet<{ anomalies: PieceWorkAnomaly[] }>(endpoints.pieceWorkAnomalies);
    return requireList<PieceWorkAnomaly>(result, 'anomalies');
  },

  reviewAnomaly: async (id: string, result: PieceWorkReviewResult) => {
    const response = await apiPut(endpoints.pieceWorkAnomalyReview(id), { result });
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
