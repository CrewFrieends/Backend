"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const env_1 = require("./config/env");
const swagger_1 = require("./config/swagger");
const auth_middleware_1 = require("./middleware/auth.middleware");
const error_middleware_1 = require("./middleware/error.middleware");
const rateLimit_middleware_1 = require("./middleware/rateLimit.middleware");
const auth_routes_1 = require("./routes/auth.routes");
const room_routes_1 = require("./routes/room.routes");
const system_routes_1 = require("./routes/system.routes");
const user_routes_1 = require("./routes/user.routes");
const firestore_store_1 = require("./services/firestore.store");
const VERCEL_PREVIEW_REGEX = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;
function createApp(deps = {}) {
    const app = (0, express_1.default)();
    const store = deps.store ?? new firestore_store_1.FirestoreDataStore();
    const authService = deps.authService ?? new firestore_store_1.FirebaseAuthService();
    const requireAuth = (0, auth_middleware_1.createAuthMiddleware)(authService);
    // Required behind Render / reverse proxy for accurate rate-limit IPs and HTTPS awareness
    app.set('trust proxy', 1);
    app.disable('x-powered-by');
    // Security headers (allow Swagger UI inline styles/scripts only on /api/docs)
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: false,
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    // Strict CORS allowlist (never '*' with credentials)
    app.use((0, cors_1.default)({
        origin(origin, callback) {
            if (!origin)
                return callback(null, true); // curl, health checks, Swagger same-origin
            if (env_1.env.corsAllowedOrigins.includes(origin))
                return callback(null, true);
            if (env_1.env.CORS_ALLOW_VERCEL_PREVIEWS && VERCEL_PREVIEW_REGEX.test(origin)) {
                return callback(null, true);
            }
            callback(new Error(`Origen bloqueado por política CORS: ${origin}`));
        },
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    }));
    // Body size cap (supports base64 avatar <= 500 KB decoded safely while blocking DoS)
    app.use(express_1.default.json({ limit: '1mb' }));
    // Global API rate limit
    app.use('/api', rateLimit_middleware_1.globalApiLimiter);
    // OpenAPI / Swagger UI (mandatory from Sprint 0)
    const openApiSpec = (0, swagger_1.buildOpenApiSpec)();
    app.get('/api/docs.json', (_req, res) => {
        res.status(200).json(openApiSpec);
    });
    app.use('/api/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(openApiSpec, { explorer: true }));
    // Routes
    app.use('/api', (0, system_routes_1.createSystemRouter)(store));
    app.use('/api/auth', (0, auth_routes_1.createAuthRouter)(authService, requireAuth));
    app.use('/api/users', (0, user_routes_1.createUserRouter)(store, authService, requireAuth));
    app.use('/api/rooms', (0, room_routes_1.createRoomRouter)(store, requireAuth));
    // 404 & centralized safe error handling
    app.use(error_middleware_1.notFoundHandler);
    app.use(error_middleware_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map