const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function formatSalaryMonth(value: string): string {
  const month = value.trim();
  if (!MONTH.test(month)) {
    throw new Error('月份格式应为 YYYY-MM');
  }
  return month;
}

export function getShanghaiMonth(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) throw new Error('无法获取上海时区月份');
  return `${year}-${month}`;
}
