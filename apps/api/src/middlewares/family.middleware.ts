import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../core/errors/app-error.js';
import { prisma, type DbClient } from '../database/prisma.js';
import type { FamilyRole } from '../types/express.js';

export function createRequireFamilyResponsible(db: DbClient = prisma) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        next(AppError.unauthorized('Autenticação obrigatória.', 'AUTH_REQUIRED'));
        return;
      }

      const membership = await db.familyMember.findUnique({
        where: { user_id: req.user.id },
        include: {
          family: {
            include: {
              members: {
                select: { user_id: true },
                orderBy: [{ joined_at: 'asc' }, { id: 'asc' }],
              },
            },
          },
        },
      });

      if (!membership) {
        next(AppError.forbidden('Você não pertence a nenhuma família.', 'FAMILY_REQUIRED'));
        return;
      }

      if ((membership.role as FamilyRole) !== 'responsible') {
        next(
          AppError.forbidden(
            'Acesso restrito aos responsáveis da família.',
            'FAMILY_RESPONSIBLE_REQUIRED',
          ),
        );
        return;
      }

      req.familyContext = {
        familyId: membership.family_id,
        familyName: membership.family.name,
        role: 'responsible',
        memberIds: membership.family.members.map((m) => m.user_id),
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireFamilyResponsible = createRequireFamilyResponsible();
