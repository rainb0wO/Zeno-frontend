import { requireList } from '../domain/apiEnvelope';
import { formatSalaryMonth } from '../domain/salary';
import { apiGet, apiPost } from './http';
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
