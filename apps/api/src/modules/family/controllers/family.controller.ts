import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  createFamilyMemberAccountSchema,
  createFamilySchema,
  createInviteSchema,
  deleteFamilySchema,
  renameFamilySchema,
  updateMemberRoleSchema,
} from '../schemas/family.schema.js';
import { FamilyService } from '../services/family.service.js';

function requireParam(req: Request, key: string, label: string): string {
  const value = req.params[key];
  if (!value || typeof value !== 'string' || value.trim().length === 0) {
    throw AppError.badRequest(`${label} é obrigatório.`, 'INVALID_ID');
  }
  return value;
}

export class FamilyController {
  constructor(private readonly service = new FamilyService()) {}

  getMyFamily = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const state = await this.service.getMyFamilyState(req.user!.id);
      sendSuccess(res, state);
    } catch (error) {
      next(error);
    }
  };

  createFamily = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createFamilySchema.parse(req.body);
      const state = await this.service.createFamily(req.user!.id, parsed);
      sendSuccess(res, state, 201);
    } catch (error) {
      next(error);
    }
  };

  renameFamily = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = renameFamilySchema.parse(req.body);
      const family = await this.service.renameFamily(req.familyContext!.familyId, parsed);
      sendSuccess(res, { family });
    } catch (error) {
      next(error);
    }
  };

  deleteFamily = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = deleteFamilySchema.parse(req.body);
      await this.service.deleteFamily(
        req.familyContext!.familyId,
        req.user!.id,
        parsed.currentPassword,
      );
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  leaveFamily = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.leaveFamily(req.user!.id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  listReceivedInvites = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const invites = await this.service.listReceivedInvites(req.user!.id);
      sendSuccess(res, { invites });
    } catch (error) {
      next(error);
    }
  };

  createInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createInviteSchema.parse(req.body);
      const invite = await this.service.createInvite(
        req.familyContext!.familyId,
        req.user!.id,
        parsed,
      );
      sendSuccess(res, { invite }, 201);
    } catch (error) {
      next(error);
    }
  };

  cancelInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const inviteId = requireParam(req, 'id', 'ID do convite');
      await this.service.cancelInvite(req.familyContext!.familyId, inviteId);
      sendSuccess(res, { cancelled: true });
    } catch (error) {
      next(error);
    }
  };

  acceptInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const inviteId = requireParam(req, 'id', 'ID do convite');
      const state = await this.service.acceptInvite(req.user!.id, inviteId);
      sendSuccess(res, state);
    } catch (error) {
      next(error);
    }
  };

  declineInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const inviteId = requireParam(req, 'id', 'ID do convite');
      await this.service.declineInvite(req.user!.id, inviteId);
      sendSuccess(res, { declined: true });
    } catch (error) {
      next(error);
    }
  };

  createMemberAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createFamilyMemberAccountSchema.parse(req.body);
      const member = await this.service.createMemberAccount(
        req.familyContext!.familyId,
        req.user!,
        parsed,
      );
      sendSuccess(res, { member }, 201);
    } catch (error) {
      next(error);
    }
  };

  updateMemberRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const targetUserId = requireParam(req, 'userId', 'ID do membro');
      const parsed = updateMemberRoleSchema.parse(req.body);
      const member = await this.service.updateMemberRole(
        req.familyContext!.familyId,
        targetUserId,
        parsed,
      );
      sendSuccess(res, { member });
    } catch (error) {
      next(error);
    }
  };

  removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const targetUserId = requireParam(req, 'userId', 'ID do membro');
      await this.service.removeMember(req.familyContext!.familyId, req.user!.id, targetUserId);
      sendSuccess(res, { removed: true });
    } catch (error) {
      next(error);
    }
  };
}
