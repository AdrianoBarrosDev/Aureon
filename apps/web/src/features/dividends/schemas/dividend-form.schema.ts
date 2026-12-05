import Decimal from 'decimal.js';
import { z } from 'zod';

export function parseBrlToFractionalCents(raw: string): number {
  const cleaned = raw
    .replace(/R\$\s?/g, '')
    .replace(/\s+/g, '')
    .trim();

  if (!cleaned) return Number.NaN;

  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;

  const num = Number(normalized);
  if (!Number.isFinite(num)) return Number.NaN;

  return new Decimal(num).times(100).toNumber();
}

export function formatCentsToBRL(cents: number): string {
  const value = new Decimal(cents).dividedBy(100).toNumber();
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatCentsToUnitInput(cents: number): string {
  const decimalValue = new Decimal(cents).dividedBy(100);
  const str = decimalValue.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  const [intPart, decPart] = str.split('.');
  if (!decPart) return `${intPart},00`;
  if (decPart.length === 1) return `${intPart},${decPart}0`;
  return `${intPart},${decPart}`;
}

export function formatDateBR(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function calculatePreviewTotalCents(
  amountPerUnitRaw: string,
  quantityRaw: string,
): number | null {
  const unitCents = parseBrlToFractionalCents(amountPerUnitRaw);
  const qty = Number(quantityRaw.replace(',', '.'));
  if (!Number.isFinite(unitCents) || unitCents <= 0 || !Number.isFinite(qty) || qty <= 0) {
    return null;
  }
  const total = new Decimal(unitCents)
    .times(new Decimal(qty))
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return total > 0 ? total : null;
}

const isoDateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (AAAA-MM-DD)');
const optionalIsoDateField = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida (AAAA-MM-DD)')
  .optional();

export const dividendFormSchema = z.object({
  asset_id: z.string().min(1, 'Selecione um ativo'),
  event_type: z.enum(['dividend', 'jcp', 'fii_yield', 'amortization', 'other']),
  amount_per_unit: z
    .string()
    .trim()
    .refine((v) => {
      const cents = parseBrlToFractionalCents(v);
      return Number.isFinite(cents) && cents > 0;
    }, 'Valor por cota/ação deve ser maior que zero'),
  quantity_reference: z
    .string()
    .trim()
    .refine((v) => {
      if (v === '') return true;
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) && n > 0;
    }, 'Quantidade deve ser maior que zero'),
  announcement_date: optionalIsoDateField,
  com_date: isoDateField,
  ex_date: optionalIsoDateField,
  payment_date: isoDateField,
  payment_status: z.enum(['announced', 'pending', 'paid', 'cancelled']),
  notes: z.string().trim().max(500, 'Máximo de 500 caracteres').optional(),
});

export type DividendFormValues = z.infer<typeof dividendFormSchema>;
