import { Router } from 'express';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  createRoomSchema,
  createSubchannelSchema,
  extendRoomSchema,
  roomIdParamSchema,
  subchannelParamSchema,
  updateRoomSchema,
} from '../schemas/room.schemas';
import {
  ApiError,
  SOFT_DELETE_RETENTION_DAYS,
  type DataStore,
} from '../services/firestore.store';
import { DEFAULT_WEBRTC_STUN_SERVERS } from './system.routes';

export function createRoomRouter(
  store: DataStore,
  requireAuth: ReturnType<typeof import('../middleware/auth.middleware').createAuthMiddleware>
): Router {
  const router = Router();

  // US-06: List active (non-deleted) rooms where user is host or participant
  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const rooms = await store.listUserRooms(req.authUser!.uid);
      res.status(200).json({ rooms });
    } catch (err) {
      next(err);
    }
  });

  // List soft-deleted rooms owned by the authenticated host (30-day trash)
  router.get('/trash', requireAuth, async (req, res, next) => {
    try {
      const rooms = await store.listDeletedUserRooms(req.authUser!.uid);
      res.status(200).json({ rooms, retentionDays: SOFT_DELETE_RETENTION_DAYS });
    } catch (err) {
      next(err);
    }
  });

  // US-06: Create a private study room (supports optional whitelist & schedule)
  router.post('/', requireAuth, validateBody(createRoomSchema), async (req, res, next) => {
    try {
      const profile = await store.getUserProfile(req.authUser!.uid);
      if (!profile || profile.deletedAt) {
        throw new ApiError(
          403,
          'Completa tu perfil activo antes de crear una sala.',
          'PROFILE_INCOMPLETE'
        );
      }
      const room = await store.createRoom(profile, req.body);
      res.status(201).json({ room });
    } catch (err) {
      next(err);
    }
  });

  // Get room details
  router.get('/:roomId', requireAuth, validateParams(roomIdParamSchema), async (req, res, next) => {
    try {
      const roomId = String(req.params.roomId);
      const room = await store.getRoomById(roomId);
      if (!room || room.deletedAt) {
        throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
      }
      res.status(200).json({ room });
    } catch (err) {
      next(err);
    }
  });

  // US-07: Edit room name, whitelist, or live schedule (strictly host-only)
  router.patch(
    '/:roomId',
    requireAuth,
    validateParams(roomIdParamSchema),
    validateBody(updateRoomSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.updateRoom(roomId, req.authUser!.uid, req.body);
        res.status(200).json({ room });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-07: Soft delete room (30-day recovery window before permanent purge, host-only)
  router.delete(
    '/:roomId',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const deleted = await store.softDeleteRoom(roomId, req.authUser!.uid);
        res.status(200).json({
          message: `Sala movida a la papelera (eliminado lógico). Podrás restaurarla durante ${SOFT_DELETE_RETENTION_DAYS} días antes de su borrado definitivo.`,
          room: deleted,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // Restore soft-deleted room within 30 days (host-only)
  router.post(
    '/:roomId/restore',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.restoreRoom(roomId, req.authUser!.uid);
        res.status(200).json({ message: 'Sala restaurada correctamente.', room });
      } catch (err) {
        next(err);
      }
    }
  );

  // End active meeting for all participants (host-only)
  router.post(
    '/:roomId/end',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.endMeeting(roomId, req.authUser!.uid);
        res.status(200).json({ message: 'Reunión finalizada para todos los integrantes.', room });
      } catch (err) {
        next(err);
      }
    }
  );

  // Reopen an ended meeting (host-only)
  router.post(
    '/:roomId/reopen',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.reopenMeeting(roomId, req.authUser!.uid);
        res.status(200).json({ message: 'Reunión reabierta.', room });
      } catch (err) {
        next(err);
      }
    }
  );

  // Extend meeting end time (default +30 minutes — host-only)
  router.post(
    '/:roomId/extend',
    requireAuth,
    validateParams(roomIdParamSchema),
    validateBody(extendRoomSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const minutes = Number(req.body.minutes ?? 30);
        const room = await store.extendMeeting(roomId, req.authUser!.uid, minutes);
        res.status(200).json({
          message: `Reunión extendida ${minutes} minutos más.`,
          room,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-08: Join room by ID (strictly enforces whitelist!)
  router.post(
    '/:roomId/join',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const profile = await store.getUserProfile(req.authUser!.uid);
        if (!profile || profile.deletedAt) {
          throw new ApiError(
            403,
            'Completa tu perfil activo antes de unirte a una sala.',
            'PROFILE_INCOMPLETE'
          );
        }
        const roomId = String(req.params.roomId);
        const room = await store.joinRoom(roomId, profile);
        res.status(200).json({ room });
      } catch (err) {
        next(err);
      }
    }
  );

  // Create a #subchannel / branch inside a room
  router.post(
    '/:roomId/subchannels',
    requireAuth,
    validateParams(roomIdParamSchema),
    validateBody(createSubchannelSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.addSubchannel(roomId, req.authUser!.uid, req.body.name);
        res.status(201).json({ room });
      } catch (err) {
        next(err);
      }
    }
  );

  // Soft delete #subchannel (30-day recovery window)
  router.delete(
    '/:roomId/subchannels/:subchannelId',
    requireAuth,
    validateParams(subchannelParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const subchannelId = String(req.params.subchannelId);
        const room = await store.softDeleteSubchannel(roomId, req.authUser!.uid, subchannelId);
        res.status(200).json({
          message: `Subcanal #${subchannelId} movido a la papelera por ${SOFT_DELETE_RETENTION_DAYS} días.`,
          room,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // Restore soft-deleted #subchannel within 30 days
  router.post(
    '/:roomId/subchannels/:subchannelId/restore',
    requireAuth,
    validateParams(subchannelParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const subchannelId = String(req.params.subchannelId);
        const room = await store.restoreSubchannel(roomId, req.authUser!.uid, subchannelId);
        res.status(200).json({
          message: `Subcanal #${subchannelId} restaurado correctamente.`,
          room,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // US-11: Retrieve persisted chat history (participants only)
  router.get(
    '/:roomId/messages',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.getRoomById(roomId);
        if (!room || room.deletedAt) {
          throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
        }
        if (!room.participants.includes(req.authUser!.uid)) {
          throw new ApiError(
            403,
            'Debes unirte a la sala antes de consultar su historial de chat.',
            'FORBIDDEN_NOT_PARTICIPANT'
          );
        }
        const limit = Number(req.query.limit) || 50;
        const subchannel =
          typeof req.query.subchannel === 'string' && req.query.subchannel.trim()
            ? req.query.subchannel.trim().toLowerCase()
            : undefined;
        const messages = await store.getRoomMessages(roomId, limit, subchannel);
        res.status(200).json({ messages });
      } catch (err) {
        next(err);
      }
    }
  );

  // Sprint 4 (TS-03 / US-09 / US-12 / US-13): Authorized room RTC session metadata (participants only)
  router.get(
    '/:roomId/rtc-session',
    requireAuth,
    validateParams(roomIdParamSchema),
    async (req, res, next) => {
      try {
        const roomId = String(req.params.roomId);
        const room = await store.getRoomById(roomId);
        if (!room || room.deletedAt) {
          throw new ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
        }
        if (!room.participants.includes(req.authUser!.uid)) {
          throw new ApiError(
            403,
            'Debes pertenecer a la sala para iniciar la sesión WebRTC de audio y video.',
            'FORBIDDEN_NOT_PARTICIPANT'
          );
        }
        res.status(200).json({
          roomId: room.id,
          roomName: room.name,
          hostUid: room.hostUid,
          meetingStatus: room.meetingStatus,
          maxParticipants: room.maxParticipants,
          memberCount: room.participants.length,
          iceServers: DEFAULT_WEBRTC_STUN_SERVERS,
          mediaControls: {
            micToggleEvent: 'media:toggle',
            camToggleEvent: 'media:toggle',
            stateSyncEvent: 'media:state-updated',
            webrtcSignalEvent: 'webrtc:signal',
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
