import { randomUUID } from 'node:crypto';
import { AppError } from '../../../core/errors/app-error.js';
import { runTransaction } from '../../../database/prisma.js';
import type { AuthenticatedUser } from '../../../types/express.js';
import { AuthRepository } from '../../auth/auth.repository.js';
import { hashPassword, verifyPassword } from '../../auth/crypto.utils.js';
import { seedDefaultsForNewUser } from '../../auth/user-seed.service.js';
import { SettingsRepository } from '../../settings/repositories/settings.repository.js';
import { FamilyInviteRepository } from '../repositories/family-invite.repository.js';
import { FamilyRepository } from '../repositories/family.repository.js';
import type {
  CreateFamilyInput,
  CreateFamilyMemberAccountInput,
  CreateInviteInput,
  RenameFamilyInput,
  UpdateMemberRoleInput,
} from '../schemas/family.schema.js';
import type {
  FamilyInviteReceivedDTO,
  FamilyInviteSentDTO,
  FamilyMemberDTO,
  FamilyStateDTO,
  FamilySummaryDTO,
  LeaveFamilyResultDTO,
} from '../types/index.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class FamilyService {
  constructor(
    private readonly familyRepo = new FamilyRepository(),
    private readonly inviteRepo = new FamilyInviteRepository(),
    private readonly authRepo = new AuthRepository(),
    private readonly settingsRepo = new SettingsRepository(),
  ) {}

  async getMyFamilyState(userId: string): Promise<FamilyStateDTO> {
    const now = new Date();
    const [membership, pendingInvitesReceived] = await Promise.all([
      this.familyRepo.findMembershipByUserId(userId),
      this.inviteRepo.listPendingReceivedByUser(userId, now),
    ]);

    if (!membership) {
      return {
        family: null,
        myRole: null,
        members: [],
        pendingInvitesSent: [],
        pendingInvitesReceived,
      };
    }

    const [rawMembers, pendingInvitesSent] = await Promise.all([
      this.familyRepo.listMembersByFamilyId(membership.family_id),
      membership.role === 'responsible'
        ? this.inviteRepo.listPendingSentByFamily(membership.family_id, now)
        : Promise.resolve<FamilyInviteSentDTO[]>([]),
    ]);

    const members: FamilyMemberDTO[] = rawMembers.map((member) => ({
      ...member,
      email: membership.role === 'responsible' || member.user_id === userId ? member.email : null,
    }));

    return {
      family: membership.family,
      myRole: membership.role,
      members,
      pendingInvitesSent,
      pendingInvitesReceived,
    };
  }

  async createFamily(userId: string, input: CreateFamilyInput): Promise<FamilyStateDTO> {
    const existingMembership = await this.familyRepo.findMembershipByUserId(userId);
    if (existingMembership) {
      throw AppError.conflict(
        'Você já pertence a uma família. Saia da família atual antes de criar outra.',
        'ALREADY_IN_FAMILY',
      );
    }

    const now = new Date();
    await runTransaction(async (tx) => {
      const doubleCheck = await this.familyRepo.findMembershipByUserId(userId, tx);
      if (doubleCheck) {
        throw AppError.conflict('Você já pertence a uma família.', 'ALREADY_IN_FAMILY');
      }

      await this.familyRepo.createFamilyWithResponsible(
        {
          familyId: randomUUID(),
          name: input.name,
          memberId: randomUUID(),
          userId,
        },
        tx,
      );

      await this.inviteRepo.cancelPendingInvitesForUser(userId, now, undefined, tx);
    });

    return this.getMyFamilyState(userId);
  }

  async renameFamily(familyId: string, input: RenameFamilyInput): Promise<FamilySummaryDTO> {
    const existing = await this.familyRepo.findById(familyId);
    if (!existing) {
      throw AppError.notFound('Família não encontrada.', 'FAMILY_NOT_FOUND');
    }

    return this.familyRepo.renameFamily(familyId, input.name);
  }

  async deleteFamily(
    familyId: string,
    actingUserId: string,
    currentPassword: string,
  ): Promise<void> {
    const actingUser = await this.authRepo.findById(actingUserId);
    if (
      !actingUser ||
      actingUser.is_active !== 1 ||
      !verifyPassword(currentPassword, actingUser.password_hash)
    ) {
      throw AppError.unauthorized('Senha atual inválida.', 'INVALID_PASSWORD');
    }

    const deleted = await this.familyRepo.deleteFamily(familyId);
    if (!deleted) {
      throw AppError.notFound('Família não encontrada.', 'FAMILY_NOT_FOUND');
    }
  }

  async leaveFamily(userId: string): Promise<LeaveFamilyResultDTO> {
    const membership = await this.familyRepo.findMembershipByUserId(userId);
    if (!membership) {
      throw AppError.forbidden('Você não pertence a nenhuma família.', 'FAMILY_REQUIRED');
    }

    return runTransaction(async (tx) => {
      const members = await this.familyRepo.listMembersByFamilyId(membership.family_id, tx);
      if (members.length <= 1) {
        await this.familyRepo.deleteFamily(membership.family_id, tx);
        return { left: true, familyDissolved: true };
      }

      if (membership.role === 'responsible') {
        const responsiblesCount = members.filter((member) => member.role === 'responsible').length;
        if (responsiblesCount <= 1) {
          throw AppError.badRequest(
            'Você é o último responsável da família. Promova outro membro antes de sair ou exclua a família.',
            'LAST_RESPONSIBLE_REQUIRED',
          );
        }
      }

      await this.familyRepo.removeMember(membership.family_id, userId, tx);
      return { left: true, familyDissolved: false };
    });
  }

  async listReceivedInvites(userId: string): Promise<FamilyInviteReceivedDTO[]> {
    return this.inviteRepo.listPendingReceivedByUser(userId, new Date());
  }

  async createInvite(
    familyId: string,
    invitedByUserId: string,
    input: CreateInviteInput,
  ): Promise<FamilyInviteSentDTO> {
    const targetUser = await this.authRepo.findByIdentifier(input.identifier);
    if (!targetUser) {
      throw AppError.notFound(
        'Nenhuma conta encontrada com este nome de usuário ou e-mail.',
        'USER_NOT_FOUND',
      );
    }

    if (targetUser.is_active !== 1) {
      throw AppError.badRequest('Não é possível convidar uma conta desativada.', 'USER_INACTIVE');
    }

    if (targetUser.id === invitedByUserId) {
      throw AppError.badRequest(
        'Você não pode enviar um convite para a sua própria conta.',
        'CANNOT_INVITE_SELF',
      );
    }

    const targetMembership = await this.familyRepo.findMembershipByUserId(targetUser.id);
    if (targetMembership) {
      if (targetMembership.family_id === familyId) {
        throw AppError.conflict(
          'Este usuário já faz parte da sua família.',
          'ALREADY_FAMILY_MEMBER',
        );
      }
      throw AppError.conflict(
        'Este usuário já pertence a outra família.',
        'USER_ALREADY_IN_FAMILY',
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

    return runTransaction(async (tx) => {
      await this.inviteRepo.cancelExpiredPendingByFamilyAndUser(familyId, targetUser.id, now, tx);

      const activePending = await this.inviteRepo.findActivePendingByFamilyAndUser(
        familyId,
        targetUser.id,
        now,
        tx,
      );
      if (activePending) {
        throw AppError.conflict(
          'Já existe um convite pendente para este usuário nesta família.',
          'INVITE_ALREADY_PENDING',
        );
      }

      return this.inviteRepo.createInvite(
        {
          id: randomUUID(),
          familyId,
          invitedUserId: targetUser.id,
          invitedByUserId,
          role: input.role,
          expiresAt,
        },
        tx,
      );
    });
  }

  async cancelInvite(familyId: string, inviteId: string): Promise<void> {
    const invite = await this.inviteRepo.findById(inviteId);
    if (!invite || invite.family_id !== familyId) {
      throw AppError.notFound('Convite não encontrado.', 'INVITE_NOT_FOUND');
    }

    if (invite.status !== 'pending') {
      throw AppError.badRequest(
        'Apenas convites pendentes podem ser cancelados.',
        'INVITE_NOT_PENDING',
      );
    }

    await this.inviteRepo.updateStatus(inviteId, 'cancelled', new Date());
  }

  async acceptInvite(userId: string, inviteId: string): Promise<FamilyStateDTO> {
    const invite = await this.inviteRepo.findById(inviteId);
    if (!invite || invite.invited_user_id !== userId) {
      throw AppError.notFound('Convite não encontrado.', 'INVITE_NOT_FOUND');
    }

    if (invite.status !== 'pending') {
      throw AppError.badRequest('Este convite não está mais disponível.', 'INVITE_NOT_PENDING');
    }

    const now = new Date();
    if (invite.expires_at.getTime() <= now.getTime()) {
      await this.inviteRepo.updateStatus(inviteId, 'cancelled', now);
      throw AppError.badRequest('Este convite expirou.', 'INVITE_EXPIRED');
    }

    const existingMembership = await this.familyRepo.findMembershipByUserId(userId);
    if (existingMembership) {
      throw AppError.conflict(
        'Você já pertence a uma família. Saia da família atual antes de aceitar um novo convite.',
        'ALREADY_IN_FAMILY',
      );
    }

    await runTransaction(async (tx) => {
      const doubleCheck = await this.familyRepo.findMembershipByUserId(userId, tx);
      if (doubleCheck) {
        throw AppError.conflict('Você já pertence a uma família.', 'ALREADY_IN_FAMILY');
      }

      await this.inviteRepo.updateStatus(inviteId, 'accepted', now, tx);
      await this.familyRepo.addMember(
        {
          id: randomUUID(),
          familyId: invite.family_id,
          userId,
          role: invite.role,
          addedByUserId: invite.invited_by_user_id,
        },
        tx,
      );
      await this.inviteRepo.cancelPendingInvitesForUser(userId, now, inviteId, tx);
    });

    return this.getMyFamilyState(userId);
  }

  async declineInvite(userId: string, inviteId: string): Promise<void> {
    const invite = await this.inviteRepo.findById(inviteId);
    if (!invite || invite.invited_user_id !== userId) {
      throw AppError.notFound('Convite não encontrado.', 'INVITE_NOT_FOUND');
    }

    if (invite.status !== 'pending') {
      throw AppError.badRequest('Este convite não está mais pendente.', 'INVITE_NOT_PENDING');
    }

    await this.inviteRepo.updateStatus(inviteId, 'declined', new Date());
  }

  async createMemberAccount(
    familyId: string,
    actingUser: AuthenticatedUser,
    input: CreateFamilyMemberAccountInput,
  ): Promise<FamilyMemberDTO> {
    const registrationMode = await this.settingsRepo.getSystem('registration_mode');
    if (registrationMode === 'admin_only' && actingUser.role !== 'admin') {
      throw AppError.forbidden(
        'A criação de novas contas está restrita a administradores do sistema. Você ainda pode convidar contas existentes.',
        'REGISTRATION_DISABLED',
      );
    }

    if (await this.authRepo.findByUsername(input.username)) {
      throw AppError.conflict('Este nome de usuário já está em uso.', 'USERNAME_TAKEN');
    }

    const normalizedEmail = input.email ?? null;
    if (normalizedEmail && (await this.authRepo.findByEmail(normalizedEmail))) {
      throw AppError.conflict('Este e-mail já está em uso.', 'EMAIL_TAKEN');
    }

    const passwordHash = hashPassword(input.password);

    return runTransaction(async (tx) => {
      const userId = randomUUID();
      await this.authRepo.create(
        {
          id: userId,
          name: input.name,
          username: input.username,
          email: normalizedEmail,
          passwordHash,
          role: 'member',
          isActive: 1,
        },
        tx,
      );

      await seedDefaultsForNewUser(tx, userId);

      return this.familyRepo.addMember(
        {
          id: randomUUID(),
          familyId,
          userId,
          role: input.familyRole,
          addedByUserId: actingUser.id,
        },
        tx,
      );
    });
  }

  async updateMemberRole(
    familyId: string,
    targetUserId: string,
    input: UpdateMemberRoleInput,
  ): Promise<FamilyMemberDTO> {
    const member = await this.familyRepo.findMember(familyId, targetUserId);
    if (!member) {
      throw AppError.notFound('Membro não encontrado nesta família.', 'FAMILY_MEMBER_NOT_FOUND');
    }

    if (member.role === input.role) {
      return member;
    }

    if (member.role === 'responsible' && input.role === 'member') {
      const responsiblesCount = await this.familyRepo.countResponsibles(familyId);
      if (responsiblesCount <= 1) {
        throw AppError.badRequest(
          'Não é possível rebaixar o último responsável da família.',
          'LAST_RESPONSIBLE_REQUIRED',
        );
      }
    }

    const updated = await this.familyRepo.updateMemberRole(familyId, targetUserId, input.role);
    if (!updated) {
      throw AppError.notFound('Membro não encontrado nesta família.', 'FAMILY_MEMBER_NOT_FOUND');
    }
    return updated;
  }

  async removeMember(familyId: string, actingUserId: string, targetUserId: string): Promise<void> {
    if (targetUserId === actingUserId) {
      throw AppError.badRequest(
        'Para sair da família, utilize a opção Sair da Família.',
        'CANNOT_REMOVE_SELF',
      );
    }

    const member = await this.familyRepo.findMember(familyId, targetUserId);
    if (!member) {
      throw AppError.notFound('Membro não encontrado nesta família.', 'FAMILY_MEMBER_NOT_FOUND');
    }

    if (member.role === 'responsible') {
      const responsiblesCount = await this.familyRepo.countResponsibles(familyId);
      if (responsiblesCount <= 1) {
        throw AppError.badRequest(
          'Não é possível remover o último responsável da família.',
          'LAST_RESPONSIBLE_REQUIRED',
        );
      }
    }

    await this.familyRepo.removeMember(familyId, targetUserId);
  }
}
