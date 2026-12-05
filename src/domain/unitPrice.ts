/** 与后端 Process.unitPrice 一致：人民币元，0 到 99999999.99，最多两位小数。 */
export const UNIT_PRICE_MESSAGE = '单价必须是 0 到 99999999.99 之间的金额，最多两位小数';

const UNIT_PRICE_MAX_CENTS = 9_999_999_999;
const UNIT_PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

export interface ParsedUnitPrice {
  /** 发给接口的数字。1.50 会是 1.5。 */
  value: number;
  cents: number;
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function fromCents(cents: number): ParsedUnitPrice | null {
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > UNIT_PRICE_MAX_CENTS) return null;
  const text = `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
  return { cents, value: Number(text) };
}

/** 数字和数字字符串都按后端同一套规则解析。不合法返回 null。 */
export function parseUnitPrice(raw: unknown): ParsedUnitPrice | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    const scaled = raw * 100;
    const cents = Math.round(scaled);
    if (Math.abs(scaled - cents) > 1e-6 || cents > UNIT_PRICE_MAX_CENTS) return null;
    return fromCents(cents);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!UNIT_PRICE_PATTERN.test(trimmed)) return null;
    const [whole, frac = ''] = trimmed.split('.');
    const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
    return fromCents(cents);
  }
  return null;
}

/** 列表里展示两位小数。接口没给单价时按 0。 */
export function formatUnitPrice(raw: unknown): string {
  if (isBlank(raw)) return '0.00';
  const parsed = parseUnitPrice(raw);
  if (!parsed) return '—';
  return `${Math.trunc(parsed.cents / 100)}.${String(parsed.cents % 100).padStart(2, '0')}`;
}

/** 空值合法（创建记 0，更新则保留原价）。填了就必须符合金额规则。 */
export function unitPriceError(value: unknown): string | null {
  if (isBlank(value)) return null;
  return parseUnitPrice(value) ? null : UNIT_PRICE_MESSAGE;
}

/** 新建或插入。没填则不传，后端记 0。 */
export function unitPriceForCreate(entered: unknown): number | undefined {
  if (isBlank(entered)) return undefined;
  return parseUnitPrice(entered)?.value;
}

/**
 * 更新。没填或与原价相同则不传，这样只改名称或说明不会把已保存的单价清掉。
 * 用户改成另一个合法金额时返回要提交的数字。
 */
export function unitPricePatch(previous: unknown, entered: unknown): number | undefined {
  if (isBlank(entered)) return undefined;
  const next = parseUnitPrice(entered);
  if (!next) return undefined;
  const current = parseUnitPrice(previous ?? 0);
  if (current && current.cents === next.cents) return undefined;
  return next.value;
}
