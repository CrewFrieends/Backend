"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSystemRouter = createSystemRouter;
const express_1 = require("express");
const firebase_1 = require("../config/firebase");
function createSystemRouter(store) {
    const router = (0, express_1.Router)();
    router.get('/health', (_req, res) => {
        const firebaseReady = (0, firebase_1.isFirebaseConfigured)();
        res.status(200).json({
            status: 'ok',
            service: 'crew-backend-api',
            firebaseConfigured: firebaseReady,
            ...(firebaseReady ? {} : { firebaseNote: (0, firebase_1.getFirebaseInitError)() }),
            timestamp: new Date().toISOString(),
        });
    });
    // Sprint 0 (TS-00): End-to-End Frontend -> API -> Firestore -> Frontend verification
    router.get('/ping', async (_req, res, next) => {
        try {
            const result = await store.pingFirestore();
            res.status(200).json(result);
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=system.routes.js.map