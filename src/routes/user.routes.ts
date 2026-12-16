import { Router } from 'express';
import { strictAuthLimiter } from '../middleware/rateLimit.middleware';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  googleOnboardingSchema,
  registerProfileSchema,
  updateProfileSchema,
  usernameParamSchema,
} from '../schemas/user.schemas';
import { ApiError, type AuthService, type DataStore } from '../services/firestore.store';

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
        res.status(200).json({
          username,
          available,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-01: Manual registration profile creation (strictly tied to verified Firebase token uid/email)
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

  // US-03 & US-04: Get authenticated user's profile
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
      res.status(200).json({ user: profile });
    } catch (err) {
      next(err);
    }
  });

  // US-04: Update authenticated user's profile
  router.patch(
    '/me',
    requireAuth,
    validateBody(updateProfileSchema),
    async (req, res, next) => {
      try {
        const updated = await store.updateUserProfile(req.authUser!.uid, req.body);
        res.status(200).json({ user: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-05: Permanently delete user profile, release username, and remove Firebase Auth account
  router.delete('/me', strictAuthLimiter, requireAuth, async (req, res, next) => {
    try {
      const uid = req.authUser!.uid;
      await store.deleteUserProfile(uid);
      await authService.revokeUserSessions(uid);
      await authService.deleteAuthUser(uid);
      res.status(200).json({
        message: 'Tu cuenta y perfil han sido eliminados permanentemente.',
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
