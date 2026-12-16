"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserRouter = createUserRouter;
const express_1 = require("express");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const user_schemas_1 = require("../schemas/user.schemas");
const firestore_store_1 = require("../services/firestore.store");
function createUserRouter(store, authService, requireAuth) {
    const router = (0, express_1.Router)();
    // Pre-check username availability (rate-limited to prevent enumeration abuse)
    router.get('/check-username/:username', rateLimit_middleware_1.strictAuthLimiter, (0, validate_middleware_1.validateParams)(user_schemas_1.usernameParamSchema), async (req, res, next) => {
        try {
            const username = String(req.params.username);
            const available = await store.isUsernameAvailable(username);
            res.status(200).json({
                username,
                available,
            });
        }
        catch (err) {
            next(err);
        }
    });
    // US-01: Manual registration profile creation (strictly tied to verified Firebase token uid/email)
    router.post('/register', rateLimit_middleware_1.strictAuthLimiter, requireAuth, (0, validate_middleware_1.validateBody)(user_schemas_1.registerProfileSchema), async (req, res, next) => {
        try {
            const profile = await store.createUserProfile(req.authUser, req.body);
            res.status(201).json({ user: profile });
        }
        catch (err) {
            next(err);
        }
    });
    // US-02: Google Sign-In mandatory unique username onboarding
    router.post('/google-onboarding', rateLimit_middleware_1.strictAuthLimiter, requireAuth, (0, validate_middleware_1.validateBody)(user_schemas_1.googleOnboardingSchema), async (req, res, next) => {
        try {
            const profile = await store.createUserProfile(req.authUser, req.body);
            res.status(201).json({ user: profile });
        }
        catch (err) {
            next(err);
        }
    });
    // US-03 & US-04: Get authenticated user's profile
    router.get('/me', requireAuth, async (req, res, next) => {
        try {
            const profile = await store.getUserProfile(req.authUser.uid);
            if (!profile) {
                throw new firestore_store_1.ApiError(404, 'Tu perfil aún no está completo. Completa tu nombre de usuario para continuar.', 'PROFILE_INCOMPLETE');
            }
            res.status(200).json({ user: profile });
        }
        catch (err) {
            next(err);
        }
    });
    // US-04: Update authenticated user's profile
    router.patch('/me', requireAuth, (0, validate_middleware_1.validateBody)(user_schemas_1.updateProfileSchema), async (req, res, next) => {
        try {
            const updated = await store.updateUserProfile(req.authUser.uid, req.body);
            res.status(200).json({ user: updated });
        }
        catch (err) {
            next(err);
        }
    });
    // US-05: Permanently delete user profile, release username, and remove Firebase Auth account
    router.delete('/me', rateLimit_middleware_1.strictAuthLimiter, requireAuth, async (req, res, next) => {
        try {
            const uid = req.authUser.uid;
            await store.deleteUserProfile(uid);
            await authService.revokeUserSessions(uid);
            await authService.deleteAuthUser(uid);
            res.status(200).json({
                message: 'Tu cuenta y perfil han sido eliminados permanentemente.',
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=user.routes.js.map