import { Router } from 'express';
import { getFirebaseInitError, isFirebaseConfigured } from '../config/firebase';
import type { DataStore } from '../services/firestore.store';

export function createSystemRouter(store: DataStore): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    const firebaseReady = isFirebaseConfigured();
    res.status(200).json({
      status: 'ok',
      service: 'crew-backend-api',
      firebaseConfigured: firebaseReady,
      ...(firebaseReady ? {} : { firebaseNote: getFirebaseInitError() }),
      timestamp: new Date().toISOString(),
    });
  });

  // Sprint 0 (TS-00): End-to-End Frontend -> API -> Firestore -> Frontend verification
  router.get('/ping', async (_req, res, next) => {
    try {
      const result = await store.pingFirestore();
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
