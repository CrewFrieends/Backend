"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initFirebaseAdmin = initFirebaseAdmin;
exports.isFirebaseConfigured = isFirebaseConfigured;
exports.getFirebaseInitError = getFirebaseInitError;
exports.getFirebaseAuth = getFirebaseAuth;
exports.getFirestoreDb = getFirestoreDb;
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const env_1 = require("./env");
let initialized = false;
let initError = null;
function parseServiceAccount() {
    if (env_1.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        const raw = env_1.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
        const decoded = raw.startsWith('{')
            ? raw
            : Buffer.from(raw, 'base64').toString('utf8');
        const json = JSON.parse(decoded);
        if (!json.project_id || !json.client_email || !json.private_key) {
            throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON missing required fields.');
        }
        return {
            projectId: json.project_id,
            clientEmail: json.client_email,
            privateKey: json.private_key.replace(/\\n/g, '\n'),
        };
    }
    if (env_1.env.FIREBASE_PROJECT_ID && env_1.env.FIREBASE_CLIENT_EMAIL && env_1.env.FIREBASE_PRIVATE_KEY) {
        return {
            projectId: env_1.env.FIREBASE_PROJECT_ID,
            clientEmail: env_1.env.FIREBASE_CLIENT_EMAIL,
            privateKey: env_1.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        };
    }
    return null;
}
function initFirebaseAdmin() {
    if (initialized)
        return true;
    if (firebase_admin_1.default.apps.length > 0) {
        initialized = true;
        return true;
    }
    try {
        const serviceAccount = parseServiceAccount();
        if (!serviceAccount) {
            initError =
                'Credenciales de Firebase Admin no configuradas (define FIREBASE_SERVICE_ACCOUNT_JSON o FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY).';
            return false;
        }
        firebase_admin_1.default.initializeApp({
            credential: firebase_admin_1.default.credential.cert(serviceAccount),
            projectId: serviceAccount.projectId,
        });
        initialized = true;
        initError = null;
        return true;
    }
    catch (err) {
        initError = err instanceof Error ? err.message : 'Error inicializando Firebase Admin.';
        return false;
    }
}
function isFirebaseConfigured() {
    return initFirebaseAdmin();
}
function getFirebaseInitError() {
    if (!initialized)
        initFirebaseAdmin();
    return initError;
}
function getFirebaseAuth() {
    if (!initFirebaseAdmin()) {
        throw new Error(initError || 'Firebase Admin Auth no está configurado.');
    }
    return (0, auth_1.getAuth)();
}
function getFirestoreDb() {
    if (!initFirebaseAdmin()) {
        throw new Error(initError || 'Firebase Admin Firestore no está configurado.');
    }
    return (0, firestore_1.getFirestore)();
}
//# sourceMappingURL=firebase.js.map