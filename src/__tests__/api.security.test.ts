import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  ApiError,
  type AuthService,
  type ChatMessage,
  type DataStore,
  type StudyRoom,
  type UserProfile,
  type VerifiedAuthUser,
} from '../services/firestore.store';

// Valid minimal 1x1 PNG with genuine PNG magic bytes
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Spoofed PNG header containing SVG/XSS payload (invalid binary magic bytes!)
const SPOOFED_XSS_DATA_URL =
  'data:image/png;base64,' + Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');

class FakeAuthService implements AuthService {
  public revokedUids = new Set<string>();
  public deletedUids = new Set<string>();
  private tokens = new Map<string, VerifiedAuthUser>([
    [
      'valid-firebase-token-user-ana-123456',
      {
        uid: 'uid-ana',
        email: 'ana@correounivalle.edu.co',
        emailVerified: true,
        provider: 'password',
      },
    ],
    [
      'valid-firebase-token-google-carlos-123456',
      {
        uid: 'uid-carlos',
        email: 'carlos@correounivalle.edu.co',
        emailVerified: true,
        provider: 'google.com',
        name: 'Carlos Ramírez',
        picture: 'https://lh3.googleusercontent.com/a/fake-avatar-photo',
      },
    ],
  ]);

  async verifyIdToken(idToken: string): Promise<VerifiedAuthUser> {
    const user = this.tokens.get(idToken);
    if (!user) {
      throw new ApiError(401, 'Token de autenticación inválido o corrupto.', 'INVALID_TOKEN');
    }
    if (this.revokedUids.has(user.uid)) {
      throw new ApiError(401, 'Tu sesión fue revocada. Inicia sesión nuevamente.', 'TOKEN_REVOKED');
    }
    return user;
  }

  async revokeUserSessions(uid: string): Promise<void> {
    this.revokedUids.add(uid);
  }

  async deleteAuthUser(uid: string): Promise<void> {
    this.deletedUids.add(uid);
  }
}

class InMemoryTestStore implements DataStore {
  private users = new Map<string, UserProfile>();
  private usernames = new Map<string, string>();
  private rooms = new Map<string, StudyRoom>();
  private messages = new Map<string, ChatMessage[]>();

  async pingFirestore() {
    return {
      status: 'ok' as const,
      source: 'firestore' as const,
      message: 'CREW API ↔ Firestore operativo',
      projectId: 'crew-test-project',
      timestamp: new Date().toISOString(),
    };
  }

  async isUsernameAvailable(username: string): Promise<boolean> {
    return !this.usernames.has(username.toLowerCase());
  }

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    return this.users.get(uid) ?? null;
  }

  async createUserProfile(authUser: VerifiedAuthUser, input: any): Promise<UserProfile> {
    const username = input.username.toLowerCase();
    if (this.users.has(authUser.uid)) {
      throw new ApiError(409, 'Tu perfil ya fue registrado anteriormente.', 'PROFILE_EXISTS');
    }
    if (this.usernames.has(username)) {
      throw new ApiError(409, 'Ese nombre de usuario ya está en uso. Elige otro.', 'USERNAME_TAKEN');
    }
    const avatarUrl = input.avatarUrl || authUser.picture || '';
    if (!avatarUrl) {
      throw new ApiError(400, 'Selecciona una imagen para crear tu identidad en CREW.', 'AVATAR_REQUIRED');
    }
    const now = new Date().toISOString();
    const profile: UserProfile = {
      uid: authUser.uid,
      email: authUser.email,
      firstName: input.firstName,
      lastName: input.lastName,
      fullName: `${input.firstName} ${input.lastName}`,
      username,
      avatarUrl,
      authProvider: authUser.provider,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(authUser.uid, profile);
    this.usernames.set(username, authUser.uid);
    return profile;
  }

  async updateUserProfile(uid: string, input: any): Promise<UserProfile> {
    const current = this.users.get(uid);
    if (!current) throw new ApiError(404, 'Perfil no encontrado.', 'PROFILE_NOT_FOUND');
    const nextUsername = input.username ? input.username.toLowerCase() : current.username;
    if (nextUsername !== current.username) {
      if (this.usernames.has(nextUsername)) {
        throw new ApiError(409, 'Ese nombre de usuario ya está en uso.', 'USERNAME_TAKEN');
      }
      this.usernames.delete(current.username);
      this.usernames.set(nextUsername, uid);
    }
    const updated: UserProfile = {
      ...current,
      firstName: input.firstName ?? current.firstName,
      lastName: input.lastName ?? current.lastName,
      fullName: `${input.firstName ?? current.firstName} ${input.lastName ?? current.lastName}`,
      username: nextUsername,
      avatarUrl: input.avatarUrl ?? current.avatarUrl,
      updatedAt: new Date().toISOString(),
    };
    this.users.set(uid, updated);
    return updated;
  }

  async deleteUserProfile(uid: string): Promise<void> {
    const current = this.users.get(uid);
    if (current) {
      this.usernames.delete(current.username);
      this.users.delete(uid);
    }
  }

  async createRoom(user: UserProfile, input: any): Promise<StudyRoom> {
    const now = new Date().toISOString();
    const room: StudyRoom = {
      id: `crew-room-${this.rooms.size + 1}`,
      name: input.name,
      description: input.description || '',
      hostUid: user.uid,
      hostUsername: user.username,
      isPrivate: input.isPrivate ?? true,
      maxParticipants: input.maxParticipants ?? 12,
      participants: [user.uid],
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(room.id, room);
    this.messages.set(room.id, []);
    return room;
  }

  async listUserRooms(uid: string): Promise<StudyRoom[]> {
    return [...this.rooms.values()].filter((r) => r.participants.includes(uid));
  }

  async getRoomById(roomId: string): Promise<StudyRoom | null> {
    return this.rooms.get(roomId) ?? null;
  }

  async updateRoom(roomId: string, uid: string, input: any): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const updated = { ...room, ...input, updatedAt: new Date().toISOString() };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async deleteRoom(roomId: string, uid: string): Promise<void> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    this.rooms.delete(roomId);
  }

  async joinRoom(roomId: string, uid: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (!room.participants.includes(uid)) {
      room.participants.push(uid);
    }
    return room;
  }

  async getRoomMessages(roomId: string): Promise<ChatMessage[]> {
    return this.messages.get(roomId) ?? [];
  }
}

describe('CREW backend-api — Security & Sprint 0/1/2/3 Contract Tests', () => {
  let authService: FakeAuthService;
  let store: InMemoryTestStore;
  let app: ReturnType<typeof createApp>;

  const anaToken = 'valid-firebase-token-user-ana-123456';
  const carlosToken = 'valid-firebase-token-google-carlos-123456';

  beforeEach(() => {
    authService = new FakeAuthService();
    store = new InMemoryTestStore();
    app = createApp({ authService, store });
  });

  it('Sprint 0: serves health, /api/ping (Firestore), and Swagger OpenAPI spec', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-powered-by']).toBeUndefined();

    const ping = await request(app).get('/api/ping');
    expect(ping.status).toBe(200);
    expect(ping.body.source).toBe('firestore');

    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.0.3');
    expect(docs.body.components.securitySchemes.BearerAuth.type).toBe('http');
  });

  it('Security: rejects missing, malformed, and invalid Firebase ID Tokens with 401', async () => {
    expect((await request(app).get('/api/users/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/users/me').set('Authorization', 'Basic abc')).status
    ).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/users/me')
          .set('Authorization', 'Bearer forged-token-not-signed-by-firebase')
      ).status
    ).toBe(401);
  });

  it('US-01 + Avatar Security: rejects spoofed SVG/XSS payloads & mass assignment, accepts valid PNG', async () => {
    // 1. Spoofed XSS payload disguised as PNG fails magic-bytes validation
    const xssRes = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: SPOOFED_XSS_DATA_URL,
      });
    expect(xssRes.status).toBe(400);
    expect(xssRes.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Mass assignment injection (sending forged uid/role) is rejected by strict Zod schema
    const massAssignRes = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        uid: 'forged-admin-uid',
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: VALID_PNG_DATA_URL,
      });
    expect(massAssignRes.status).toBe(400);

    // 3. Valid registration succeeds and binds uid/email strictly from verified Firebase token
    const okRes = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: VALID_PNG_DATA_URL,
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.user.uid).toBe('uid-ana');
    expect(okRes.body.user.email).toBe('ana@correounivalle.edu.co');
    expect(okRes.body.user.username).toBe('ana_torres');
  });

  it('US-02 + Atomic Username Uniqueness: enforces unique username on Google onboarding', async () => {
    // Ana takes "ana_torres"
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: VALID_PNG_DATA_URL,
      });

    // Carlos signs in with Google -> /api/users/me returns 404 PROFILE_INCOMPLETE
    const beforeOnboarding = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(beforeOnboarding.status).toBe(404);
    expect(beforeOnboarding.body.error.code).toBe('PROFILE_INCOMPLETE');

    // Carlos tries taking Ana's username -> 409 USERNAME_TAKEN
    const dup = await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({
        firstName: 'Carlos',
        lastName: 'Ramírez',
        username: 'ana_torres',
      });
    expect(dup.status).toBe(409);

    // Carlos picks unique username -> succeeds using verified Google avatar
    const ok = await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({
        firstName: 'Carlos',
        lastName: 'Ramírez',
        username: 'carlos_dev',
      });
    expect(ok.status).toBe(201);
    expect(ok.body.user.username).toBe('carlos_dev');
    expect(ok.body.user.avatarUrl).toContain('lh3.googleusercontent.com');
  });

  it('US-03 Logout Revocation: revokes Firebase session server-side and rejects subsequent requests', async () => {
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: VALID_PNG_DATA_URL,
      });

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${anaToken}`);
    expect(logoutRes.status).toBe(200);

    // Token is now revoked and rejected with 401
    const afterLogout = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${anaToken}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('TOKEN_REVOKED');
  });

  it('US-04, US-05, US-06, US-07, US-11: enforces host-only room control, chat isolation, and account deletion', async () => {
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        firstName: 'Ana',
        lastName: 'Torres',
        username: 'ana_torres',
        avatarUrl: VALID_PNG_DATA_URL,
      });

    await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({
        firstName: 'Carlos',
        lastName: 'Ramírez',
        username: 'carlos_dev',
      });

    // Ana creates a study room
    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ name: 'Proyecto Integrador I', description: 'Sprint 1' });
    expect(roomRes.status).toBe(201);
    const roomId = roomRes.body.room.id;

    // Non-participant Carlos cannot read room chat history (403)
    const unauthHistory = await request(app)
      .get(`/api/rooms/${roomId}/messages`)
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(unauthHistory.status).toBe(403);

    // Carlos joins room, then tries to edit/delete it -> 403 host-only!
    await request(app)
      .post(`/api/rooms/${roomId}/join`)
      .set('Authorization', `Bearer ${carlosToken}`);

    const editByGuest = await request(app)
      .patch(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({ name: 'Hacked Room' });
    expect(editByGuest.status).toBe(403);

    const deleteByGuest = await request(app)
      .delete(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(deleteByGuest.status).toBe(403);

    // Carlos deletes his own account (US-05) -> frees username and deletes Firebase Auth account
    const delUser = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(delUser.status).toBe(200);
    expect(authService.deletedUids.has('uid-carlos')).toBe(true);

    const usernameFreeAgain = await request(app).get('/api/users/check-username/carlos_dev');
    expect(usernameFreeAgain.body.available).toBe(true);
  });
});
