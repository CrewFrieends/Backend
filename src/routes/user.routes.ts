import { Router } from 'express';
import { strictAuthLimiter } from '../middleware/rateLimit.middleware';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  googleOnboardingSchema,
  registerProfileSchema,
  updateProfileSchema,
  usernameParamSchema,
} from '../schemas/user.schemas';
import {
  ApiError,
  SOFT_DELETE_RETENTION_DAYS,
  type AuthService,
  type DataStore,
} from '../services/firestore.store';

export function createUserRouter(
  store: DataStore,
  authService: AuthService,
  requireAuth: ReturnType<typeof import('../middleware/auth.middleware').createAuthMiddleware>
): Router {
  const router = Router();

  // Pre-check username availability (rate-limited to prevent enumeration abuse)
  router.get(
    '/check-username/:username',
    strictAuthLimiter,
    validateParams(usernameParamSchema),
    async (req, res, next) => {
      try {
        const username = String(req.params.username);
        const available = await store.isUsernameAvailable(username);
        res.status(200).json({ username, available });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-01: Manual registration profile creation
  router.post(
    '/register',
    strictAuthLimiter,
    requireAuth,
    validateBody(registerProfileSchema),
    async (req, res, next) => {
      try {
        const profile = await store.createUserProfile(req.authUser!, req.body);
        res.status(201).json({ user: profile });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-02: Google Sign-In mandatory unique username onboarding
  router.post(
    '/google-onboarding',
    strictAuthLimiter,
    requireAuth,
    validateBody(googleOnboardingSchema),
    async (req, res, next) => {
      try {
        const profile = await store.createUserProfile(req.authUser!, req.body);
        res.status(201).json({ user: profile });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-03 & US-04: Get authenticated user's profile (surfaces deactivated grace window cleanly)
  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const profile = await store.getUserProfile(req.authUser!.uid);
      if (!profile) {
        throw new ApiError(
          404,
          'Tu perfil aún no está completo. Completa tu nombre de usuario para continuar.',
          'PROFILE_INCOMPLETE'
        );
      }

      if (profile.deletedAt) {
        const purgeMs = profile.purgeAt ? Date.parse(profile.purgeAt) : 0;
        const daysRemaining = Math.max(
          0,
          Math.ceil((purgeMs - Date.now()) / (24 * 60 * 60 * 1000))
        );
        res.status(403).json({
          error: {
            code: 'ACCOUNT_DEACTIVATED',
            message: `Tu cuenta está desactivada temporalmente. Puedes restaurarla durante los próximos ${daysRemaining} días antes de su eliminación definitiva.`,
          },
          recovery: {
            deletedAt: profile.deletedAt,
            purgeAt: profile.purgeAt,
            daysRemaining,
            email: profile.email,
            username: profile.username,
          },
        });
        return;
      }

      res.status(200).json({ user: profile });
    } catch (err) {
      next(err);
    }
  });

  // US-04: Update authenticated user's profile (including unique username & email)
  router.patch(
    '/me',
    requireAuth,
    validateBody(updateProfileSchema),
    async (req, res, next) => {
      try {
        const updated = await store.updateUserProfile(req.authUser!.uid, req.body, authService);
        res.status(200).json({ user: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-05 (Soft Delete): Deactivate account with 30-day recovery window before permanent purge
  router.delete('/me', strictAuthLimiter, requireAuth, async (req, res, next) => {
    try {
      const uid = req.authUser!.uid;
      const deactivated = await store.softDeleteUserProfile(uid);
      await authService.revokeUserSessions(uid);
      res.status(200).json({
        message: `Tu cuenta fue desactivada (eliminado lógico). Tienes ${SOFT_DELETE_RETENTION_DAYS} días para restaurarla antes de que se elimine definitivamente.`,
        deletedAt: deactivated.deletedAt,
        purgeAt: deactivated.purgeAt,
      });
    } catch (err) {
      next(err);
    }
  });

  // Restore soft-deleted user account within 30-day window
  router.post('/me/restore', strictAuthLimiter, requireAuth, async (req, res, next) => {
    try {
      const restored = await store.restoreUserProfile(req.authUser!.uid);
      res.status(200).json({
        message: '¡Cuenta restaurada correctamente! Todos tus datos siguen intactos.',
        user: restored,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
