import { randomUUID } from 'node:crypto';
import type { Dividend as PrismaDividend, Prisma } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { AssetType } from '../../investments/types/index.js';
import type {
  DividendEventType,
  DividendPaymentStatus,
  DividendWithAsset,
} from '../types/index.js';

export interface CreateDividendRepoDTO {
  id?: string;
  asset_id: string;
  event_type: DividendEventType;
  amount_per_unit_cents: number;
  quantity_reference: number;
  total_amount_cents: number;
  announcement_date?: string | null;
  com_date: string;
  ex_date?: string | null;
  payment_date: string;
  payment_status: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendRepoDTO {
  asset_id?: string;
  event_type?: DividendEventType;
  amount_per_unit_cents?: number;
  quantity_reference?: number;
  total_amount_cents?: number;
  announcement_date?: string | null;
  com_date?: string;
  ex_date?: string | null;
  payment_date?: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface DividendFilterOptions {
  assetId?: string;
  eventType?: DividendEventType;
  paymentStatus?: DividendPaymentStatus;
  year?: number;
  startDate?: string;
  endDate?: string;
}

type PrismaDividendWithAsset = PrismaDividend & {
  asset: {
    ticker: string;
    name: string;
    asset_type: string;
  };
};

function mapDividendWithAsset(row: PrismaDividendWithAsset): DividendWithAsset {
  return {
    id: row.id,
    user_id: row.user_id,
    asset_id: row.asset_id,
    event_type: row.event_type as DividendEventType,
    amount_per_unit_cents: row.amount_per_unit_cents,
    quantity_reference: row.quantity_reference,
    total_amount_cents: row.total_amount_cents,
    announcement_date: row.announcement_date,
    com_date: row.com_date,
    ex_date: row.ex_date,
    payment_date: row.payment_date,
    payment_status: row.payment_status as DividendPaymentStatus,
    notes: row.notes,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
    ticker: row.asset.ticker,
    asset_name: row.asset.name,
    asset_type: row.asset.asset_type as AssetType,
  };
}

const INCLUDE_ASSET = {
  asset: {
    select: { ticker: true, name: true, asset_type: true },
  },
} as const;

export class DividendRepository {
  constructor(private readonly db: DbClient = prisma) {}

  private client(tx?: DbClient): DbClient {
    return tx ?? this.db;
  }

  async findAll(
    userId: string,
    filters: DividendFilterOptions = {},
    tx?: DbClient,
  ): Promise<DividendWithAsset[]> {
    const where: Prisma.DividendWhereInput = {
      user_id: userId,
      asset: { user_id: userId },
    };

    if (filters.assetId) {
      where.asset_id = filters.assetId;
    }
    if (filters.eventType) {
      where.event_type = filters.eventType;
    }
    if (filters.paymentStatus) {
      where.payment_status = filters.paymentStatus;
    }

    const paymentDateFilter: Prisma.StringFilter = {};
    if (filters.year) {
      paymentDateFilter.startsWith = String(filters.year);
    }
    if (filters.startDate) {
      paymentDateFilter.gte = filters.startDate;
    }
    if (filters.endDate) {
      paymentDateFilter.lte = filters.endDate;
    }
    if (Object.keys(paymentDateFilter).length > 0) {
      where.payment_date = paymentDateFilter;
    }

    const rows = await this.client(tx).dividend.findMany({
      where,
      include: INCLUDE_ASSET,
      orderBy: [{ payment_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapDividendWithAsset);
  }

  async findById(
    userId: string,
    id: string,
    tx?: DbClient,
  ): Promise<DividendWithAsset | null> {
    const row = await this.client(tx).dividend.findFirst({
      where: { id, user_id: userId, asset: { user_id: userId } },
      include: INCLUDE_ASSET,
    });
    return row ? mapDividendWithAsset(row) : null;
  }

  async findUpcoming(
    userId: string,
    currentDate: string,
    tx?: DbClient,
  ): Promise<DividendWithAsset[]> {
    const rows = await this.client(tx).dividend.findMany({
      where: {
        user_id: userId,
        asset: { user_id: userId },
        payment_status: { in: ['announced', 'pending'] },
        payment_date: { gte: currentDate },
      },
      include: INCLUDE_ASSET,
      orderBy: [{ payment_date: 'asc' }, { created_at: 'asc' }],
    });
    return rows.map(mapDividendWithAsset);
  }

  async findHistory(
    userId: string,
    year?: number,
    tx?: DbClient,
  ): Promise<DividendWithAsset[]> {
    const rows = await this.client(tx).dividend.findMany({
      where: {
        user_id: userId,
        asset: { user_id: userId },
        payment_status: 'paid',
        ...(year ? { payment_date: { startsWith: String(year) } } : {}),
      },
      include: INCLUDE_ASSET,
      orderBy: [{ payment_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapDividendWithAsset);
  }

  async findByAsset(
    userId: string,
    assetId: string,
    tx?: DbClient,
  ): Promise<DividendWithAsset[]> {
    const rows = await this.client(tx).dividend.findMany({
      where: {
        user_id: userId,
        asset_id: assetId,
        asset: { user_id: userId },
      },
      include: INCLUDE_ASSET,
      orderBy: [{ payment_date: 'desc' }, { created_at: 'desc' }],
    });
    return rows.map(mapDividendWithAsset);
  }

  async create(
    userId: string,
    dto: CreateDividendRepoDTO,
    tx?: DbClient,
  ): Promise<DividendWithAsset> {
    const created = await this.client(tx).dividend.create({
      data: {
        id: dto.id ?? randomUUID(),
        user_id: userId,
        asset_id: dto.asset_id,
        event_type: dto.event_type,
        amount_per_unit_cents: dto.amount_per_unit_cents,
        quantity_reference: dto.quantity_reference,
        total_amount_cents: dto.total_amount_cents,
        announcement_date: dto.announcement_date ?? null,
        com_date: dto.com_date,
        ex_date: dto.ex_date ?? null,
        payment_date: dto.payment_date,
        payment_status: dto.payment_status,
        notes: dto.notes ?? null,
      },
      include: INCLUDE_ASSET,
    });
    return mapDividendWithAsset(created);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateDividendRepoDTO,
    tx?: DbClient,
  ): Promise<DividendWithAsset | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const data: Prisma.DividendUncheckedUpdateInput = {};
    if (dto.asset_id !== undefined) data.asset_id = dto.asset_id;
    if (dto.event_type !== undefined) data.event_type = dto.event_type;
    if (dto.amount_per_unit_cents !== undefined) {
      data.amount_per_unit_cents = dto.amount_per_unit_cents;
    }
    if (dto.quantity_reference !== undefined) data.quantity_reference = dto.quantity_reference;
    if (dto.total_amount_cents !== undefined) data.total_amount_cents = dto.total_amount_cents;
    if (dto.announcement_date !== undefined) data.announcement_date = dto.announcement_date;
    if (dto.com_date !== undefined) data.com_date = dto.com_date;
    if (dto.ex_date !== undefined) data.ex_date = dto.ex_date;
    if (dto.payment_date !== undefined) data.payment_date = dto.payment_date;
    if (dto.payment_status !== undefined) data.payment_status = dto.payment_status;
    if (dto.notes !== undefined) data.notes = dto.notes;

    if (Object.keys(data).length === 0) {
      return existing;
    }

    const updated = await database.dividend.update({
      where: { id },
      data,
      include: INCLUDE_ASSET,
    });
    return mapDividendWithAsset(updated);
  }

  async updateStatus(
    userId: string,
    id: string,
    status: DividendPaymentStatus,
    paymentDate?: string,
    tx?: DbClient,
  ): Promise<DividendWithAsset | null> {
    const database = this.client(tx);
    const existing = await this.findById(userId, id, database);
    if (!existing) {
      return null;
    }

    const updated = await database.dividend.update({
      where: { id },
      data: {
        payment_status: status,
        ...(paymentDate ? { payment_date: paymentDate } : {}),
      },
      include: INCLUDE_ASSET,
    });
    return mapDividendWithAsset(updated);
  }

  async delete(userId: string, id: string, tx?: DbClient): Promise<boolean> {
    const result = await this.client(tx).dividend.deleteMany({
      where: { id, user_id: userId },
    });
    return result.count > 0;
  }
}
