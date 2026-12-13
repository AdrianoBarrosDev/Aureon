import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../middlewares/auth.middleware.js';
import { AuthController } from './auth.controller.js';

export function createUsersRouter(controller = new AuthController()): Router {
  const router = Router();

  router.use(requireAuth, requireAdmin);

  router.get('/', controller.listUsers);
  router.post('/', controller.adminCreateUser);
  router.patch('/:id', controller.adminUpdateUser);
  router.delete('/:id', controller.adminDeleteUser);

  return router;
}
