import crypto from 'crypto';
import admin from 'firebase-admin';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getFirebaseAuth, getFirestoreDb, isFirebaseConfigured } from '../config/firebase';
import type {
  GoogleOnboardingInput,
  RegisterProfileInput,
  UpdateProfileInput,
} from '../schemas/user.schemas';
import type { CreateRoomInput, UpdateRoomInput } from '../schemas/room.schemas';

export const SOFT_DELETE_RETENTION_DAYS = 30;
export const SOFT_DELETE_RETENTION_MS = SOFT_DELETE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function computePurgeAt(fromDate = new Date()): string {
  return new Date(fromDate.getTime() + SOFT_DELETE_RETENTION_MS).toISOString();
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    statusCode: number,
    message: string,
    code = 'API_ERROR',
    details?: Record<string, string[]>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  name?: string;
  picture?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string;
  avatarUrl: string;
  authProvider: string;
  isDeactivated?: boolean;
  deletedAt?: string | null;
  purgeAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoomSubchannel {
  id: string;
  name: string;
  createdBy: string;
  createdAt: string;
  deletedAt?: string | null;
  purgeAt?: string | null;
}

export interface StudyRoom {
  id: string;
  name: string;
  description: string;
  hostUid: string;
  hostUsername: string;
  isPrivate: boolean;
  maxParticipants: number;
  participants: string[];
  subchannels: RoomSubchannel[];
  whitelistEnabled: boolean;
  whitelist: string[];
  scheduleMode: 'free' | 'scheduled';
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  meetingStatus: 'active' | 'ended';
  endedAt: string | null;
  deletedAt: string | null;
  purgeAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  subchannel?: string;
  senderUid: string;
  senderUsername: string;
  senderFullName: string;
  content: string;
  createdAt: string;
}

export interface SystemPingResult {
  status: 'ok';
  source: 'firestore';
  message: string;
  projectId: string;
  timestamp: string;
}

export interface PurgeSummary {
  purgedRooms: number;
  purgedSubchannels: number;
  purgedUsers: number;
}

export interface AuthService {
  verifyIdToken(idToken: string): Promise<VerifiedAuthUser>;
  updateAuthEmail(uid: string, nextEmail: string): Promise<void>;
  revokeUserSessions(uid: string): Promise<void>;
  deleteAuthUser(uid: string): Promise<void>;
}

export interface DataStore {
  pingFirestore(): Promise<SystemPingResult>;
  isUsernameAvailable(username: string): Promise<boolean>;
  getUserProfile(uid: string): Promise<UserProfile | null>;
  createUserProfile(
    authUser: VerifiedAuthUser,
    input: RegisterProfileInput | GoogleOnboardingInput
  ): Promise<UserProfile>;
  updateUserProfile(
    uid: string,
    input: UpdateProfileInput,
    authService?: AuthService
  ): Promise<UserProfile>;
  softDeleteUserProfile(uid: string): Promise<UserProfile>;
  restoreUserProfile(uid: string): Promise<UserProfile>;
  createRoom(user: UserProfile, input: CreateRoomInput): Promise<StudyRoom>;
  listUserRooms(uid: string): Promise<StudyRoom[]>;
  listDeletedUserRooms(uid: string): Promise<StudyRoom[]>;
  getRoomById(roomId: string): Promise<StudyRoom | null>;
  updateRoom(roomId: string, uid: string, input: UpdateRoomInput): Promise<StudyRoom>;
  softDeleteRoom(roomId: string, uid: string): Promise<StudyRoom>;
  restoreRoom(roomId: string, uid: string): Promise<StudyRoom>;
  endMeeting(roomId: string, uid: string): Promise<StudyRoom>;
  reopenMeeting(roomId: string, uid: string): Promise<StudyRoom>;
  extendMeeting(roomId: string, uid: string, minutes: number): Promise<StudyRoom>;
  joinRoom(roomId: string, user: UserProfile): Promise<StudyRoom>;
  addSubchannel(roomId: string, uid: string, name: string): Promise<StudyRoom>;
  softDeleteSubchannel(roomId: string, uid: string, subchannelId: string): Promise<StudyRoom>;
  restoreSubchannel(roomId: string, uid: string, subchannelId: string): Promise<StudyRoom>;
  getRoomMessages(roomId: string, limit?: number, subchannel?: string): Promise<ChatMessage[]>;
  purgeExpiredSoftDeletes(authService: AuthService, nowIso?: string): Promise<PurgeSummary>;
}

function mapDecodedToken(decoded: DecodedIdToken): VerifiedAuthUser {
  const signInProvider =
    (decoded.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider || 'password';
  return {
    uid: decoded.uid,
    email: (decoded.email || '').toLowerCase(),
    emailVerified: Boolean(decoded.email_verified),
    provider: signInProvider,
    name: typeof decoded.name === 'string' ? decoded.name : undefined,
    picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
  };
}

function normalizeRoom(raw: Partial<StudyRoom> & { id: string }): StudyRoom {
  const createdAt = raw.createdAt || new Date().toISOString();
  const hostUid = raw.hostUid || '';
  const subchannels =
    Array.isArray(raw.subchannels) && raw.subchannels.length > 0
      ? raw.subchannels.map((s) => ({
          ...s,
          deletedAt: s.deletedAt ?? null,
          purgeAt: s.purgeAt ?? null,
        }))
      : [
          {
            id: 'general',
            name: 'general',
            createdBy: hostUid,
            createdAt,
            deletedAt: null,
            purgeAt: null,
          },
        ];

  return {
    id: raw.id,
    name: raw.name || 'Sala CREW',
    description: raw.description || '',
    hostUid,
    hostUsername: raw.hostUsername || 'anfitrion',
    isPrivate: raw.isPrivate ?? true,
    maxParticipants: raw.maxParticipants ?? 12,
    participants: Array.isArray(raw.participants) ? raw.participants : [],
    subchannels,
    whitelistEnabled: Boolean(raw.whitelistEnabled),
    whitelist: Array.isArray(raw.whitelist) ? raw.whitelist : [],
    scheduleMode: raw.scheduleMode === 'scheduled' ? 'scheduled' : 'free',
    scheduledStartAt: raw.scheduledStartAt ?? null,
    scheduledEndAt: raw.scheduledEndAt ?? null,
    meetingStatus: raw.meetingStatus === 'ended' ? 'ended' : 'active',
    endedAt: raw.endedAt ?? null,
    deletedAt: raw.deletedAt ?? null,
    purgeAt: raw.purgeAt ?? null,
    createdAt,
    updatedAt: raw.updatedAt || createdAt,
  };
}

export function isUserWhitelisted(room: StudyRoom, user: UserProfile): boolean {
  if (!room.whitelistEnabled) return true;
  if (room.hostUid === user.uid) return true;
  const email = user.email.trim().toLowerCase();
  const username = user.username.trim().toLowerCase();
  const normalizedList = new Set(
    room.whitelist.map((entry) => entry.trim().toLowerCase().replace(/^@/, ''))
  );
  return normalizedList.has(email) || normalizedList.has(username);
}

export class FirebaseAuthService implements AuthService {
  async verifyIdToken(idToken: string): Promise<VerifiedAuthUser> {
    if (!isFirebaseConfigured()) {
      throw new ApiError(
        503,
        'Servicio de autenticación Firebase Admin no configurado en el servidor.',
        'FIREBASE_NOT_CONFIGURED'
      );
    }

    try {
      const decoded = await getFirebaseAuth().verifyIdToken(idToken, true);
      if (!decoded.uid || !decoded.email) {
        throw new ApiError(
          401,
          'El token de sesión no contiene información válida de identidad.',
          'INVALID_TOKEN_CLAIMS'
        );
      }
      return mapDecodedToken(decoded);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/id-token-revoked') {
        throw new ApiError(
          401,
          'Tu sesión fue revocada. Inicia sesión nuevamente.',
          'TOKEN_REVOKED'
        );
      }
      if (code === 'auth/id-token-expired') {
        throw new ApiError(401, 'Tu sesión expiró. Inicia sesión nuevamente.', 'TOKEN_EXPIRED');
      }
      throw new ApiError(401, 'Token de autenticación inválido o corrupto.', 'INVALID_TOKEN');
    }
  }

  async updateAuthEmail(uid: string, nextEmail: string): Promise<void> {
    if (!isFirebaseConfigured()) return;
    try {
      await getFirebaseAuth().updateUser(uid, { email: nextEmail });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-exists') {
        throw new ApiError(
          409,
          'Ese correo electrónico ya está registrado en otra cuenta.',
          'EMAIL_TAKEN',
          { email: ['Ese correo electrónico ya está registrado en otra cuenta.'] }
        );
      }
      if (code === 'auth/invalid-email') {
        throw new ApiError(
          400,
          'Ingresa un correo electrónico con formato válido.',
          'INVALID_EMAIL',
          { email: ['Ingresa un correo electrónico con formato válido.'] }
        );
      }
      throw new ApiError(
        400,
        'No fue posible actualizar el correo en el proveedor de autenticación.',
        'EMAIL_UPDATE_FAILED'
      );
    }
  }

  async revokeUserSessions(uid: string): Promise<void> {
    if (!isFirebaseConfigured()) return;
    await getFirebaseAuth().revokeRefreshTokens(uid);
  }

  async deleteAuthUser(uid: string): Promise<void> {
    if (!isFirebaseConfigured()) return;
    await getFirebaseAuth().deleteUser(uid);
  }
}

export class FirestoreDataStore implements DataStore {
  private get db() {
    if (!isFirebaseConfigured()) {
      throw new ApiError(
        503,
        'Base de datos Firestore no configurada en el servidor.',
        'FIRESTORE_NOT_CONFIGURED'
      );
    }
    return getFirestoreDb();
  }

  async pingFirestore(): Promise<SystemPingResult> {
    const now = new Date().toISOString();
    const ref = this.db.collection('system').doc('ping');
    await ref.set(
      {
        message: 'CREW API ↔ Firestore operativo',
        service: 'backend-api',
        lastCheckedAt: now,
      },
      { merge: true }
    );
    const snap = await ref.get();
    const data = snap.data() as { message?: string; lastCheckedAt?: string } | undefined;

    return {
      status: 'ok',
      source: 'firestore',
      message: data?.message || 'CREW API ↔ Firestore operativo',
      projectId: admin.apps[0]?.options.projectId || 'configured',
      timestamp: data?.lastCheckedAt || now,
    };
  }

  async isUsernameAvailable(username: string): Promise<boolean> {
    const normalized = username.trim().toLowerCase();
    const snap = await this.db.collection('usernames').doc(normalized).get();
    return !snap.exists;
  }

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const snap = await this.db.collection('users').doc(uid).get();
    if (!snap.exists) return null;
    return snap.data() as UserProfile;
  }

  async createUserProfile(
    authUser: VerifiedAuthUser,
    input: RegisterProfileInput | GoogleOnboardingInput
  ): Promise<UserProfile> {
    const normalizedUsername = input.username.trim().toLowerCase();
    const avatarUrl = ('avatarUrl' in input && input.avatarUrl) || authUser.picture || '';

    if (!avatarUrl) {
      throw new ApiError(
        400,
        'Selecciona una imagen para crear tu identidad en CREW.',
        'AVATAR_REQUIRED',
        { avatarUrl: ['Selecciona una imagen para crear tu identidad en CREW.'] }
      );
    }

    const now = new Date().toISOString();
    const profile: UserProfile = {
      uid: authUser.uid,
      email: authUser.email,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      fullName: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
      username: normalizedUsername,
      avatarUrl,
      authProvider: authUser.provider,
      isDeactivated: false,
      deletedAt: null,
      purgeAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const userRef = this.db.collection('users').doc(authUser.uid);
    const usernameRef = this.db.collection('usernames').doc(normalizedUsername);

    await this.db.runTransaction(async (tx) => {
      const [existingUser, existingUsername] = await Promise.all([
        tx.get(userRef),
        tx.get(usernameRef),
      ]);

      if (existingUser.exists) {
        throw new ApiError(409, 'Tu perfil ya fue registrado anteriormente.', 'PROFILE_EXISTS');
      }

      if (existingUsername.exists) {
        throw new ApiError(
          409,
          'Ese nombre de usuario ya está en uso. Elige otro.',
          'USERNAME_TAKEN',
          { username: ['Ese nombre de usuario ya está en uso. Elige otro.'] }
        );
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

  async updateUserProfile(
    uid: string,
    input: UpdateProfileInput,
    authService?: AuthService
  ): Promise<UserProfile> {
    const userRef = this.db.collection('users').doc(uid);

    // Pre-check email uniqueness across Firestore & update Firebase Auth when email changes (US-04)
    const existingSnap = await userRef.get();
    if (!existingSnap.exists) {
      throw new ApiError(404, 'Perfil de usuario no encontrado.', 'PROFILE_NOT_FOUND');
    }
    const existing = existingSnap.data() as UserProfile;
    if (existing.deletedAt) {
      throw new ApiError(
        403,
        'Tu cuenta está desactivada. Restáurala antes de editar tu perfil.',
        'ACCOUNT_DEACTIVATED'
      );
    }

    const nextEmail = input.email ? input.email.trim().toLowerCase() : existing.email;
    const emailChanged = nextEmail !== existing.email.toLowerCase();

    if (emailChanged) {
      const emailClashSnap = await this.db
        .collection('users')
        .where('email', '==', nextEmail)
        .limit(2)
        .get();
      const takenByOther = emailClashSnap.docs.some((doc) => doc.id !== uid);
      if (takenByOther) {
        throw new ApiError(
          409,
          'Ese correo electrónico ya está registrado en otra cuenta.',
          'EMAIL_TAKEN',
          { email: ['Ese correo electrónico ya está registrado en otra cuenta.'] }
        );
      }

      if (authService) {
        await authService.updateAuthEmail(uid, nextEmail);
      }
    }

    try {
      const updated = await this.db.runTransaction(async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
          throw new ApiError(404, 'Perfil de usuario no encontrado.', 'PROFILE_NOT_FOUND');
        }

        const current = userSnap.data() as UserProfile;
        if (current.deletedAt) {
          throw new ApiError(
            403,
            'Tu cuenta está desactivada. Restáurala antes de editar tu perfil.',
            'ACCOUNT_DEACTIVATED'
          );
        }

        const nextUsername = input.username ? input.username.trim().toLowerCase() : current.username;

        if (nextUsername !== current.username) {
          const newUsernameRef = this.db.collection('usernames').doc(nextUsername);
          const oldUsernameRef = this.db.collection('usernames').doc(current.username);
          const newUsernameSnap = await tx.get(newUsernameRef);

          if (newUsernameSnap.exists) {
            throw new ApiError(
              409,
              'Ese nombre de usuario ya está en uso. Elige otro.',
              'USERNAME_TAKEN',
              { username: ['Ese nombre de usuario ya está en uso. Elige otro.'] }
            );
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
        const nextProfile: UserProfile = {
          ...current,
          email: nextEmail,
          firstName,
          lastName,
          fullName: `${firstName} ${lastName}`.trim(),
          username: nextUsername,
          avatarUrl: input.avatarUrl ?? current.avatarUrl,
          updatedAt: new Date().toISOString(),
        };

        tx.set(userRef, nextProfile);
        return nextProfile;
      });

      return updated;
    } catch (err) {
      // Roll back Auth email if Firestore transaction failed (e.g. username collision)
      if (emailChanged && authService) {
        await authService.updateAuthEmail(uid, existing.email).catch(() => {});
      }
      throw err;
    }
  }

  // Soft delete user account: preserves data & username for 30 days so user can restore
  async softDeleteUserProfile(uid: string): Promise<UserProfile> {
    const userRef = this.db.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'Perfil de usuario no encontrado.', 'PROFILE_NOT_FOUND');
    }

    const now = new Date();
    const current = snap.data() as UserProfile;
    const updated: UserProfile = {
      ...current,
      isDeactivated: true,
      deletedAt: now.toISOString(),
      purgeAt: computePurgeAt(now),
      updatedAt: now.toISOString(),
    };

    await userRef.set(updated);
    return updated;
  }

  async restoreUserProfile(uid: string): Promise<UserProfile> {
    const userRef = this.db.collection('users').doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'Perfil de usuario no encontrado.', 'PROFILE_NOT_FOUND');
    }

    const current = snap.data() as UserProfile;
    if (current.purgeAt && Date.parse(current.purgeAt) <= Date.now()) {
      throw new ApiError(
        410,
        'El plazo de 30 días para restaurar tu cuenta ya expiró.',
        'RESTORE_WINDOW_EXPIRED'
      );
    }

    const updated: UserProfile = {
      ...current,
      isDeactivated: false,
      deletedAt: null,
      purgeAt: null,
      updatedAt: new Date().toISOString(),
    };

    await userRef.set(updated);
    return updated;
  }

  async createRoom(user: UserProfile, input: CreateRoomInput): Promise<StudyRoom> {
    const id = `crew-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const cleanWhitelist = Array.from(
      new Set((input.whitelist || []).map((w) => w.trim().toLowerCase().replace(/^@/, '')))
    );

    const room: StudyRoom = {
      id,
      name: input.name.trim(),
      description: (input.description || '').trim(),
      hostUid: user.uid,
      hostUsername: user.username,
      isPrivate: input.isPrivate ?? true,
      maxParticipants: input.maxParticipants ?? 12,
      participants: [user.uid],
      subchannels: [
        { id: 'general', name: 'general', createdBy: user.uid, createdAt: now, deletedAt: null, purgeAt: null },
        { id: 'apuntes', name: 'apuntes', createdBy: user.uid, createdAt: now, deletedAt: null, purgeAt: null },
        { id: 'dudas', name: 'dudas', createdBy: user.uid, createdAt: now, deletedAt: null, purgeAt: null },
      ],
      whitelistEnabled: Boolean(input.whitelistEnabled),
      whitelist: cleanWhitelist,
      scheduleMode: input.scheduleMode || 'free',
      scheduledStartAt:
        input.scheduleMode === 'scheduled' ? input.scheduledStartAt ?? now : null,
      scheduledEndAt:
        input.scheduleMode === 'scheduled' ? input.scheduledEndAt ?? null : null,
      meetingStatus: 'active',
      endedAt: null,
      deletedAt: null,
      purgeAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await this.db.collection('rooms').doc(id).set(room);
    return room;
  }

  async listUserRooms(uid: string): Promise<StudyRoom[]> {
    const snap = await this.db
      .collection('rooms')
      .where('participants', 'array-contains', uid)
      .get();

    return snap.docs
      .map((doc) => normalizeRoom({ ...(doc.data() as Partial<StudyRoom>), id: doc.id }))
      .filter((room) => !room.deletedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listDeletedUserRooms(uid: string): Promise<StudyRoom[]> {
    const snap = await this.db
      .collection('rooms')
      .where('hostUid', '==', uid)
      .get();

    const nowMs = Date.now();
    return snap.docs
      .map((doc) => normalizeRoom({ ...(doc.data() as Partial<StudyRoom>), id: doc.id }))
      .filter((room) => Boolean(room.deletedAt) && (!room.purgeAt || Date.parse(room.purgeAt) > nowMs))
      .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  }

  async getRoomById(roomId: string): Promise<StudyRoom | null> {
    const snap = await this.db.collection('rooms').doc(roomId).get();
    if (!snap.exists) return null;
    return normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
  }

  async updateRoom(roomId: string, uid: string, input: UpdateRoomInput): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }

    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.deletedAt) {
      throw new ApiError(404, 'Esta sala se encuentra en la papelera.', 'ROOM_DELETED');
    }
    if (current.hostUid !== uid) {
      throw new ApiError(
        403,
        'Solo el anfitrión de la sala puede modificar su configuración.',
        'FORBIDDEN_NOT_HOST'
      );
    }

    const nextMode = input.scheduleMode ?? current.scheduleMode;
    const nextStart =
      nextMode === 'free'
        ? null
        : input.scheduledStartAt !== undefined
          ? input.scheduledStartAt
          : current.scheduledStartAt ?? new Date().toISOString();
    const nextEnd =
      nextMode === 'free'
        ? null
        : input.scheduledEndAt !== undefined
          ? input.scheduledEndAt
          : current.scheduledEndAt;

    if (nextMode === 'scheduled' && !nextEnd) {
      throw new ApiError(
        400,
        'Define una hora de finalización para activar el horario programado.',
        'INVALID_SCHEDULE'
      );
    }

    const updated: StudyRoom = {
      ...current,
      name: input.name !== undefined ? input.name.trim() : current.name,
      description:
        input.description !== undefined ? input.description.trim() : current.description,
      isPrivate: input.isPrivate !== undefined ? input.isPrivate : current.isPrivate,
      maxParticipants:
        input.maxParticipants !== undefined ? input.maxParticipants : current.maxParticipants,
      whitelistEnabled:
        input.whitelistEnabled !== undefined ? input.whitelistEnabled : current.whitelistEnabled,
      whitelist:
        input.whitelist !== undefined
          ? Array.from(new Set(input.whitelist.map((w) => w.trim().toLowerCase().replace(/^@/, ''))))
          : current.whitelist,
      scheduleMode: nextMode,
      scheduledStartAt: nextStart,
      scheduledEndAt: nextEnd,
      updatedAt: new Date().toISOString(),
    };

    await roomRef.set(updated);
    return updated;
  }

  // Soft delete room (30 days retention in Trash before automatic physical deletion)
  async softDeleteRoom(roomId: string, uid: string): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }

    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.hostUid !== uid) {
      throw new ApiError(
        403,
        'Solo el anfitrión puede eliminar esta sala de estudio.',
        'FORBIDDEN_NOT_HOST'
      );
    }

    const now = new Date();
    const updated: StudyRoom = {
      ...current,
      meetingStatus: 'ended',
      endedAt: current.endedAt || now.toISOString(),
      deletedAt: now.toISOString(),
      purgeAt: computePurgeAt(now),
      updatedAt: now.toISOString(),
    };

    await roomRef.set(updated);
    return updated;
  }

  async restoreRoom(roomId: string, uid: string): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }

    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.hostUid !== uid) {
      throw new ApiError(403, 'Solo el anfitrión puede restaurar esta sala.', 'FORBIDDEN_NOT_HOST');
    }
    if (current.purgeAt && Date.parse(current.purgeAt) <= Date.now()) {
      throw new ApiError(
        410,
        'Han pasado más de 30 días y la sala ya expiró para restauración.',
        'RESTORE_WINDOW_EXPIRED'
      );
    }

    const updated: StudyRoom = {
      ...current,
      deletedAt: null,
      purgeAt: null,
      meetingStatus: 'active',
      endedAt: null,
      updatedAt: new Date().toISOString(),
    };

    await roomRef.set(updated);
    return updated;
  }

  async endMeeting(roomId: string, uid: string): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }
    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.hostUid !== uid) {
      throw new ApiError(
        403,
        'Solo el anfitrión puede terminar la reunión para todos.',
        'FORBIDDEN_NOT_HOST'
      );
    }

    const now = new Date().toISOString();
    const updated: StudyRoom = {
      ...current,
      meetingStatus: 'ended',
      endedAt: now,
      updatedAt: now,
    };
    await roomRef.set(updated);
    return updated;
  }

  async reopenMeeting(roomId: string, uid: string): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }
    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.hostUid !== uid) {
      throw new ApiError(403, 'Solo el anfitrión puede reabrir la reunión.', 'FORBIDDEN_NOT_HOST');
    }

    const now = new Date().toISOString();
    const updated: StudyRoom = {
      ...current,
      meetingStatus: 'active',
      endedAt: null,
      updatedAt: now,
    };
    await roomRef.set(updated);
    return updated;
  }

  async extendMeeting(roomId: string, uid: string, minutes: number): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    const snap = await roomRef.get();
    if (!snap.exists) {
      throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
    }
    const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
    if (current.hostUid !== uid) {
      throw new ApiError(
        403,
        'Solo el anfitrión puede extender la duración de la reunión.',
        'FORBIDDEN_NOT_HOST'
      );
    }

    const nowMs = Date.now();
    const baseMs =
      current.scheduledEndAt && Date.parse(current.scheduledEndAt) > nowMs
        ? Date.parse(current.scheduledEndAt)
        : nowMs;
    const nextEnd = new Date(baseMs + minutes * 60 * 1000).toISOString();
    const nowIso = new Date(nowMs).toISOString();

    const updated: StudyRoom = {
      ...current,
      scheduleMode: 'scheduled',
      scheduledStartAt: current.scheduledStartAt || nowIso,
      scheduledEndAt: nextEnd,
      meetingStatus: 'active',
      endedAt: null,
      updatedAt: nowIso,
    };
    await roomRef.set(updated);
    return updated;
  }

  async joinRoom(roomId: string, user: UserProfile): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) {
        throw new ApiError(404, 'No encontramos una sala con ese código.', 'ROOM_NOT_FOUND');
      }

      const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
      if (current.deletedAt) {
        throw new ApiError(404, 'Esta sala fue eliminada por su anfitrión.', 'ROOM_DELETED');
      }

      // Strict Whitelist Enforcement
      if (!isUserWhitelisted(current, user)) {
        throw new ApiError(
          403,
          'No estás en la lista blanca de esta reunión. Solicita al anfitrión que te agregue.',
          'FORBIDDEN_NOT_WHITELISTED'
        );
      }

      if (current.participants.includes(user.uid)) {
        return current;
      }

      if (current.participants.length >= current.maxParticipants) {
        throw new ApiError(409, 'La sala alcanzó su capacidad máxima.', 'ROOM_FULL');
      }

      const updated: StudyRoom = {
        ...current,
        participants: [...current.participants, user.uid],
        updatedAt: new Date().toISOString(),
      };
      tx.set(roomRef, updated);
      return updated;
    });
  }

  async addSubchannel(roomId: string, uid: string, name: string): Promise<StudyRoom> {
    const normalized = name.trim().toLowerCase();
    const roomRef = this.db.collection('rooms').doc(roomId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) {
        throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
      }
      const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
      if (current.deletedAt) {
        throw new ApiError(404, 'Esta sala está en la papelera.', 'ROOM_DELETED');
      }
      if (!current.participants.includes(uid)) {
        throw new ApiError(
          403,
          'Debes pertenecer a la sala para crear un subcanal.',
          'FORBIDDEN_NOT_PARTICIPANT'
        );
      }

      if (
        current.subchannels.some(
          (sub) => !sub.deletedAt && (sub.id === normalized || sub.name === normalized)
        )
      ) {
        throw new ApiError(
          409,
          `El subcanal #${normalized} ya existe en esta sala.`,
          'SUBCHANNEL_EXISTS'
        );
      }

      const activeCount = current.subchannels.filter((s) => !s.deletedAt).length;
      if (activeCount >= 20) {
        throw new ApiError(400, 'Máximo 20 subcanales activos por sala.', 'SUBCHANNEL_LIMIT');
      }

      const now = new Date().toISOString();
      const withoutOldDeleted = current.subchannels.filter((s) => s.id !== normalized);
      const updated: StudyRoom = {
        ...current,
        subchannels: [
          ...withoutOldDeleted,
          { id: normalized, name: normalized, createdBy: uid, createdAt: now, deletedAt: null, purgeAt: null },
        ],
        updatedAt: now,
      };
      tx.set(roomRef, updated);
      return updated;
    });
  }

  async softDeleteSubchannel(
    roomId: string,
    uid: string,
    subchannelId: string
  ): Promise<StudyRoom> {
    if (subchannelId === 'general') {
      throw new ApiError(400, 'El subcanal #general no se puede eliminar.', 'CANNOT_DELETE_GENERAL');
    }

    const roomRef = this.db.collection('rooms').doc(roomId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) throw new ApiError(404, 'Sala no encontrada.', 'ROOM_NOT_FOUND');

      const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
      const target = current.subchannels.find((s) => s.id === subchannelId && !s.deletedAt);
      if (!target) {
        throw new ApiError(404, 'Subcanal no encontrado.', 'SUBCHANNEL_NOT_FOUND');
      }

      if (current.hostUid !== uid && target.createdBy !== uid) {
        throw new ApiError(
          403,
          'Solo el anfitrión o el creador del subcanal puede eliminarlo.',
          'FORBIDDEN'
        );
      }

      const now = new Date();
      const updated: StudyRoom = {
        ...current,
        subchannels: current.subchannels.map((s) =>
          s.id === subchannelId
            ? { ...s, deletedAt: now.toISOString(), purgeAt: computePurgeAt(now) }
            : s
        ),
        updatedAt: now.toISOString(),
      };

      tx.set(roomRef, updated);
      return updated;
    });
  }

  async restoreSubchannel(
    roomId: string,
    uid: string,
    subchannelId: string
  ): Promise<StudyRoom> {
    const roomRef = this.db.collection('rooms').doc(roomId);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) throw new ApiError(404, 'Sala no encontrada.', 'ROOM_NOT_FOUND');

      const current = normalizeRoom({ ...(snap.data() as Partial<StudyRoom>), id: snap.id });
      const target = current.subchannels.find((s) => s.id === subchannelId && s.deletedAt);
      if (!target) {
        throw new ApiError(404, 'Subcanal eliminado no encontrado.', 'SUBCHANNEL_NOT_FOUND');
      }

      if (current.hostUid !== uid && target.createdBy !== uid) {
        throw new ApiError(
          403,
          'Solo el anfitrión o el creador del subcanal puede restaurarlo.',
          'FORBIDDEN'
        );
      }
      if (target.purgeAt && Date.parse(target.purgeAt) <= Date.now()) {
        throw new ApiError(410, 'El plazo de 30 días de restauración expiró.', 'RESTORE_WINDOW_EXPIRED');
      }

      const updated: StudyRoom = {
        ...current,
        subchannels: current.subchannels.map((s) =>
          s.id === subchannelId ? { ...s, deletedAt: null, purgeAt: null } : s
        ),
        updatedAt: new Date().toISOString(),
      };

      tx.set(roomRef, updated);
      return updated;
    });
  }

  async getRoomMessages(roomId: string, limit = 50, subchannel?: string): Promise<ChatMessage[]> {
    const snap = await this.db
      .collection('rooms')
      .doc(roomId)
      .collection('messages')
      .orderBy('createdAt', 'asc')
      .limitToLast(Math.min(Math.max(limit, 1), 100))
      .get();

    const all = snap.docs.map((doc) => doc.data() as ChatMessage);
    if (!subchannel) return all;
    return all.filter((msg) => (msg.subchannel || 'general') === subchannel);
  }

  // Automatic 30-day physical purge of soft-deleted rooms, subchannels, and deactivated user accounts
  async purgeExpiredSoftDeletes(
    authService: AuthService,
    nowIso = new Date().toISOString()
  ): Promise<PurgeSummary> {
    const nowMs = Date.parse(nowIso);
    let purgedRooms = 0;
    let purgedSubchannels = 0;
    let purgedUsers = 0;

    // 1. Purge expired soft-deleted rooms & expired subchannels inside active rooms
    const roomsSnap = await this.db.collection('rooms').get();
    for (const doc of roomsSnap.docs) {
      const room = normalizeRoom({ ...(doc.data() as Partial<StudyRoom>), id: doc.id });
      if (room.deletedAt && room.purgeAt && Date.parse(room.purgeAt) <= nowMs) {
        const msgsSnap = await doc.ref.collection('messages').get();
        const batch = this.db.batch();
        msgsSnap.docs.forEach((m) => batch.delete(m.ref));
        batch.delete(doc.ref);
        await batch.commit();
        purgedRooms += 1;
        continue;
      }

      const expiredSubs = room.subchannels.filter(
        (s) => s.deletedAt && s.purgeAt && Date.parse(s.purgeAt) <= nowMs
      );
      if (expiredSubs.length > 0) {
        const remainingSubs = room.subchannels.filter(
          (s) => !(s.deletedAt && s.purgeAt && Date.parse(s.purgeAt) <= nowMs)
        );
        await doc.ref.update({ subchannels: remainingSubs, updatedAt: nowIso });
        purgedSubchannels += expiredSubs.length;
      }
    }

    // 2. Purge expired deactivated user accounts (> 30 days) from Firestore + Firebase Auth
    const usersSnap = await this.db.collection('users').where('isDeactivated', '==', true).get();
    for (const doc of usersSnap.docs) {
      const profile = doc.data() as UserProfile;
      if (profile.deletedAt && profile.purgeAt && Date.parse(profile.purgeAt) <= nowMs) {
        await this.db.runTransaction(async (tx) => {
          if (profile.username) {
            tx.delete(this.db.collection('usernames').doc(profile.username));
          }
          tx.delete(doc.ref);
        });
        try {
          await authService.revokeUserSessions(profile.uid);
          await authService.deleteAuthUser(profile.uid);
        } catch {
          // Ignore if already deleted from Firebase Auth
        }
        purgedUsers += 1;
      }
    }

    return { purgedRooms, purgedSubchannels, purgedUsers };
  }
}
