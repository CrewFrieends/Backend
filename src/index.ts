import { env } from './config/env';
import { initFirebaseAdmin } from './config/firebase';
import { createApp } from './app';

initFirebaseAdmin();

const app = createApp();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`[crew-backend-api] Listening on http://0.0.0.0:${env.PORT}`);
  console.log(`[crew-backend-api] Swagger UI available at http://localhost:${env.PORT}/api/docs`);
});

function shutdown(signal: string) {
  console.log(`[crew-backend-api] Received ${signal}, closing gracefully...`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
