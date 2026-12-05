import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dashboardSummaryQuerySchema = z.object({
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'referenceDate deve estar no formato YYYY-MM-DD')
    .optional(),
});

export const dashboardEvolutionQuerySchema = z.object({
  period: z.enum(['30d', '3m', '6m', '12m', 'current_year', 'all']).default('6m'),
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'referenceDate deve estar no formato YYYY-MM-DD')
    .optional(),
});

export const dashboardEventsQuerySchema = z.object({
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'referenceDate deve estar no formato YYYY-MM-DD')
    .optional(),
  days: z.coerce.number().int().min(1).max(90).default(30),
});
