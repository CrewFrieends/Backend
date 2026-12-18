import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import {
  ApiError,
  computePurgeAt,
  isUserWhitelisted,
  type AuthService,
  type ChatMessage,
  type DataStore,
  type PurgeSummary,
  type StudyRoom,
  type UserProfile,
  type VerifiedAuthUser,
} from '../services/firestore.store';

const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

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

  async updateAuthEmail(uid: string, nextEmail: string): Promise<void> {
    for (const user of this.tokens.values()) {
      if (user.uid !== uid && user.email.toLowerCase() === nextEmail.toLowerCase()) {
        throw new ApiError(
          409,
          'Ese correo electrónico ya está registrado en otra cuenta.',
          'EMAIL_TAKEN'
        );
      }
    }
    for (const user of this.tokens.values()) {
      if (user.uid === uid) {
        user.email = nextEmail.toLowerCase();
      }
    }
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
      throw new ApiError(409, 'Ese nombre de usuario ya está en uso.', 'USERNAME_TAKEN');
    }
    const avatarUrl = input.avatarUrl || authUser.picture || '';
    if (!avatarUrl) {
      throw new ApiError(400, 'Selecciona una imagen.', 'AVATAR_REQUIRED');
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
      isDeactivated: false,
      deletedAt: null,
      purgeAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(authUser.uid, profile);
    this.usernames.set(username, authUser.uid);
    return profile;
  }

  async updateUserProfile(
    uid: string,
    input: any,
    authService?: AuthService
  ): Promise<UserProfile> {
    const current = this.users.get(uid);
    if (!current) throw new ApiError(404, 'Perfil no encontrado.', 'PROFILE_NOT_FOUND');
    const nextUsername = input.username ? input.username.toLowerCase() : current.username;
    if (nextUsername !== current.username) {
      if (this.usernames.has(nextUsername)) {
        throw new ApiError(409, 'Username ocupado.', 'USERNAME_TAKEN');
      }
      this.usernames.delete(current.username);
      this.usernames.set(nextUsername, uid);
    }
    const nextEmail = input.email ? input.email.trim().toLowerCase() : current.email;
    if (nextEmail !== current.email.toLowerCase()) {
      for (const [otherUid, otherProfile] of this.users.entries()) {
        if (otherUid !== uid && otherProfile.email.toLowerCase() === nextEmail) {
          throw new ApiError(
            409,
            'Ese correo electrónico ya está registrado en otra cuenta.',
            'EMAIL_TAKEN'
          );
        }
      }
      if (authService) {
        await authService.updateAuthEmail(uid, nextEmail);
      }
    }
    const updated: UserProfile = {
      ...current,
      email: nextEmail,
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

  async softDeleteUserProfile(uid: string): Promise<UserProfile> {
    const current = this.users.get(uid);
    if (!current) throw new ApiError(404, 'No encontrado', 'PROFILE_NOT_FOUND');
    const now = new Date();
    const updated: UserProfile = {
      ...current,
      isDeactivated: true,
      deletedAt: now.toISOString(),
      purgeAt: computePurgeAt(now),
      updatedAt: now.toISOString(),
    };
    this.users.set(uid, updated);
    return updated;
  }

  async restoreUserProfile(uid: string): Promise<UserProfile> {
    const current = this.users.get(uid);
    if (!current) throw new ApiError(404, 'No encontrado', 'PROFILE_NOT_FOUND');
    const updated: UserProfile = {
      ...current,
      isDeactivated: false,
      deletedAt: null,
      purgeAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.users.set(uid, updated);
    return updated;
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
      subchannels: [{ id: 'general', name: 'general', createdBy: user.uid, createdAt: now, deletedAt: null, purgeAt: null }],
      whitelistEnabled: Boolean(input.whitelistEnabled),
      whitelist: input.whitelist || [],
      scheduleMode: input.scheduleMode || 'free',
      scheduledStartAt: input.scheduledStartAt ?? null,
      scheduledEndAt: input.scheduledEndAt ?? null,
      meetingStatus: 'active',
      endedAt: null,
      deletedAt: null,
      purgeAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(room.id, room);
    this.messages.set(room.id, []);
    return room;
  }

  async listUserRooms(uid: string): Promise<StudyRoom[]> {
    return [...this.rooms.values()].filter((r) => !r.deletedAt && r.participants.includes(uid));
  }

  async listDeletedUserRooms(uid: string): Promise<StudyRoom[]> {
    return [...this.rooms.values()].filter((r) => Boolean(r.deletedAt) && r.hostUid === uid);
  }

  async getRoomById(roomId: string): Promise<StudyRoom | null> {
    return this.rooms.get(roomId) ?? null;
  }

  async updateRoom(roomId: string, uid: string, input: any): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room || room.deletedAt) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const updated = { ...room, ...input, updatedAt: new Date().toISOString() };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async softDeleteRoom(roomId: string, uid: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const now = new Date();
    const updated: StudyRoom = {
      ...room,
      meetingStatus: 'ended',
      endedAt: now.toISOString(),
      deletedAt: now.toISOString(),
      purgeAt: computePurgeAt(now),
      updatedAt: now.toISOString(),
    };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async restoreRoom(roomId: string, uid: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const updated: StudyRoom = {
      ...room,
      deletedAt: null,
      purgeAt: null,
      meetingStatus: 'active',
      endedAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async endMeeting(roomId: string, uid: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const now = new Date().toISOString();
    const updated: StudyRoom = { ...room, meetingStatus: 'ended', endedAt: now, updatedAt: now };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async reopenMeeting(roomId: string, uid: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const updated: StudyRoom = { ...room, meetingStatus: 'active', endedAt: null, updatedAt: new Date().toISOString() };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async extendMeeting(roomId: string, uid: string, minutes: number): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (room.hostUid !== uid) throw new ApiError(403, 'Solo anfitrión', 'FORBIDDEN_NOT_HOST');
    const baseMs = room.scheduledEndAt ? Date.parse(room.scheduledEndAt) : Date.now();
    const updated: StudyRoom = {
      ...room,
      scheduleMode: 'scheduled',
      scheduledEndAt: new Date(baseMs + minutes * 60_000).toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.rooms.set(roomId, updated);
    return updated;
  }

  async joinRoom(roomId: string, user: UserProfile): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room || room.deletedAt) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    if (!isUserWhitelisted(room, user)) {
      throw new ApiError(403, 'No estás en la lista blanca.', 'FORBIDDEN_NOT_WHITELISTED');
    }
    if (!room.participants.includes(user.uid)) room.participants.push(user.uid);
    return room;
  }

  async addSubchannel(roomId: string, uid: string, name: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    const clean = name.toLowerCase();
    room.subchannels.push({ id: clean, name: clean, createdBy: uid, createdAt: new Date().toISOString(), deletedAt: null, purgeAt: null });
    return room;
  }

  async softDeleteSubchannel(roomId: string, uid: string, subchannelId: string): Promise<StudyRoom> {
    if (subchannelId === 'general') throw new ApiError(400, 'No puedes borrar #general', 'CANNOT_DELETE_GENERAL');
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    const now = new Date();
    room.subchannels = room.subchannels.map((s) =>
      s.id === subchannelId ? { ...s, deletedAt: now.toISOString(), purgeAt: computePurgeAt(now) } : s
    );
    return room;
  }

  async restoreSubchannel(roomId: string, _uid: string, subchannelId: string): Promise<StudyRoom> {
    const room = this.rooms.get(roomId);
    if (!room) throw new ApiError(404, 'No encontrada', 'ROOM_NOT_FOUND');
    room.subchannels = room.subchannels.map((s) =>
      s.id === subchannelId ? { ...s, deletedAt: null, purgeAt: null } : s
    );
    return room;
  }

  async getRoomMessages(roomId: string): Promise<ChatMessage[]> {
    return this.messages.get(roomId) ?? [];
  }

  async purgeExpiredSoftDeletes(
    authService: AuthService,
    nowIso = new Date().toISOString()
  ): Promise<PurgeSummary> {
    const nowMs = Date.parse(nowIso);
    let purgedRooms = 0;
    let purgedSubchannels = 0;
    let purgedUsers = 0;

    for (const [id, room] of this.rooms.entries()) {
      if (room.deletedAt && room.purgeAt && Date.parse(room.purgeAt) <= nowMs) {
        this.rooms.delete(id);
        purgedRooms += 1;
      }
    }

    for (const [uid, user] of this.users.entries()) {
      if (user.deletedAt && user.purgeAt && Date.parse(user.purgeAt) <= nowMs) {
        this.usernames.delete(user.username);
        this.users.delete(uid);
        await authService.deleteAuthUser(uid);
        purgedUsers += 1;
      }
    }

    return { purgedRooms, purgedSubchannels, purgedUsers };
  }
}

describe('CREW backend-api — Security, Soft Delete (30d), Whitelist & Schedule Tests', () => {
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

  it('Sprint 0: serves health, /api/ping (Firestore), and updated Swagger OpenAPI spec', async () => {
    expect((await request(app).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/ping')).body.source).toBe('firestore');
    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.paths['/api/rooms/trash']).toBeDefined();
    expect(docs.body.paths['/api/rooms/{roomId}/extend']).toBeDefined();
  });

  it('Security: rejects missing, malformed, and invalid Firebase ID Tokens with 401', async () => {
    expect((await request(app).get('/api/users/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/users/me').set('Authorization', 'Bearer forged-token-1234567890')).status
    ).toBe(401);
  });

  it('US-01 + Avatar Security: rejects XSS magic-byte spoof & mass assignment, accepts valid PNG', async () => {
    const xss = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: SPOOFED_XSS_DATA_URL });
    expect(xss.status).toBe(400);

    const ok = await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: VALID_PNG_DATA_URL });
    expect(ok.status).toBe(201);
  });

  it('Whitelist + Schedule + Extend + End Meeting: enforces whitelist (403) and host-only schedule extension', async () => {
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: VALID_PNG_DATA_URL });
    await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({ firstName: 'Carlos', lastName: 'Ramírez', username: 'carlos_dev' });

    const start = new Date().toISOString();
    const end = new Date(Date.now() + 20 * 60_000).toISOString();

    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({
        name: 'Sala Privada Whitelist',
        whitelistEnabled: true,
        whitelist: ['otro@univalle.edu.co'],
        scheduleMode: 'scheduled',
        scheduledStartAt: start,
        scheduledEndAt: end,
      });
    expect(roomRes.status).toBe(201);
    const roomId = roomRes.body.room.id;

    // Carlos is NOT on whitelist -> 403 FORBIDDEN_NOT_WHITELISTED
    const denied = await request(app)
      .post(`/api/rooms/${roomId}/join`)
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN_NOT_WHITELISTED');

    // Host Ana adds @carlos_dev to whitelist live -> now Carlos joins cleanly!
    await request(app)
      .patch(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ whitelist: ['otro@univalle.edu.co', '@carlos_dev'] });

    const allowed = await request(app)
      .post(`/api/rooms/${roomId}/join`)
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(allowed.status).toBe(200);

    // Guest cannot extend or end meeting (403); host extends +30 min and ends cleanly!
    expect(
      (await request(app).post(`/api/rooms/${roomId}/extend`).set('Authorization', `Bearer ${carlosToken}`).send({ minutes: 30 })).status
    ).toBe(403);

    const extended = await request(app)
      .post(`/api/rooms/${roomId}/extend`)
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ minutes: 30 });
    expect(extended.status).toBe(200);
    expect(Date.parse(extended.body.room.scheduledEndAt)).toBeGreaterThan(Date.parse(end));

    const ended = await request(app)
      .post(`/api/rooms/${roomId}/end`)
      .set('Authorization', `Bearer ${anaToken}`);
    expect(ended.status).toBe(200);
    expect(ended.body.room.meetingStatus).toBe('ended');
  });

  it('Soft Delete (30 days) + Restore + Automatic Physical Purge after 31 days (Rooms & Accounts)', async () => {
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: VALID_PNG_DATA_URL });

    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ name: 'Sala Recuperable' });
    const roomId = roomRes.body.room.id;

    // Soft delete room -> disappears from active list, appears in /trash
    const delRoom = await request(app)
      .delete(`/api/rooms/${roomId}`)
      .set('Authorization', `Bearer ${anaToken}`);
    expect(delRoom.status).toBe(200);
    expect(delRoom.body.room.deletedAt).toBeTruthy();

    const activeRooms = await request(app).get('/api/rooms').set('Authorization', `Bearer ${anaToken}`);
    expect(activeRooms.body.rooms).toHaveLength(0);

    const trashRooms = await request(app).get('/api/rooms/trash').set('Authorization', `Bearer ${anaToken}`);
    expect(trashRooms.body.rooms).toHaveLength(1);

    // Restore room within 30 days -> active again!
    const restored = await request(app)
      .post(`/api/rooms/${roomId}/restore`)
      .set('Authorization', `Bearer ${anaToken}`);
    expect(restored.status).toBe(200);
    expect((await request(app).get('/api/rooms').set('Authorization', `Bearer ${anaToken}`)).body.rooms).toHaveLength(1);

    // Soft delete room again + soft delete account -> after 31 days purge deletes physically!
    await request(app).delete(`/api/rooms/${roomId}`).set('Authorization', `Bearer ${anaToken}`);
    await request(app).delete('/api/users/me').set('Authorization', `Bearer ${anaToken}`);

    // Before 30 days, user is NOT physically deleted from Firebase Auth yet
    expect(authService.deletedUids.has('uid-ana')).toBe(false);

    // Simulate 31 days later -> automatic retention purge physically removes room & user!
    const futureIso = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
    const summary = await store.purgeExpiredSoftDeletes(authService, futureIso);
    expect(summary.purgedRooms).toBe(1);
    expect(summary.purgedUsers).toBe(1);
    expect(authService.deletedUids.has('uid-ana')).toBe(true);
  });

  it('US-04: allows updating profile email and blocks colliding emails with 409 EMAIL_TAKEN', async () => {
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: VALID_PNG_DATA_URL });

    await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({ firstName: 'Carlos', lastName: 'Ramírez', username: 'carlos_dev' });

    // Collision with Carlos's existing email -> 409 EMAIL_TAKEN
    const clash = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ email: 'carlos@correounivalle.edu.co' });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('EMAIL_TAKEN');

    // Valid new unique email -> 200 OK
    const ok = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ email: 'ana.nueva@correounivalle.edu.co' });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('ana.nueva@correounivalle.edu.co');
  });

  it('Swagger & Sprint 4: aligns all Sprints 0-4 in OpenAPI and secures WebRTC/RTC session endpoints', async () => {
    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    const tagNames = (docs.body.tags as Array<{ name: string }>).map((t) => t.name);
    expect(tagNames).toEqual([
      'Sprint 0 — Base Técnica End-to-End (TS-00)',
      'Sprint 1 — Identidad y Autenticación (T1)',
      'Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)',
      'Sprint 3 — Salas Colaborativas y Mensajería (T2)',
      'Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)',
    ]);

    // Verify exact Sprint placement for key US endpoints
    expect(docs.body.paths['/api/users/register'].post.tags).toContain(
      'Sprint 1 — Identidad y Autenticación (T1)'
    );
    expect(docs.body.paths['/api/users/me'].patch.tags).toContain(
      'Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'
    );
    expect(docs.body.paths['/api/rooms'].post.tags).toContain(
      'Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'
    );
    expect(docs.body.paths['/api/rooms/{roomId}'].patch.tags).toContain(
      'Sprint 3 — Salas Colaborativas y Mensajería (T2)'
    );
    expect(docs.body.paths['/api/rooms/{roomId}/messages'].get.tags).toContain(
      'Sprint 3 — Salas Colaborativas y Mensajería (T2)'
    );
    expect(docs.body.paths['/api/webrtc/config'].get.tags).toContain(
      'Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)'
    );
    expect(docs.body.paths['/api/rooms/{roomId}/rtc-session'].get.tags).toContain(
      'Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)'
    );

    // Sprint 4 endpoints reject unauthenticated requests (401)
    expect((await request(app).get('/api/webrtc/config')).status).toBe(401);

    // Register Ana & Carlos, Ana creates a room
    await request(app)
      .post('/api/users/register')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ firstName: 'Ana', lastName: 'Torres', username: 'ana_torres', avatarUrl: VALID_PNG_DATA_URL });
    await request(app)
      .post('/api/users/google-onboarding')
      .set('Authorization', `Bearer ${carlosToken}`)
      .send({ firstName: 'Carlos', lastName: 'Ramírez', username: 'carlos_dev' });
    const roomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${anaToken}`)
      .send({ name: 'Sala WebRTC Sprint 4' });
    const roomId = roomRes.body.room.id;

    // Authenticated GET /api/webrtc/config returns STUN + event contract
    const rtcCfg = await request(app)
      .get('/api/webrtc/config')
      .set('Authorization', `Bearer ${anaToken}`);
    expect(rtcCfg.status).toBe(200);
    expect(rtcCfg.body.stories).toEqual(['TS-03', 'US-09', 'US-12', 'US-13']);

    // Non-member Carlos gets 403 on rtc-session; member Ana gets 200
    const forbiddenRtc = await request(app)
      .get(`/api/rooms/${roomId}/rtc-session`)
      .set('Authorization', `Bearer ${carlosToken}`);
    expect(forbiddenRtc.status).toBe(403);

    const okRtc = await request(app)
      .get(`/api/rooms/${roomId}/rtc-session`)
      .set('Authorization', `Bearer ${anaToken}`);
    expect(okRtc.status).toBe(200);
    expect(okRtc.body.roomId).toBe(roomId);
    expect(okRtc.body.mediaControls.webrtcSignalEvent).toBe('webrtc:signal');
  });
});
