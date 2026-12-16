"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = validateBody;
exports.validateParams = validateParams;
const firestore_store_1 = require("../services/firestore.store");
function validateBody(schema) {
    return (req, _res, next) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            const flattened = parsed.error.flatten();
            const details = {};
            for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
                if (Array.isArray(messages) && messages.length > 0) {
                    details[key] = messages.map(String);
                }
            }
            const firstMessage = flattened.formErrors[0] ||
                Object.values(details)[0]?.[0] ||
                'Los datos enviados no cumplen con las validaciones requeridas.';
            return next(new firestore_store_1.ApiError(400, firstMessage, 'VALIDATION_ERROR', details));
        }
        req.body = parsed.data;
        next();
    };
}
function validateParams(schema) {
    return (req, _res, next) => {
        const parsed = schema.safeParse(req.params);
        if (!parsed.success) {
            const flattened = parsed.error.flatten();
            const allMessages = Object.values(flattened.fieldErrors).flatMap((v) => Array.isArray(v) ? v.map(String) : []);
            const firstMessage = allMessages[0] || 'Parámetros de ruta inválidos.';
            return next(new firestore_store_1.ApiError(400, firstMessage, 'INVALID_PARAMS'));
        }
        req.params = parsed.data;
        next();
    };
}
//# sourceMappingURL=validate.middleware.js.map