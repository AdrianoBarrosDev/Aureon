import { randomUUID } from 'node:crypto';
import { AppError } from '../../../core/errors/app-error.js';
import {
  parseNullableDateOnly,
  parseTimestamp,
  prisma,
  runTransaction,
  toIsoString,
  toNullableDateOnlyString,
  type DbClient,
} from '../../../database/prisma.js';
import { jsonExportSchema, type JsonExportPayload } from '../schemas/import-export.schema.js';
import type { JsonImportResult } from '../types/index.js';

interface IdMaps {
  categories: Map<string, string>;
  creditCards: Map<string, string>;
  creditCardInvoices: Map<string, string>;
  recurringRules: Map<string, string>;
  incomes: Map<string, string>;
  expenses: Map<string, string>;
  cashTransactions: Map<string, string>;
  assets: Map<string, string>;
  assetPrices: Map<string, string>;
  investmentTransactions: Map<string, string>;
  investmentPositions: Map<string, string>;
  dividends: Map<string, string>;
  fixedIncomeInvestments: Map<string, string>;
  patrimonialSnapshots: Map<string, string>;
  installmentGroups: Map<string, string>;
}

function createUuidMap(items: ReadonlyArray<{ id: string }>): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    if (!map.has(item.id)) {
      map.set(item.id, randomUUID());
    }
  }
  return map;
}

function getOrCreateUuid(map: Map<string, string>, oldId: string): string {
  const existing = map.get(oldId);
  if (existing) {
    return existing;
  }
  const created = randomUUID();
  map.set(oldId, created);
  return created;
}

function requireMappedId(map: Map<string, string>, oldId: string, context: string): string {
  const mapped = map.get(oldId);
  if (!mapped) {
    throw AppError.badRequest(
      `Referência inválida no JSON importado (${context}: '${oldId}' não encontrado).`,
      'INVALID_IMPORT_REFERENCE',
    );
  }
  return mapped;
}

function resolveOptionalMappedId(
  map: Map<string, string>,
  oldId: string | null | undefined,
  context: string,
): string | null {
  if (!oldId) {
    return null;
  }
  return requireMappedId(map, oldId, context);
}

function resolveCashReferenceId(
  referenceType: string | null | undefined,
  referenceId: string | null | undefined,
  maps: IdMaps,
): string | null {
  if (!referenceId) {
    return null;
  }

  switch (referenceType) {
    case 'income':
      return maps.incomes.get(referenceId) ?? referenceId;
    case 'expense':
      return maps.expenses.get(referenceId) ?? maps.creditCardInvoices.get(referenceId) ?? referenceId;
    case 'investment':
      return (
        maps.investmentTransactions.get(referenceId) ??
        maps.fixedIncomeInvestments.get(referenceId) ??
        referenceId
      );
    case 'dividend':
      return maps.dividends.get(referenceId) ?? referenceId;
    default:
      return referenceId;
  }
}

async function ensureFallbackCategory(
  tx: DbClient,
  userId: string,
  fallbackKey: 'income_other' | 'expense_other',
): Promise<void> {
  const existing = await tx.financialCategory.findFirst({
    where: { user_id: userId, fallback_key: fallbackKey },
    select: { id: true },
  });

  if (existing) {
    return;
  }

  const categoryType = fallbackKey === 'income_other' ? 'income' : 'expense';
  const defaultName = fallbackKey === 'income_other' ? 'Outras Receitas' : 'Outras Despesas';

  const sameName = await tx.financialCategory.findFirst({
    where: {
      user_id: userId,
      category_type: categoryType,
      name: { equals: defaultName, mode: 'insensitive' },
    },
    select: { id: true },
  });

  if (sameName) {
    await tx.financialCategory.update({
      where: { id: sameName.id },
      data: { is_default: 1, fallback_key: fallbackKey },
    });
    return;
  }

  await tx.financialCategory.create({
    data: {
      id: randomUUID(),
      user_id: userId,
      name: defaultName,
      category_type: categoryType,
      color: '#6B7280',
      is_default: 1,
      fallback_key: fallbackKey,
    },
  });
}

export class JsonPortabilityService {
  constructor(private readonly db: DbClient = prisma) {}

  async exportForUser(userId: string): Promise<JsonExportPayload> {
    const [
      categories,
      creditCards,
      creditCardInvoices,
      recurringRules,
      recurringExclusions,
      incomes,
      expenses,
      cashTransactions,
      assets,
      assetPrices,
      investmentTransactions,
      investmentPositions,
      dividends,
      fixedIncomeInvestments,
      patrimonialSnapshots,
      userSettingsRows,
    ] = await Promise.all([
      this.db.financialCategory.findMany({
        where: { user_id: userId },
        orderBy: { created_at: 'asc' },
      }),
      this.db.creditCard.findMany({
        where: { user_id: userId },
        orderBy: { created_at: 'asc' },
      }),
      this.db.creditCardInvoice.findMany({
        where: { user_id: userId },
        orderBy: [{ competence_month: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.recurringRule.findMany({
        where: { user_id: userId },
        orderBy: { created_at: 'asc' },
      }),
      this.db.recurringExclusion.findMany({
        where: { rule: { user_id: userId } },
        orderBy: { occurrence_month: 'asc' },
      }),
      this.db.income.findMany({
        where: { user_id: userId },
        orderBy: [{ received_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.expense.findMany({
        where: { user_id: userId },
        orderBy: [{ expense_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.cashTransaction.findMany({
        where: { user_id: userId },
        orderBy: [{ transaction_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.asset.findMany({
        where: { user_id: userId },
        orderBy: { ticker: 'asc' },
      }),
      this.db.assetPrice.findMany({
        where: { asset: { user_id: userId } },
        orderBy: [{ reference_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.investmentTransaction.findMany({
        where: { user_id: userId },
        orderBy: [{ transaction_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.investmentPosition.findMany({
        where: { user_id: userId },
        orderBy: { asset_id: 'asc' },
      }),
      this.db.dividend.findMany({
        where: { user_id: userId },
        orderBy: [{ payment_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.fixedIncomeInvestment.findMany({
        where: { user_id: userId },
        orderBy: [{ application_date: 'asc' }, { created_at: 'asc' }],
      }),
      this.db.patrimonialSnapshot.findMany({
        where: { user_id: userId },
        orderBy: { reference_date: 'asc' },
      }),
      this.db.userSetting.findMany({
        where: { user_id: userId },
        orderBy: { key: 'asc' },
        select: { key: true, value: true },
      }),
    ]);

    const userSettings: Record<string, string> = {};
    for (const row of userSettingsRows) {
      userSettings[row.key] = row.value;
    }

    return jsonExportSchema.parse({
      version: '2.0',
      exportDate: new Date().toISOString(),
      appVersion: '3.0',
      data: {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          category_type: c.category_type,
          color: c.color,
          is_default: c.is_default,
          fallback_key: c.fallback_key,
          created_at: toIsoString(c.created_at),
        })),
        creditCards: creditCards.map((c) => ({
          id: c.id,
          name: c.name,
          brand: c.brand,
          last_four: c.last_four,
          limit_cents: c.limit_cents,
          initial_balance_cents: c.initial_balance_cents,
          closing_day: c.closing_day,
          due_day: c.due_day,
          recharge_day: c.recharge_day,
          color: c.color,
          created_at: toIsoString(c.created_at),
          updated_at: toIsoString(c.updated_at),
        })),
        creditCardInvoices: creditCardInvoices.map((inv) => ({
          id: inv.id,
          credit_card_id: inv.credit_card_id,
          competence_month: inv.competence_month,
          closing_date: inv.closing_date,
          due_date: inv.due_date,
          status: inv.status,
          paid_at: toNullableDateOnlyString(inv.paid_at),
          paid_amount_cents: inv.paid_amount_cents,
          created_at: toIsoString(inv.created_at),
          updated_at: toIsoString(inv.updated_at),
        })),
        recurringRules: recurringRules.map((r) => ({
          id: r.id,
          kind: r.kind,
          description: r.description,
          amount_cents: r.amount_cents,
          category_id: r.category_id,
          notes: r.notes,
          frequency: r.frequency,
          day_of_month: r.day_of_month,
          start_date: r.start_date,
          end_date: r.end_date,
          is_active: r.is_active,
          credit_card_id: r.credit_card_id,
          created_at: toIsoString(r.created_at),
          updated_at: toIsoString(r.updated_at),
        })),
        recurringExclusions: recurringExclusions.map((e) => ({
          rule_id: e.rule_id,
          occurrence_month: e.occurrence_month,
        })),
        incomes: incomes.map((i) => ({
          id: i.id,
          category_id: i.category_id,
          description: i.description,
          amount_cents: i.amount_cents,
          received_date: i.received_date,
          recurrence: i.recurrence ?? 'none',
          recurrence_rule_id: i.recurrence_rule_id,
          occurrence_month: i.occurrence_month,
          credit_card_id: i.credit_card_id,
          notes: i.notes,
          created_at: toIsoString(i.created_at),
          updated_at: toIsoString(i.updated_at),
        })),
        expenses: expenses.map((e) => ({
          id: e.id,
          category_id: e.category_id,
          description: e.description,
          amount_cents: e.amount_cents,
          expense_date: e.expense_date,
          due_date: e.due_date,
          payment_status: e.payment_status,
          recurrence: e.recurrence ?? 'none',
          recurrence_rule_id: e.recurrence_rule_id,
          occurrence_month: e.occurrence_month,
          credit_card_id: e.credit_card_id,
          invoice_month: e.invoice_month,
          installment_group_id: e.installment_group_id,
          installment_number: e.installment_number,
          installment_total: e.installment_total,
          notes: e.notes,
          created_at: toIsoString(e.created_at),
          updated_at: toIsoString(e.updated_at),
        })),
        cashTransactions: cashTransactions.map((t) => ({
          id: t.id,
          transaction_type: t.transaction_type,
          amount_cents: t.amount_cents,
          transaction_date: t.transaction_date,
          description: t.description,
          reference_type: t.reference_type,
          reference_id: t.reference_id,
          created_at: toIsoString(t.created_at),
        })),
        assets: assets.map((a) => ({
          id: a.id,
          ticker: a.ticker,
          name: a.name,
          asset_type: a.asset_type,
          description: a.description,
          created_at: toIsoString(a.created_at),
          updated_at: toIsoString(a.updated_at),
        })),
        assetPrices: assetPrices.map((p) => ({
          id: p.id,
          asset_id: p.asset_id,
          price_cents: p.price_cents,
          reference_date: p.reference_date,
          source: p.source,
          created_at: toIsoString(p.created_at),
        })),
        investmentTransactions: investmentTransactions.map((t) => ({
          id: t.id,
          asset_id: t.asset_id,
          transaction_type: t.transaction_type,
          quantity: t.quantity,
          unit_price_cents: t.unit_price_cents,
          fees_cents: t.fees_cents,
          transaction_date: t.transaction_date,
          notes: t.notes,
          created_at: toIsoString(t.created_at),
          updated_at: toIsoString(t.updated_at),
        })),
        investmentPositions: investmentPositions.map((p) => ({
          id: p.id,
          asset_id: p.asset_id,
          quantity: p.quantity,
          average_price_cents: p.average_price_cents,
          total_cost_cents: p.total_cost_cents,
          realized_pnl_cents: p.realized_pnl_cents,
          updated_at: toIsoString(p.updated_at),
        })),
        dividends: dividends.map((d) => ({
          id: d.id,
          asset_id: d.asset_id,
          event_type: d.event_type,
          amount_per_unit_cents: d.amount_per_unit_cents,
          quantity_reference: d.quantity_reference,
          total_amount_cents: d.total_amount_cents,
          announcement_date: d.announcement_date,
          com_date: d.com_date,
          ex_date: d.ex_date,
          payment_date: d.payment_date,
          payment_status: d.payment_status,
          notes: d.notes,
          created_at: toIsoString(d.created_at),
          updated_at: toIsoString(d.updated_at),
        })),
        fixedIncomeInvestments: fixedIncomeInvestments.map((f) => ({
          id: f.id,
          name: f.name,
          institution: f.institution,
          product_type: f.product_type,
          indexer: f.indexer,
          rate_value: f.rate_value,
          principal_cents: f.principal_cents,
          application_date: f.application_date,
          maturity_date: f.maturity_date,
          notes: f.notes,
          status: f.status,
          created_at: toIsoString(f.created_at),
          updated_at: toIsoString(f.updated_at),
        })),
        patrimonialSnapshots: patrimonialSnapshots.map((s) => ({
          id: s.id,
          reference_date: s.reference_date,
          cash_balance_cents: s.cash_balance_cents,
          investment_value_cents: s.investment_value_cents,
          total_patrimony_cents: s.total_patrimony_cents,
          total_invested_cents: s.total_invested_cents,
          unrealized_pnl_cents: s.unrealized_pnl_cents,
          created_at: toIsoString(s.created_at),
          updated_at: toIsoString(s.updated_at),
        })),
        userSettings,
        settings: {},
      },
    });
  }

  async importForUser(userId: string, rawPayload: unknown): Promise<JsonImportResult> {
    // Validate entire payload structure before any database modification
    const payload = jsonExportSchema.parse(rawPayload);
    const { data } = payload;

    const maps: IdMaps = {
      categories: createUuidMap(data.categories),
      creditCards: createUuidMap(data.creditCards),
      creditCardInvoices: createUuidMap(data.creditCardInvoices),
      recurringRules: createUuidMap(data.recurringRules),
      incomes: createUuidMap(data.incomes),
      expenses: createUuidMap(data.expenses),
      cashTransactions: createUuidMap(data.cashTransactions),
      assets: createUuidMap(data.assets),
      assetPrices: createUuidMap(data.assetPrices),
      investmentTransactions: createUuidMap(data.investmentTransactions),
      investmentPositions: createUuidMap(data.investmentPositions),
      dividends: createUuidMap(data.dividends),
      fixedIncomeInvestments: createUuidMap(data.fixedIncomeInvestments),
      patrimonialSnapshots: createUuidMap(data.patrimonialSnapshots),
      installmentGroups: new Map<string, string>(),
    };

    // Pre-validate all internal foreign key references before mutating user's data
    for (const invoice of data.creditCardInvoices) {
      requireMappedId(maps.creditCards, invoice.credit_card_id, 'creditCardInvoices.credit_card_id');
    }
    for (const rule of data.recurringRules) {
      requireMappedId(maps.categories, rule.category_id, 'recurringRules.category_id');
      resolveOptionalMappedId(maps.creditCards, rule.credit_card_id, 'recurringRules.credit_card_id');
    }
    for (const exclusion of data.recurringExclusions) {
      requireMappedId(maps.recurringRules, exclusion.rule_id, 'recurringExclusions.rule_id');
    }
    for (const income of data.incomes) {
      requireMappedId(maps.categories, income.category_id, 'incomes.category_id');
      resolveOptionalMappedId(
        maps.recurringRules,
        income.recurrence_rule_id,
        'incomes.recurrence_rule_id',
      );
      resolveOptionalMappedId(maps.creditCards, income.credit_card_id, 'incomes.credit_card_id');
    }
    for (const expense of data.expenses) {
      requireMappedId(maps.categories, expense.category_id, 'expenses.category_id');
      resolveOptionalMappedId(
        maps.recurringRules,
        expense.recurrence_rule_id,
        'expenses.recurrence_rule_id',
      );
      resolveOptionalMappedId(maps.creditCards, expense.credit_card_id, 'expenses.credit_card_id');
    }
    for (const price of data.assetPrices) {
      requireMappedId(maps.assets, price.asset_id, 'assetPrices.asset_id');
    }
    for (const tx of data.investmentTransactions) {
      requireMappedId(maps.assets, tx.asset_id, 'investmentTransactions.asset_id');
    }
    for (const pos of data.investmentPositions) {
      requireMappedId(maps.assets, pos.asset_id, 'investmentPositions.asset_id');
    }
    for (const div of data.dividends) {
      requireMappedId(maps.assets, div.asset_id, 'dividends.asset_id');
    }

    const mergedUserSettings: Record<string, string> = { ...data.userSettings };
    for (const legacyKey of ['app_currency', 'cdi_annual_rate']) {
      if (!(legacyKey in mergedUserSettings) && typeof data.settings[legacyKey] === 'string') {
        mergedUserSettings[legacyKey] = data.settings[legacyKey] as string;
      }
    }

    await runTransaction(async (tx) => {
      // Clear only the authenticated user's data in reverse referential-integrity order
      await tx.dividend.deleteMany({ where: { user_id: userId } });
      await tx.investmentPosition.deleteMany({ where: { user_id: userId } });
      await tx.investmentTransaction.deleteMany({ where: { user_id: userId } });
      await tx.assetPrice.deleteMany({ where: { asset: { user_id: userId } } });
      await tx.asset.deleteMany({ where: { user_id: userId } });
      await tx.cashTransaction.deleteMany({ where: { user_id: userId } });
      await tx.expense.deleteMany({ where: { user_id: userId } });
      await tx.income.deleteMany({ where: { user_id: userId } });
      await tx.recurringExclusion.deleteMany({ where: { rule: { user_id: userId } } });
      await tx.recurringRule.deleteMany({ where: { user_id: userId } });
      await tx.creditCardInvoice.deleteMany({ where: { user_id: userId } });
      await tx.creditCard.deleteMany({ where: { user_id: userId } });
      await tx.financialCategory.deleteMany({ where: { user_id: userId } });
      await tx.fixedIncomeInvestment.deleteMany({ where: { user_id: userId } });
      await tx.patrimonialSnapshot.deleteMany({ where: { user_id: userId } });
      await tx.userSetting.deleteMany({ where: { user_id: userId } });

      // Insert in referential-integrity order with remapped UUIDs and user_id
      const claimedFallbacks = new Set<'income_other' | 'expense_other'>();
      if (data.categories.length > 0) {
        await tx.financialCategory.createMany({
          data: data.categories.map((item) => {
            let fallbackKey = item.fallback_key ?? null;
            if (!fallbackKey) {
              if (item.id === 'cat_inc_other' && item.category_type === 'income') {
                fallbackKey = 'income_other';
              } else if (item.id === 'cat_exp_other' && item.category_type === 'expense') {
                fallbackKey = 'expense_other';
              }
            }
            if (fallbackKey && claimedFallbacks.has(fallbackKey)) {
              fallbackKey = null;
            } else if (fallbackKey) {
              claimedFallbacks.add(fallbackKey);
            }

            return {
              id: requireMappedId(maps.categories, item.id, 'categories.id'),
              user_id: userId,
              name: item.name,
              category_type: item.category_type,
              color: item.color ?? null,
              is_default: fallbackKey ? 1 : item.is_default,
              fallback_key: fallbackKey,
              created_at: parseTimestamp(item.created_at),
            };
          }),
        });
      }

      await ensureFallbackCategory(tx, userId, 'income_other');
      await ensureFallbackCategory(tx, userId, 'expense_other');

      if (data.creditCards.length > 0) {
        await tx.creditCard.createMany({
          data: data.creditCards.map((item) => ({
            id: requireMappedId(maps.creditCards, item.id, 'creditCards.id'),
            user_id: userId,
            name: item.name,
            brand: item.brand,
            last_four: item.last_four,
            limit_cents: item.limit_cents,
            initial_balance_cents: item.initial_balance_cents,
            closing_day: item.closing_day ?? null,
            due_day: item.due_day ?? null,
            recharge_day: item.recharge_day ?? null,
            color: item.color ?? '#133C2E',
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.creditCardInvoices.length > 0) {
        await tx.creditCardInvoice.createMany({
          data: data.creditCardInvoices.map((item) => ({
            id: requireMappedId(maps.creditCardInvoices, item.id, 'creditCardInvoices.id'),
            user_id: userId,
            credit_card_id: requireMappedId(
              maps.creditCards,
              item.credit_card_id,
              'creditCardInvoices.credit_card_id',
            ),
            competence_month: item.competence_month,
            closing_date: item.closing_date,
            due_date: item.due_date,
            status: item.status,
            paid_at: parseNullableDateOnly(item.paid_at),
            paid_amount_cents: item.paid_amount_cents ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.recurringRules.length > 0) {
        await tx.recurringRule.createMany({
          data: data.recurringRules.map((item) => ({
            id: requireMappedId(maps.recurringRules, item.id, 'recurringRules.id'),
            user_id: userId,
            kind: item.kind,
            description: item.description,
            amount_cents: item.amount_cents,
            category_id: requireMappedId(
              maps.categories,
              item.category_id,
              'recurringRules.category_id',
            ),
            notes: item.notes ?? null,
            frequency: item.frequency,
            day_of_month: item.day_of_month,
            start_date: item.start_date,
            end_date: item.end_date ?? null,
            is_active: item.is_active,
            credit_card_id: resolveOptionalMappedId(
              maps.creditCards,
              item.credit_card_id,
              'recurringRules.credit_card_id',
            ),
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.recurringExclusions.length > 0) {
        await tx.recurringExclusion.createMany({
          data: data.recurringExclusions.map((item) => ({
            rule_id: requireMappedId(
              maps.recurringRules,
              item.rule_id,
              'recurringExclusions.rule_id',
            ),
            occurrence_month: item.occurrence_month,
          })),
          skipDuplicates: true,
        });
      }

      if (data.incomes.length > 0) {
        await tx.income.createMany({
          data: data.incomes.map((item) => ({
            id: requireMappedId(maps.incomes, item.id, 'incomes.id'),
            user_id: userId,
            category_id: requireMappedId(maps.categories, item.category_id, 'incomes.category_id'),
            description: item.description,
            amount_cents: item.amount_cents,
            received_date: item.received_date,
            recurrence: item.recurrence ?? 'none',
            recurrence_rule_id: resolveOptionalMappedId(
              maps.recurringRules,
              item.recurrence_rule_id,
              'incomes.recurrence_rule_id',
            ),
            occurrence_month: item.occurrence_month ?? null,
            credit_card_id: resolveOptionalMappedId(
              maps.creditCards,
              item.credit_card_id,
              'incomes.credit_card_id',
            ),
            notes: item.notes ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.expenses.length > 0) {
        await tx.expense.createMany({
          data: data.expenses.map((item) => ({
            id: requireMappedId(maps.expenses, item.id, 'expenses.id'),
            user_id: userId,
            category_id: requireMappedId(
              maps.categories,
              item.category_id,
              'expenses.category_id',
            ),
            description: item.description,
            amount_cents: item.amount_cents,
            expense_date: item.expense_date,
            due_date: item.due_date ?? null,
            payment_status: item.payment_status,
            recurrence: item.recurrence ?? 'none',
            recurrence_rule_id: resolveOptionalMappedId(
              maps.recurringRules,
              item.recurrence_rule_id,
              'expenses.recurrence_rule_id',
            ),
            occurrence_month: item.occurrence_month ?? null,
            credit_card_id: resolveOptionalMappedId(
              maps.creditCards,
              item.credit_card_id,
              'expenses.credit_card_id',
            ),
            invoice_month: item.invoice_month ?? null,
            installment_group_id: item.installment_group_id
              ? getOrCreateUuid(maps.installmentGroups, item.installment_group_id)
              : null,
            installment_number: item.installment_number ?? null,
            installment_total: item.installment_total ?? null,
            notes: item.notes ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.cashTransactions.length > 0) {
        await tx.cashTransaction.createMany({
          data: data.cashTransactions.map((item) => ({
            id: requireMappedId(maps.cashTransactions, item.id, 'cashTransactions.id'),
            user_id: userId,
            transaction_type: item.transaction_type,
            amount_cents: item.amount_cents,
            transaction_date: item.transaction_date,
            description: item.description,
            reference_type: item.reference_type ?? null,
            reference_id: resolveCashReferenceId(item.reference_type, item.reference_id, maps),
            created_at: parseTimestamp(item.created_at),
          })),
        });
      }

      if (data.assets.length > 0) {
        await tx.asset.createMany({
          data: data.assets.map((item) => ({
            id: requireMappedId(maps.assets, item.id, 'assets.id'),
            user_id: userId,
            ticker: item.ticker,
            name: item.name,
            asset_type: item.asset_type,
            description: item.description ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.assetPrices.length > 0) {
        await tx.assetPrice.createMany({
          data: data.assetPrices.map((item) => ({
            id: requireMappedId(maps.assetPrices, item.id, 'assetPrices.id'),
            asset_id: requireMappedId(maps.assets, item.asset_id, 'assetPrices.asset_id'),
            price_cents: item.price_cents,
            reference_date: item.reference_date,
            source: item.source,
            created_at: parseTimestamp(item.created_at),
          })),
        });
      }

      if (data.investmentTransactions.length > 0) {
        await tx.investmentTransaction.createMany({
          data: data.investmentTransactions.map((item) => ({
            id: requireMappedId(
              maps.investmentTransactions,
              item.id,
              'investmentTransactions.id',
            ),
            user_id: userId,
            asset_id: requireMappedId(
              maps.assets,
              item.asset_id,
              'investmentTransactions.asset_id',
            ),
            transaction_type: item.transaction_type,
            quantity: item.quantity,
            unit_price_cents: item.unit_price_cents,
            fees_cents: item.fees_cents,
            transaction_date: item.transaction_date,
            notes: item.notes ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.investmentPositions.length > 0) {
        await tx.investmentPosition.createMany({
          data: data.investmentPositions.map((item) => ({
            id: requireMappedId(maps.investmentPositions, item.id, 'investmentPositions.id'),
            user_id: userId,
            asset_id: requireMappedId(maps.assets, item.asset_id, 'investmentPositions.asset_id'),
            quantity: item.quantity,
            average_price_cents: item.average_price_cents,
            total_cost_cents: item.total_cost_cents,
            realized_pnl_cents: item.realized_pnl_cents,
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.dividends.length > 0) {
        await tx.dividend.createMany({
          data: data.dividends.map((item) => ({
            id: requireMappedId(maps.dividends, item.id, 'dividends.id'),
            user_id: userId,
            asset_id: requireMappedId(maps.assets, item.asset_id, 'dividends.asset_id'),
            event_type: item.event_type,
            amount_per_unit_cents: item.amount_per_unit_cents,
            quantity_reference: item.quantity_reference,
            total_amount_cents: item.total_amount_cents,
            announcement_date: item.announcement_date ?? null,
            com_date: item.com_date,
            ex_date: item.ex_date ?? null,
            payment_date: item.payment_date,
            payment_status: item.payment_status,
            notes: item.notes ?? null,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.fixedIncomeInvestments.length > 0) {
        await tx.fixedIncomeInvestment.createMany({
          data: data.fixedIncomeInvestments.map((item) => ({
            id: requireMappedId(
              maps.fixedIncomeInvestments,
              item.id,
              'fixedIncomeInvestments.id',
            ),
            user_id: userId,
            name: item.name,
            institution: item.institution ?? null,
            product_type: item.product_type,
            indexer: item.indexer,
            rate_value: item.rate_value,
            principal_cents: item.principal_cents,
            application_date: item.application_date,
            maturity_date: item.maturity_date ?? null,
            notes: item.notes ?? null,
            status: item.status,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      if (data.patrimonialSnapshots.length > 0) {
        await tx.patrimonialSnapshot.createMany({
          data: data.patrimonialSnapshots.map((item) => ({
            id: requireMappedId(maps.patrimonialSnapshots, item.id, 'patrimonialSnapshots.id'),
            user_id: userId,
            reference_date: item.reference_date,
            cash_balance_cents: item.cash_balance_cents,
            investment_value_cents: item.investment_value_cents,
            total_patrimony_cents: item.total_patrimony_cents,
            total_invested_cents: item.total_invested_cents,
            unrealized_pnl_cents: item.unrealized_pnl_cents,
            created_at: parseTimestamp(item.created_at),
            updated_at: parseTimestamp(item.updated_at),
          })),
        });
      }

      const finalSettings: Record<string, string> = {
        app_currency: 'BRL',
        cdi_annual_rate: '14.15',
        ...mergedUserSettings,
      };
      await tx.userSetting.createMany({
        data: Object.entries(finalSettings).map(([key, value]) => ({
          user_id: userId,
          key,
          value,
        })),
        skipDuplicates: true,
      });
    });

    return {
      imported: {
        categories: data.categories.length,
        creditCards: data.creditCards.length,
        creditCardInvoices: data.creditCardInvoices.length,
        recurringRules: data.recurringRules.length,
        recurringExclusions: data.recurringExclusions.length,
        incomes: data.incomes.length,
        expenses: data.expenses.length,
        cashTransactions: data.cashTransactions.length,
        assets: data.assets.length,
        assetPrices: data.assetPrices.length,
        investmentTransactions: data.investmentTransactions.length,
        investmentPositions: data.investmentPositions.length,
        dividends: data.dividends.length,
        fixedIncomeInvestments: data.fixedIncomeInvestments.length,
        patrimonialSnapshots: data.patrimonialSnapshots.length,
        userSettings: Object.keys(mergedUserSettings).length,
      },
      importedAt: new Date().toISOString(),
    };
  }
}
