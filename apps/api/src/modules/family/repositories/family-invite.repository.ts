import { prisma, toIsoString, type DbClient } from '../../../database/prisma.js';
import type {
  FamilyInviteReceivedDTO,
  FamilyInviteSentDTO,
  FamilyInviteStatus,
  FamilyRole,
} from '../types/index.js';

export interface FamilyInviteRow {
  id: string;
  family_id: string;
  invited_user_id: string;
  invited_by_user_id: string | null;
  role: FamilyRole;
  status: FamilyInviteStatus;
  expires_at: Date;
  responded_at: Date | null;
  created_at: Date;
}

interface InviterBasic {
  id: string;
  name: string;
  username: string;
}

export class FamilyInviteRepository {
  private getDb(db?: DbClient): DbClient {
    return db ?? prisma;
  }

  private async resolveInvitersMap(
    inviterIds: Array<string | null>,
    db?: DbClient,
  ): Promise<Map<string, InviterBasic>> {
    const uniqueIds = Array.from(
      new Set(inviterIds.filter((id): id is string => typeof id === 'string' && id.length > 0)),
    );
    if (uniqueIds.length === 0) {
      return new Map();
    }

    const users = await this.getDb(db).user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, name: true, username: true },
    });

    return new Map(users.map((u) => [u.id, u]));
  }

  async findById(inviteId: string, db?: DbClient): Promise<FamilyInviteRow | null> {
    const row = await this.getDb(db).familyInvite.findUnique({
      where: { id: inviteId },
    });
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      family_id: row.family_id,
      invited_user_id: row.invited_user_id,
      invited_by_user_id: row.invited_by_user_id,
      role: row.role as FamilyRole,
      status: row.status as FamilyInviteStatus,
      expires_at: row.expires_at,
      responded_at: row.responded_at,
      created_at: row.created_at,
    };
  }

  async cancelExpiredPendingByFamilyAndUser(
    familyId: string,
    invitedUserId: string,
    now: Date,
    db?: DbClient,
  ): Promise<void> {
    await this.getDb(db).familyInvite.updateMany({
      where: {
        family_id: familyId,
        invited_user_id: invitedUserId,
        status: 'pending',
        expires_at: { lte: now },
      },
      data: {
        status: 'cancelled',
        responded_at: now,
      },
    });
  }

  async findActivePendingByFamilyAndUser(
    familyId: string,
    invitedUserId: string,
    now: Date,
    db?: DbClient,
  ): Promise<FamilyInviteRow | null> {
    const row = await this.getDb(db).familyInvite.findFirst({
      where: {
        family_id: familyId,
        invited_user_id: invitedUserId,
        status: 'pending',
        expires_at: { gt: now },
      },
    });
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      family_id: row.family_id,
      invited_user_id: row.invited_user_id,
      invited_by_user_id: row.invited_by_user_id,
      role: row.role as FamilyRole,
      status: row.status as FamilyInviteStatus,
      expires_at: row.expires_at,
      responded_at: row.responded_at,
      created_at: row.created_at,
    };
  }

  async listPendingSentByFamily(
    familyId: string,
    now: Date,
    db?: DbClient,
  ): Promise<FamilyInviteSentDTO[]> {
    const database = this.getDb(db);
    const rows = await database.familyInvite.findMany({
      where: {
        family_id: familyId,
        status: 'pending',
        expires_at: { gt: now },
      },
      include: {
        invited_user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
          },
        },
      },
      orderBy: [{ created_at: 'desc' }],
    });

    const invitersMap = await this.resolveInvitersMap(
      rows.map((row) => row.invited_by_user_id),
      database,
    );

    return rows.map((row) => ({
      id: row.id,
      family_id: row.family_id,
      role: row.role as FamilyRole,
      status: row.status as FamilyInviteStatus,
      expires_at: toIsoString(row.expires_at),
      created_at: toIsoString(row.created_at),
      invited_user: {
        id: row.invited_user.id,
        name: row.invited_user.name,
        username: row.invited_user.username,
        email: row.invited_user.email,
      },
      invited_by: row.invited_by_user_id ? (invitersMap.get(row.invited_by_user_id) ?? null) : null,
    }));
  }

  async listPendingReceivedByUser(
    userId: string,
    now: Date,
    db?: DbClient,
  ): Promise<FamilyInviteReceivedDTO[]> {
    const database = this.getDb(db);
    const rows = await database.familyInvite.findMany({
      where: {
        invited_user_id: userId,
        status: 'pending',
        expires_at: { gt: now },
      },
      include: {
        family: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ created_at: 'desc' }],
    });

    const invitersMap = await this.resolveInvitersMap(
      rows.map((row) => row.invited_by_user_id),
      database,
    );

    return rows.map((row) => ({
      id: row.id,
      family_id: row.family_id,
      family_name: row.family.name,
      role: row.role as FamilyRole,
      status: row.status as FamilyInviteStatus,
      expires_at: toIsoString(row.expires_at),
      created_at: toIsoString(row.created_at),
      invited_by: row.invited_by_user_id ? (invitersMap.get(row.invited_by_user_id) ?? null) : null,
    }));
  }

  async createInvite(
    params: {
      id: string;
      familyId: string;
      invitedUserId: string;
      invitedByUserId: string;
      role: FamilyRole;
      expiresAt: Date;
    },
    db?: DbClient,
  ): Promise<FamilyInviteSentDTO> {
    const database = this.getDb(db);
    const created = await database.familyInvite.create({
      data: {
        id: params.id,
        family_id: params.familyId,
        invited_user_id: params.invitedUserId,
        invited_by_user_id: params.invitedByUserId,
        role: params.role,
        status: 'pending',
        expires_at: params.expiresAt,
      },
      include: {
        invited_user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
          },
        },
      },
    });

    const invitersMap = await this.resolveInvitersMap([created.invited_by_user_id], database);

    return {
      id: created.id,
      family_id: created.family_id,
      role: created.role as FamilyRole,
      status: created.status as FamilyInviteStatus,
      expires_at: toIsoString(created.expires_at),
      created_at: toIsoString(created.created_at),
      invited_user: {
        id: created.invited_user.id,
        name: created.invited_user.name,
        username: created.invited_user.username,
        email: created.invited_user.email,
      },
      invited_by: created.invited_by_user_id
        ? (invitersMap.get(created.invited_by_user_id) ?? null)
        : null,
    };
  }

  async updateStatus(
    inviteId: string,
    status: Exclude<FamilyInviteStatus, 'pending'>,
    respondedAt: Date,
    db?: DbClient,
  ): Promise<void> {
    await this.getDb(db).familyInvite.update({
      where: { id: inviteId },
      data: {
        status,
        responded_at: respondedAt,
      },
    });
  }

  async cancelPendingInvitesForUser(
    userId: string,
    now: Date,
    excludeInviteId?: string,
    db?: DbClient,
  ): Promise<void> {
    await this.getDb(db).familyInvite.updateMany({
      where: {
        invited_user_id: userId,
        status: 'pending',
        ...(excludeInviteId ? { id: { not: excludeInviteId } } : {}),
      },
      data: {
        status: 'cancelled',
        responded_at: now,
      },
    });
  }
}
