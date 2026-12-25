import type { Family as PrismaFamily, FamilyMember as PrismaFamilyMember } from '@prisma/client';
import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type { FamilyMemberDTO, FamilyRole, FamilySummaryDTO } from '../types/index.js';

function mapFamily(row: PrismaFamily): FamilySummaryDTO {
  return {
    id: row.id,
    name: row.name,
    created_by_user_id: row.created_by_user_id,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

type PrismaMemberWithUser = PrismaFamilyMember & {
  user: {
    id: string;
    name: string;
    username: string;
    email: string | null;
    is_active: number;
  };
};

function mapMember(row: PrismaMemberWithUser): FamilyMemberDTO {
  return {
    id: row.id,
    family_id: row.family_id,
    user_id: row.user_id,
    role: row.role as FamilyRole,
    name: row.user.name,
    username: row.user.username,
    email: row.user.email,
    is_active: row.user.is_active === 1,
    added_by_user_id: row.added_by_user_id,
    joined_at: toIsoString(row.joined_at),
    updated_at: toIsoString(row.updated_at),
  };
}

export interface FamilyMembershipWithFamily {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  added_by_user_id: string | null;
  joined_at: string;
  updated_at: string;
  family: FamilySummaryDTO;
}

export class FamilyRepository {
  private getDb(db?: DbClient): DbClient {
    return db ?? prisma;
  }

  async findById(familyId: string, db?: DbClient): Promise<FamilySummaryDTO | null> {
    const row = await this.getDb(db).family.findUnique({ where: { id: familyId } });
    return row ? mapFamily(row) : null;
  }

  async findMembershipByUserId(
    userId: string,
    db?: DbClient,
  ): Promise<FamilyMembershipWithFamily | null> {
    const row = await this.getDb(db).familyMember.findUnique({
      where: { user_id: userId },
      include: { family: true },
    });
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      family_id: row.family_id,
      user_id: row.user_id,
      role: row.role as FamilyRole,
      added_by_user_id: row.added_by_user_id,
      joined_at: toIsoString(row.joined_at),
      updated_at: toIsoString(row.updated_at),
      family: mapFamily(row.family),
    };
  }

  async listMembersByFamilyId(familyId: string, db?: DbClient): Promise<FamilyMemberDTO[]> {
    const rows = await this.getDb(db).familyMember.findMany({
      where: { family_id: familyId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            is_active: true,
          },
        },
      },
      orderBy: [{ joined_at: 'asc' }, { id: 'asc' }],
    });

    return rows.map(mapMember);
  }

  async findMember(
    familyId: string,
    userId: string,
    db?: DbClient,
  ): Promise<FamilyMemberDTO | null> {
    const row = await this.getDb(db).familyMember.findFirst({
      where: {
        family_id: familyId,
        user_id: userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            is_active: true,
          },
        },
      },
    });

    return row ? mapMember(row) : null;
  }

  async countResponsibles(familyId: string, db?: DbClient): Promise<number> {
    return this.getDb(db).familyMember.count({
      where: {
        family_id: familyId,
        role: 'responsible',
      },
    });
  }

  async createFamilyWithResponsible(
    params: {
      familyId: string;
      name: string;
      memberId: string;
      userId: string;
    },
    db?: DbClient,
  ): Promise<FamilySummaryDTO> {
    const database = this.getDb(db);
    const created = await database.family.create({
      data: {
        id: params.familyId,
        name: params.name,
        created_by_user_id: params.userId,
      },
    });

    await database.familyMember.create({
      data: {
        id: params.memberId,
        family_id: params.familyId,
        user_id: params.userId,
        role: 'responsible',
        added_by_user_id: params.userId,
      },
    });

    return mapFamily(created);
  }

  async renameFamily(familyId: string, name: string, db?: DbClient): Promise<FamilySummaryDTO> {
    const updated = await this.getDb(db).family.update({
      where: { id: familyId },
      data: { name },
    });
    return mapFamily(updated);
  }

  async deleteFamily(familyId: string, db?: DbClient): Promise<boolean> {
    const result = await this.getDb(db).family.deleteMany({
      where: { id: familyId },
    });
    return result.count > 0;
  }

  async addMember(
    params: {
      id: string;
      familyId: string;
      userId: string;
      role: FamilyRole;
      addedByUserId: string | null;
    },
    db?: DbClient,
  ): Promise<FamilyMemberDTO> {
    const created = await this.getDb(db).familyMember.create({
      data: {
        id: params.id,
        family_id: params.familyId,
        user_id: params.userId,
        role: params.role,
        added_by_user_id: params.addedByUserId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            is_active: true,
          },
        },
      },
    });

    return mapMember(created);
  }

  async updateMemberRole(
    familyId: string,
    userId: string,
    role: FamilyRole,
    db?: DbClient,
  ): Promise<FamilyMemberDTO | null> {
    const database = this.getDb(db);
    const existing = await database.familyMember.findFirst({
      where: { family_id: familyId, user_id: userId },
    });
    if (!existing) {
      return null;
    }

    const updated = await database.familyMember.update({
      where: { id: existing.id },
      data: { role },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            is_active: true,
          },
        },
      },
    });

    return mapMember(updated);
  }

  async removeMember(familyId: string, userId: string, db?: DbClient): Promise<boolean> {
    const result = await this.getDb(db).familyMember.deleteMany({
      where: {
        family_id: familyId,
        user_id: userId,
      },
    });
    return result.count > 0;
  }
}
