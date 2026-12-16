"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAuthMiddleware = createAuthMiddleware;
const firestore_store_1 = require("../services/firestore.store");
function createAuthMiddleware(authService) {
    return async function verifyFirebaseToken(req, _res, next) {
        try {
            const header = req.headers.authorization;
            if (!header || !header.startsWith('Bearer ')) {
                throw new firestore_store_1.ApiError(401, 'Se requiere un token Bearer de Firebase Authentication.', 'MISSING_AUTH_TOKEN');
            }
            const token = header.slice('Bearer '.length).trim();
            if (!token || token.length < 20) {
                throw new firestore_store_1.ApiError(401, 'Token de autenticación malformado.', 'MALFORMED_AUTH_TOKEN');
            }
            req.authUser = await authService.verifyIdToken(token);
            next();
        }
        catch (err) {
            next(err);
        }
    };
}
//# sourceMappingURL=auth.middleware.js.map