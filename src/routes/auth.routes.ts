import { Router } from 'express';
import { strictAuthLimiter } from '../middleware/rateLimit.middleware';
import type { AuthService } from '../services/firestore.store';

export function createAuthRouter(
  authService: AuthService,
  requireAuth: ReturnType<typeof import('../middleware/auth.middleware').createAuthMiddleware>
): Router {
  const router = Router();

  // US-03: Server-side token revocation on logout
  router.post('/logout', strictAuthLimiter, requireAuth, async (req, res, next) => {
    try {
      await authService.revokeUserSessions(req.authUser!.uid);
      res.status(200).json({
        message: 'Sesión cerrada y tokens revocados correctamente.',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
