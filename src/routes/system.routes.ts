import { Router } from 'express';
import { getFirebaseInitError, isFirebaseConfigured } from '../config/firebase';
import type { DataStore } from '../services/firestore.store';

export const DEFAULT_WEBRTC_STUN_SERVERS = [
  {
    urls: [
      'stun:free.expressturn.com:3478',
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
    ],
  },
];

export function createSystemRouter(
  store: DataStore,
  requireAuth: ReturnType<typeof import('../middleware/auth.middleware').createAuthMiddleware>
): Router {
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

  // Sprint 4 (TS-03 / US-12): Authenticated WebRTC signaling & ICE/STUN bootstrap metadata
  router.get('/webrtc/config', requireAuth, (_req, res) => {
    res.status(200).json({
      iceServers: DEFAULT_WEBRTC_STUN_SERVERS,
      signalingProtocol: 'Socket.IO + WebRTC (Perfect Negotiation / ICE Restart)',
      turnRelayProvider: 'ExpressTURN (credenciales efímeras emitidas por backend-realtime en room:join y /api/ice-servers)',
      events: {
        presenceAndGrid: ['room:join', 'room:user-joined', 'room:user-left'],
        webrtcSignaling: ['webrtc:signal'],
        mediaControls: ['media:toggle', 'media:state-updated'],
      },
      stories: ['TS-03', 'US-09', 'US-12', 'US-13'],
    });
  });

  return router;
}
