import { formatSalaryMonth } from '../domain/salary';
import { apiGet, apiPut } from './http';
import { endpoints } from './endpoints';

export interface SalaryReportRow {
  employeeId: string;
  employeeName: string;
  quantity: number;
  piecePay: number;
  performance: number;
  attendanceBonus: number;
  fine: number;
  totalSalary: number;
}

export interface SalaryAdjustment {
  employeeId: string;
  month: string;
  performance?: number;
  attendanceBonus?: number;
  fine?: number;
}

export const salaryApi = {
  report: async (month: string, employeeId?: string) => {
    const result = await apiGet<{ month: string; salaries: SalaryReportRow[] }>(
      endpoints.salaryReport,
      { month: formatSalaryMonth(month), employeeId },
    );
    if (!Array.isArray(result.salaries)) throw new Error('响应缺少 salaries');
    return { month: result.month, salaries: result.salaries };
  },

  saveAdjustment: async (input: SalaryAdjustment) => {
    const payload = { ...input, month: formatSalaryMonth(input.month) };
    if (payload.fine !== undefined && (!Number.isFinite(payload.fine) || payload.fine < 0)) {
      throw new Error('罚款不能为负数');
    }
    const result = await apiPut(endpoints.salaryAdjustments, payload);
    return result.message;
  },
};
