import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { buildOpenApiSpec } from './config/swagger';
import { createAuthMiddleware } from './middleware/auth.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { globalApiLimiter } from './middleware/rateLimit.middleware';
import { createAuthRouter } from './routes/auth.routes';
import { createRoomRouter } from './routes/room.routes';
import { createSystemRouter } from './routes/system.routes';
import { createUserRouter } from './routes/user.routes';
import {
  FirebaseAuthService,
  FirestoreDataStore,
  type AuthService,
  type DataStore,
} from './services/firestore.store';

export interface AppDependencies {
  store?: DataStore;
  authService?: AuthService;
}

const VERCEL_PREVIEW_REGEX = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;
const LOCAL_DEV_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const store = deps.store ?? new FirestoreDataStore();
  const authService = deps.authService ?? new FirebaseAuthService();
  const requireAuth = createAuthMiddleware(authService);

  // Required behind Render / reverse proxy for accurate rate-limit IPs and HTTPS awareness
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers (allow Swagger UI inline styles/scripts only on /api/docs)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict CORS allowlist (never '*' with credentials; flexible localhost ports ONLY in development)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true); // curl, health checks, Swagger same-origin
        if (env.corsAllowedOrigins.includes(origin)) return callback(null, true);
        if (env.NODE_ENV === 'development' && LOCAL_DEV_ORIGIN_REGEX.test(origin)) {
          return callback(null, true);
        }
        if (env.CORS_ALLOW_VERCEL_PREVIEWS && VERCEL_PREVIEW_REGEX.test(origin)) {
          return callback(null, true);
        }
        callback(new Error(`Origen bloqueado por política CORS: ${origin}`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Body size cap (supports base64 avatar <= 500 KB decoded safely while blocking DoS)
  app.use(express.json({ limit: '1mb' }));

  // Global API rate limit
  app.use('/api', globalApiLimiter);

  // OpenAPI / Swagger UI (mandatory from Sprint 0)
  const openApiSpec = buildOpenApiSpec();
  app.get('/api/docs.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { explorer: true }));

  // Routes
  app.use('/api', createSystemRouter(store, requireAuth));
  app.use('/api/auth', createAuthRouter(authService, requireAuth));
  app.use('/api/users', createUserRouter(store, authService, requireAuth));
  app.use('/api/rooms', createRoomRouter(store, requireAuth));

  // 404 & centralized safe error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
