import { env } from './config/env';
import { initFirebaseAdmin, isFirebaseConfigured } from './config/firebase';
import { createApp } from './app';
import { FirebaseAuthService, FirestoreDataStore } from './services/firestore.store';

initFirebaseAdmin();

const store = new FirestoreDataStore();
const authService = new FirebaseAuthService();
const app = createApp({ store, authService });

const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours

async function runRetentionPurge() {
  if (!isFirebaseConfigured()) return;
  try {
    const summary = await store.purgeExpiredSoftDeletes(authService);
    if (summary.purgedRooms || summary.purgedSubchannels || summary.purgedUsers) {
      console.log('[crew-backend-api] 30-day retention purge completed:', summary);
    }
  } catch (err) {
    console.error('[crew-backend-api] Retention purge error:', err);
  }
}

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`[crew-backend-api] Listening on http://0.0.0.0:${env.PORT}`);
  console.log(`[crew-backend-api] Swagger UI available at http://localhost:${env.PORT}/api/docs`);

  // Run 30-day soft-delete physical purge on boot and periodically
  void runRetentionPurge();
  const purgeTimer = setInterval(() => {
    void runRetentionPurge();
  }, PURGE_INTERVAL_MS);
  purgeTimer.unref();
});

function shutdown(signal: string) {
  console.log(`[crew-backend-api] Received ${signal}, closing gracefully...`);
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
