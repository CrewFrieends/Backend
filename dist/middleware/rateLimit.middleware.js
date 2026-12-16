"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.strictAuthLimiter = exports.globalApiLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const env_1 = require("../config/env");
exports.globalApiLimiter = (0, express_rate_limit_1.default)({
    windowMs: env_1.env.RATE_LIMIT_WINDOW_MS,
    limit: env_1.env.RATE_LIMIT_MAX_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env_1.env.NODE_ENV === 'test',
    message: {
        error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Demasiadas solicitudes desde tu dirección IP. Intenta de nuevo en unos minutos.',
        },
    },
});
exports.strictAuthLimiter = (0, express_rate_limit_1.default)({
    windowMs: env_1.env.RATE_LIMIT_WINDOW_MS,
    limit: env_1.env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env_1.env.NODE_ENV === 'test',
    message: {
        error: {
            code: 'AUTH_RATE_LIMIT_EXCEEDED',
            message: 'Has superado el límite de intentos de autenticación. Espera unos minutos.',
        },
    },
});
//# sourceMappingURL=rateLimit.middleware.js.map