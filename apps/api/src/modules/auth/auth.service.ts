import { randomUUID } from 'node:crypto';
import { AppError } from '../../core/errors/app-error.js';
import { prisma, runTransaction } from '../../database/prisma.js';
import { SettingsRepository } from '../settings/repositories/settings.repository.js';
import { AuthRepository } from './auth.repository.js';
import type {
  AdminCreateUserInput,
  AdminUpdateUserInput,
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateMeInput,
} from './auth.schema.js';
import { getOrCreateJwtSecret, hashPassword, signJwt, verifyPassword } from './crypto.utils.js';
import type {
  AuthenticatedUser,
  AuthSessionResult,
  AuthStatusResult,
  RegistrationMode,
  UserPublic,
  UserRole,
  UserRow,
} from './types/index.js';
import { seedDefaultsForNewUser } from './user-seed.service.js';

function toPublicUser(row: UserRow): UserPublic {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    role: row.role,
    is_active: row.is_active === 1,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export class AuthService {
  constructor(
    private readonly authRepo = new AuthRepository(),
    private readonly settingsRepo = new SettingsRepository(),
  ) {}

  async getRegistrationMode(): Promise<RegistrationMode> {
    const value = await this.settingsRepo.getSystem('registration_mode');
    return value === 'admin_only' ? 'admin_only' : 'open';
  }

  async getStatus(authenticatedUser?: AuthenticatedUser | null): Promise<AuthStatusResult> {
    return {
      authenticated: Boolean(authenticatedUser),
      user: authenticatedUser ?? null,
      registrationMode: await this.getRegistrationMode(),
    };
  }

  async login(input: LoginInput): Promise<AuthSessionResult> {
    const user = await this.authRepo.findByIdentifier(input.identifier);
    if (!user || !verifyPassword(input.password, user.password_hash)) {
      throw AppError.unauthorized('Usuário ou senha inválidos.', 'INVALID_CREDENTIALS');
    }

    if (user.is_active !== 1) {
      throw AppError.forbidden('Esta conta de usuário está desativada.', 'ACCOUNT_DISABLED');
    }

    await this.authRepo.updateLastLogin(user.id);
    const refreshed = (await this.authRepo.findById(user.id)) ?? user;

    const secret = await getOrCreateJwtSecret(prisma);
    const token = signJwt(
      { sub: refreshed.id, tv: refreshed.token_version, role: refreshed.role },
      secret,
    );

    return {
      user: toPublicUser(refreshed),
      token,
    };
  }

  async register(input: RegisterInput): Promise<AuthSessionResult> {
    if ((await this.getRegistrationMode()) !== 'open') {
      throw AppError.forbidden(
        'O auto-cadastro está desabilitado pelo administrador.',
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

    const createdUser = await runTransaction(async (tx) => {
      const existingCount = await this.authRepo.countAll(tx);
      const role: UserRole = existingCount === 0 ? 'admin' : 'member';
      const userId = randomUUID();

      const created = await this.authRepo.create(
        {
          id: userId,
          name: input.name,
          username: input.username,
          email: normalizedEmail,
          passwordHash,
          role,
          isActive: 1,
        },
        tx,
      );

      await seedDefaultsForNewUser(tx, userId);
      return created;
    });

    const secret = await getOrCreateJwtSecret(prisma);
    const token = signJwt(
      { sub: createdUser.id, tv: createdUser.token_version, role: createdUser.role },
      secret,
    );

    return {
      user: toPublicUser(createdUser),
      token,
    };
  }

  async getMe(userId: string): Promise<UserPublic> {
    const user = await this.authRepo.findById(userId);
    if (!user || user.is_active !== 1) {
      throw AppError.unauthorized('Sessão inválida ou usuário desativado.', 'INVALID_SESSION');
    }
    return toPublicUser(user);
  }

  async updateMe(userId: string, input: UpdateMeInput): Promise<UserPublic> {
    const current = await this.authRepo.findById(userId);
    if (!current || current.is_active !== 1) {
      throw AppError.unauthorized('Sessão inválida ou usuário desativado.', 'INVALID_SESSION');
    }

    if (input.email !== undefined && input.email !== null) {
      const owner = await this.authRepo.findByEmail(input.email);
      if (owner && owner.id !== userId) {
        throw AppError.conflict('Este e-mail já está em uso por outra conta.', 'EMAIL_TAKEN');
      }
    }

    const updated = await this.authRepo.updateProfile(userId, {
      name: input.name,
      email: input.email,
    });

    if (!updated) {
      throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    return toPublicUser(updated);
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<AuthSessionResult> {
    const current = await this.authRepo.findById(userId);
    if (!current || current.is_active !== 1) {
      throw AppError.unauthorized('Sessão inválida ou usuário desativado.', 'INVALID_SESSION');
    }

    if (!verifyPassword(input.currentPassword, current.password_hash)) {
      throw AppError.unauthorized('Senha atual inválida.', 'INVALID_PASSWORD');
    }

    const newHash = hashPassword(input.newPassword);
    const updated = await this.authRepo.updatePasswordAndIncrementTokenVersion(userId, newHash);
    if (!updated) {
      throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    const secret = await getOrCreateJwtSecret(prisma);
    const token = signJwt(
      { sub: updated.id, tv: updated.token_version, role: updated.role },
      secret,
    );

    return {
      user: toPublicUser(updated),
      token,
    };
  }

  async listUsers(): Promise<UserPublic[]> {
    const users = await this.authRepo.findAll();
    return users.map(toPublicUser);
  }

  async adminCreateUser(input: AdminCreateUserInput): Promise<UserPublic> {
    if (await this.authRepo.findByUsername(input.username)) {
      throw AppError.conflict('Este nome de usuário já está em uso.', 'USERNAME_TAKEN');
    }

    const normalizedEmail = input.email ?? null;
    if (normalizedEmail && (await this.authRepo.findByEmail(normalizedEmail))) {
      throw AppError.conflict('Este e-mail já está em uso.', 'EMAIL_TAKEN');
    }

    const passwordHash = hashPassword(input.password);
    const createdUser = await runTransaction(async (tx) => {
      const userId = randomUUID();
      const created = await this.authRepo.create(
        {
          id: userId,
          name: input.name,
          username: input.username,
          email: normalizedEmail,
          passwordHash,
          role: input.role,
          isActive: 1,
        },
        tx,
      );

      await seedDefaultsForNewUser(tx, userId);
      return created;
    });

    return toPublicUser(createdUser);
  }

  async adminUpdateUser(
    adminUserId: string,
    targetUserId: string,
    input: AdminUpdateUserInput,
  ): Promise<UserPublic> {
    const target = await this.authRepo.findById(targetUserId);
    if (!target) {
      throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    if (input.email !== undefined && input.email !== null) {
      const owner = await this.authRepo.findByEmail(input.email);
      if (owner && owner.id !== targetUserId) {
        throw AppError.conflict('Este e-mail já está em uso por outra conta.', 'EMAIL_TAKEN');
      }
    }

    if (targetUserId === adminUserId && input.is_active === false) {
      throw AppError.badRequest(
        'Você não pode desativar sua própria conta.',
        'CANNOT_DISABLE_SELF',
      );
    }

    const isDemotingOrDisablingActiveAdmin =
      target.role === 'admin' &&
      target.is_active === 1 &&
      (input.role === 'member' || input.is_active === false);

    if (isDemotingOrDisablingActiveAdmin && (await this.authRepo.countActiveAdmins()) <= 1) {
      throw AppError.badRequest(
        'Não é possível rebaixar ou desativar o último administrador ativo.',
        'LAST_ADMIN_REQUIRED',
      );
    }

    const incrementTokenVersion =
      input.is_active === false ||
      (input.role !== undefined && input.role !== target.role) ||
      input.newPassword !== undefined;

    const updated = await this.authRepo.adminUpdateUser(targetUserId, {
      name: input.name,
      email: input.email,
      role: input.role,
      isActive: input.is_active !== undefined ? (input.is_active ? 1 : 0) : undefined,
      passwordHash: input.newPassword ? hashPassword(input.newPassword) : undefined,
      incrementTokenVersion,
    });

    if (!updated) {
      throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    return toPublicUser(updated);
  }

  async adminDeleteUser(
    adminUserId: string,
    targetUserId: string,
    currentPassword: string,
  ): Promise<void> {
    const admin = await this.authRepo.findById(adminUserId);
    if (!admin || admin.is_active !== 1 || !verifyPassword(currentPassword, admin.password_hash)) {
      throw AppError.unauthorized('Senha atual inválida.', 'INVALID_PASSWORD');
    }

    if (targetUserId === adminUserId) {
      throw AppError.badRequest('Você não pode excluir sua própria conta.', 'CANNOT_DELETE_SELF');
    }

    const target = await this.authRepo.findById(targetUserId);
    if (!target) {
      throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    if (
      target.role === 'admin' &&
      target.is_active === 1 &&
      (await this.authRepo.countActiveAdmins()) <= 1
    ) {
      throw AppError.badRequest(
        'Não é possível excluir o último administrador ativo.',
        'LAST_ADMIN_REQUIRED',
      );
    }

    await runTransaction(async (tx) => {
      const membership = await tx.familyMember.findUnique({
        where: { user_id: targetUserId },
      });

      if (membership) {
        const otherMembers = await tx.familyMember.findMany({
          where: {
            family_id: membership.family_id,
            user_id: { not: targetUserId },
          },
          orderBy: [{ joined_at: 'asc' }, { id: 'asc' }],
        });

        if (otherMembers.length === 0) {
          await tx.family.delete({
            where: { id: membership.family_id },
          });
        } else if (
          membership.role === 'responsible' &&
          !otherMembers.some((member) => member.role === 'responsible')
        ) {
          await tx.familyMember.update({
            where: { id: otherMembers[0]!.id },
            data: { role: 'responsible' },
          });
        }
      }

      await this.authRepo.deleteById(targetUserId, tx);
    });
  }
}
