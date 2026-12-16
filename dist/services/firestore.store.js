"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FirestoreDataStore = exports.FirebaseAuthService = exports.ApiError = void 0;
const crypto_1 = __importDefault(require("crypto"));
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const firebase_1 = require("../config/firebase");
class ApiError extends Error {
    statusCode;
    code;
    details;
    constructor(statusCode, message, code = 'API_ERROR', details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
    }
}
exports.ApiError = ApiError;
function mapDecodedToken(decoded) {
    const signInProvider = decoded.firebase?.sign_in_provider || 'password';
    return {
        uid: decoded.uid,
        email: (decoded.email || '').toLowerCase(),
        emailVerified: Boolean(decoded.email_verified),
        provider: signInProvider,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
        picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
    };
}
class FirebaseAuthService {
    async verifyIdToken(idToken) {
        if (!(0, firebase_1.isFirebaseConfigured)()) {
            throw new ApiError(503, 'Servicio de autenticación Firebase Admin no configurado en el servidor.', 'FIREBASE_NOT_CONFIGURED');
        }
        try {
            // checkRevoked=true rejects revoked tokens after server-side logout/password compromise
            const decoded = await (0, firebase_1.getFirebaseAuth)().verifyIdToken(idToken, true);
            if (!decoded.uid || !decoded.email) {
                throw new ApiError(401, 'El token de sesión no contiene información válida de identidad.', 'INVALID_TOKEN_CLAIMS');
            }
            return mapDecodedToken(decoded);
        }
        catch (err) {
            if (err instanceof ApiError)
                throw err;
            const code = err?.code || '';
            if (code === 'auth/id-token-revoked') {
                throw new ApiError(401, 'Tu sesión fue revocada. Inicia sesión nuevamente.', 'TOKEN_REVOKED');
            }
            if (code === 'auth/id-token-expired') {
                throw new ApiError(401, 'Tu sesión expiró. Inicia sesión nuevamente.', 'TOKEN_EXPIRED');
            }
            throw new ApiError(401, 'Token de autenticación inválido o corrupto.', 'INVALID_TOKEN');
        }
    }
    async revokeUserSessions(uid) {
        if (!(0, firebase_1.isFirebaseConfigured)())
            return;
        await (0, firebase_1.getFirebaseAuth)().revokeRefreshTokens(uid);
    }
    async deleteAuthUser(uid) {
        if (!(0, firebase_1.isFirebaseConfigured)())
            return;
        await (0, firebase_1.getFirebaseAuth)().deleteUser(uid);
    }
}
exports.FirebaseAuthService = FirebaseAuthService;
class FirestoreDataStore {
    get db() {
        if (!(0, firebase_1.isFirebaseConfigured)()) {
            throw new ApiError(503, 'Base de datos Firestore no configurada en el servidor.', 'FIRESTORE_NOT_CONFIGURED');
        }
        return (0, firebase_1.getFirestoreDb)();
    }
    async pingFirestore() {
        const now = new Date().toISOString();
        const ref = this.db.collection('system').doc('ping');
        await ref.set({
            message: 'CREW API ↔ Firestore operativo',
            service: 'backend-api',
            lastCheckedAt: now,
        }, { merge: true });
        const snap = await ref.get();
        const data = snap.data();
        return {
            status: 'ok',
            source: 'firestore',
            message: data?.message || 'CREW API ↔ Firestore operativo',
            projectId: firebase_admin_1.default.apps[0]?.options.projectId || 'configured',
            timestamp: data?.lastCheckedAt || now,
        };
    }
    async isUsernameAvailable(username) {
        const normalized = username.trim().toLowerCase();
        const snap = await this.db.collection('usernames').doc(normalized).get();
        return !snap.exists;
    }
    async getUserProfile(uid) {
        const snap = await this.db.collection('users').doc(uid).get();
        if (!snap.exists)
            return null;
        return snap.data();
    }
    async createUserProfile(authUser, input) {
        const normalizedUsername = input.username.trim().toLowerCase();
        const avatarUrl = ('avatarUrl' in input && input.avatarUrl) || authUser.picture || '';
        if (!avatarUrl) {
            throw new ApiError(400, 'Selecciona una imagen para crear tu identidad en CREW.', 'AVATAR_REQUIRED', { avatarUrl: ['Selecciona una imagen para crear tu identidad en CREW.'] });
        }
        const now = new Date().toISOString();
        const profile = {
            uid: authUser.uid,
            email: authUser.email,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            fullName: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
            username: normalizedUsername,
            avatarUrl,
            authProvider: authUser.provider,
            createdAt: now,
            updatedAt: now,
        };
        const userRef = this.db.collection('users').doc(authUser.uid);
        const usernameRef = this.db.collection('usernames').doc(normalizedUsername);
        // Atomic Firestore transaction guarantees unique usernames under concurrent requests
        await this.db.runTransaction(async (tx) => {
            const [existingUser, existingUsername] = await Promise.all([
                tx.get(userRef),
                tx.get(usernameRef),
            ]);
            if (existingUser.exists) {
                throw new ApiError(409, 'Tu perfil ya fue registrado anteriormente.', 'PROFILE_EXISTS');
            }
            if (existingUsername.exists) {
                throw new ApiError(409, 'Ese nombre de usuario ya está en uso. Elige otro.', 'USERNAME_TAKEN', { username: ['Ese nombre de usuario ya está en uso. Elige otro.'] });
            }
            tx.set(userRef, profile);
            tx.set(usernameRef, {
                uid: authUser.uid,
                username: normalizedUsername,
                createdAt: now,
            });
        });
        return profile;
    }
    async updateUserProfile(uid, input) {
        const userRef = this.db.collection('users').doc(uid);
        return this.db.runTransaction(async (tx) => {
            const userSnap = await tx.get(userRef);
            if (!userSnap.exists) {
                throw new ApiError(404, 'Perfil de usuario no encontrado.', 'PROFILE_NOT_FOUND');
            }
            const current = userSnap.data();
            const nextUsername = input.username ? input.username.trim().toLowerCase() : current.username;
            if (nextUsername !== current.username) {
                const newUsernameRef = this.db.collection('usernames').doc(nextUsername);
                const oldUsernameRef = this.db.collection('usernames').doc(current.username);
                const newUsernameSnap = await tx.get(newUsernameRef);
                if (newUsernameSnap.exists) {
                    throw new ApiError(409, 'Ese nombre de usuario ya está en uso. Elige otro.', 'USERNAME_TAKEN', { username: ['Ese nombre de usuario ya está en uso. Elige otro.'] });
                }
                tx.set(newUsernameRef, {
                    uid,
                    username: nextUsername,
                    createdAt: new Date().toISOString(),
                });
                tx.delete(oldUsernameRef);
            }
            const firstName = input.firstName ? input.firstName.trim() : current.firstName;
            const lastName = input.lastName ? input.lastName.trim() : current.lastName;
            const updated = {
                ...current,
                firstName,
                lastName,
                fullName: `${firstName} ${lastName}`.trim(),
                username: nextUsername,
                avatarUrl: input.avatarUrl ?? current.avatarUrl,
                updatedAt: new Date().toISOString(),
            };
            tx.set(userRef, updated);
            return updated;
        });
    }
    async deleteUserProfile(uid) {
        const userRef = this.db.collection('users').doc(uid);
        await this.db.runTransaction(async (tx) => {
            const userSnap = await tx.get(userRef);
            if (!userSnap.exists)
                return;
            const profile = userSnap.data();
            if (profile.username) {
                tx.delete(this.db.collection('usernames').doc(profile.username));
            }
            tx.delete(userRef);
        });
    }
    async createRoom(user, input) {
        const id = `crew-${crypto_1.default.randomBytes(4).toString('hex')}`;
        const now = new Date().toISOString();
        const room = {
            id,
            name: input.name.trim(),
            description: (input.description || '').trim(),
            hostUid: user.uid,
            hostUsername: user.username,
            isPrivate: input.isPrivate ?? true,
            maxParticipants: input.maxParticipants ?? 12,
            participants: [user.uid],
            createdAt: now,
            updatedAt: now,
        };
        await this.db.collection('rooms').doc(id).set(room);
        return room;
    }
    async listUserRooms(uid) {
        const snap = await this.db
            .collection('rooms')
            .where('participants', 'array-contains', uid)
            .get();
        return snap.docs
            .map((doc) => doc.data())
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    async getRoomById(roomId) {
        const snap = await this.db.collection('rooms').doc(roomId).get();
        if (!snap.exists)
            return null;
        return snap.data();
    }
    async updateRoom(roomId, uid, input) {
        const roomRef = this.db.collection('rooms').doc(roomId);
        const snap = await roomRef.get();
        if (!snap.exists) {
            throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
        }
        const current = snap.data();
        // Strict host-only authorization (US-07)
        if (current.hostUid !== uid) {
            throw new ApiError(403, 'Solo el anfitrión de la sala puede modificar su configuración.', 'FORBIDDEN_NOT_HOST');
        }
        const updated = {
            ...current,
            name: input.name !== undefined ? input.name.trim() : current.name,
            description: input.description !== undefined ? input.description.trim() : current.description,
            isPrivate: input.isPrivate !== undefined ? input.isPrivate : current.isPrivate,
            maxParticipants: input.maxParticipants !== undefined ? input.maxParticipants : current.maxParticipants,
            updatedAt: new Date().toISOString(),
        };
        await roomRef.set(updated);
        return updated;
    }
    async deleteRoom(roomId, uid) {
        const roomRef = this.db.collection('rooms').doc(roomId);
        const snap = await roomRef.get();
        if (!snap.exists) {
            throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
        }
        const current = snap.data();
        // Strict host-only authorization (US-07)
        if (current.hostUid !== uid) {
            throw new ApiError(403, 'Solo el anfitrión puede eliminar esta sala de estudio.', 'FORBIDDEN_NOT_HOST');
        }
        await roomRef.delete();
    }
    async joinRoom(roomId, uid) {
        const roomRef = this.db.collection('rooms').doc(roomId);
        return this.db.runTransaction(async (tx) => {
            const snap = await tx.get(roomRef);
            if (!snap.exists) {
                throw new ApiError(404, 'No encontramos una sala con ese código.', 'ROOM_NOT_FOUND');
            }
            const current = snap.data();
            if (current.participants.includes(uid)) {
                return current;
            }
            if (current.participants.length >= current.maxParticipants) {
                throw new ApiError(409, 'La sala alcanzó su capacidad máxima.', 'ROOM_FULL');
            }
            const updated = {
                ...current,
                participants: [...current.participants, uid],
                updatedAt: new Date().toISOString(),
            };
            tx.set(roomRef, updated);
            return updated;
        });
    }
    async getRoomMessages(roomId, limit = 50) {
        const snap = await this.db
            .collection('rooms')
            .doc(roomId)
            .collection('messages')
            .orderBy('createdAt', 'asc')
            .limitToLast(Math.min(Math.max(limit, 1), 100))
            .get();
        return snap.docs.map((doc) => doc.data());
    }
}
exports.FirestoreDataStore = FirestoreDataStore;
//# sourceMappingURL=firestore.store.js.map