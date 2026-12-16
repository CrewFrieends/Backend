"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthRouter = createAuthRouter;
const express_1 = require("express");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
function createAuthRouter(authService, requireAuth) {
    const router = (0, express_1.Router)();
    // US-03: Server-side token revocation on logout
    router.post('/logout', rateLimit_middleware_1.strictAuthLimiter, requireAuth, async (req, res, next) => {
        try {
            await authService.revokeUserSessions(req.authUser.uid);
            res.status(200).json({
                message: 'Sesión cerrada y tokens revocados correctamente.',
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=auth.routes.js.map