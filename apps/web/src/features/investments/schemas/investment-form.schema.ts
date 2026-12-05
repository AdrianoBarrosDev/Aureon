import Decimal from 'decimal.js';
import { z } from 'zod';

export function parseBrlInputToCents(raw: string): number {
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

  return new Decimal(num).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export function formatCentsToBrlInput(cents: number): string {
  return new Decimal(cents).dividedBy(100).toFixed(2).replace('.', ',');
}

export function formatCentsToBRL(cents: number): string {
  const value = new Decimal(cents).dividedBy(100).toNumber();
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export const assetFormSchema = z.object({
  ticker: z
    .string()
    .trim()
    .min(1, 'Ticker é obrigatório')
    .max(20, 'Ticker deve ter no máximo 20 caracteres')
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(1, 'Nome do ativo é obrigatório')
    .max(120, 'Nome deve ter no máximo 120 caracteres'),
  asset_type: z.enum(['stock', 'fii', 'etf', 'bdr', 'fixed_income', 'other']),
  description: z.string().trim().max(500).optional(),
});

export type AssetFormValues = z.infer<typeof assetFormSchema>;

export const transactionFormSchema = z.object({
  asset_id: z.string().min(1, 'Selecione um ativo'),
  transaction_type: z.enum(['buy', 'sell']),
  quantity: z
    .string()
    .trim()
    .refine((v) => {
      const n = Number(v.replace(',', '.'));
      return Number.isFinite(n) && n > 0;
    }, 'Quantidade deve ser maior que zero'),
  unit_price: z
    .string()
    .trim()
    .refine((v) => {
      const cents = parseBrlInputToCents(v);
      return Number.isInteger(cents) && cents > 0;
    }, 'Preço unitário deve ser maior que zero'),
  fees: z
    .string()
    .trim()
    .refine((v) => {
      if (!v) return true;
      const cents = parseBrlInputToCents(v);
      return Number.isInteger(cents) && cents >= 0;
    }, 'Taxas não podem ser negativas'),
  transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (AAAA-MM-DD)'),
  notes: z.string().trim().max(500).optional(),
  record_cash_transaction: z.boolean(),
});

export type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export const updatePriceFormSchema = z.object({
  price: z
    .string()
    .trim()
    .refine((v) => {
      const cents = parseBrlInputToCents(v);
      return Number.isInteger(cents) && cents > 0;
    }, 'Cotação deve ser maior que zero'),
  reference_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (AAAA-MM-DD)'),
});

export type UpdatePriceFormValues = z.infer<typeof updatePriceFormSchema>;
