import { randomUUID } from 'node:crypto';
import type { FixedIncomeInvestment as PrismaFixedIncome } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';

export type FixedIncomeProductType = 'cdb' | 'lci_lca' | 'tesouro' | 'other';
export type FixedIncomeIndexer = 'cdi' | 'selic' | 'ipca' | 'prefixado';

export interface FixedIncomeInvestment {
  id: string;
  user_id?: string | null;
  name: string;
  institution: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date: string | null;
  notes: string | null;
  status: 'active' | 'redeemed';
  created_at: string;
  updated_at: string;
}

export interface CreateFixedIncomeDTO {
  id?: string;
  name: string;
  institution?: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date?: string | null;
  notes?: string | null;
}

function mapFixedIncome(row: PrismaFixedIncome): FixedIncomeInvestment {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    institution: row.institution,
    product_type: row.product_type as FixedIncomeProductType,
    indexer: row.indexer as FixedIncomeIndexer,
    rate_value: row.rate_value,
    principal_cents: row.principal_cents,
    application_date: row.application_date,
    maturity_date: row.maturity_date,
    notes: row.notes,
    status: row.status as 'active' | 'redeemed',
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export class FixedIncomeRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(userId: string, tx?: DbClient): Promise<FixedIncomeInvestment[]> {
    const rows = await this.client(tx).fixedIncomeInvestment.findMany({
      where: { user_id: userId },
      orderBy: [{ application_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapFixedIncome);
  }

  async findById(userId: string, id: string, tx?: DbClient): Promise<FixedIncomeInvestment | null> {
    const row = await this.client(tx).fixedIncomeInvestment.findFirst({
      where: { id, user_id: userId },
    });
    return row ? mapFixedIncome(row) : null;
  }

  async create(
    userId: string,
    dto: CreateFixedIncomeDTO,
    tx?: DbClient,
  ): Promise<FixedIncomeInvestment> {
    const created = await this.client(tx).fixedIncomeInvestment.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        name: dto.name,
        institution: dto.institution ?? null,
        product_type: dto.product_type,
        indexer: dto.indexer,
        rate_value: dto.rate_value,
        principal_cents: dto.principal_cents,
        application_date: dto.application_date,
        maturity_date: dto.maturity_date ?? null,
        notes: dto.notes ?? null,
      },
    });
    return mapFixedIncome(created);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).fixedIncomeInvestment.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }

  async getSetting(userId: string, key: string, tx?: DbClient): Promise<string | null> {
    const row = await this.client(tx).userSetting.findUnique({
      where: { user_id_key: { user_id: userId, key } },
      select: { value: true },
    });
    return row?.value ?? null;
  }

  async setSetting(userId: string, key: string, value: string, tx?: DbClient): Promise<void> {
    await this.client(tx).userSetting.upsert({
      where: { user_id_key: { user_id: userId, key } },
      create: { user_id: userId, key, value },
      update: { value },
    });
  }
}
