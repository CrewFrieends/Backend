"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRoomRouter = createRoomRouter;
const express_1 = require("express");
const validate_middleware_1 = require("../middleware/validate.middleware");
const room_schemas_1 = require("../schemas/room.schemas");
const firestore_store_1 = require("../services/firestore.store");
function createRoomRouter(store, requireAuth) {
    const router = (0, express_1.Router)();
    // US-06: List rooms where the authenticated user is host or participant
    router.get('/', requireAuth, async (req, res, next) => {
        try {
            const rooms = await store.listUserRooms(req.authUser.uid);
            res.status(200).json({ rooms });
        }
        catch (err) {
            next(err);
        }
    });
    // US-06: Create a private study room
    router.post('/', requireAuth, (0, validate_middleware_1.validateBody)(room_schemas_1.createRoomSchema), async (req, res, next) => {
        try {
            const profile = await store.getUserProfile(req.authUser.uid);
            if (!profile) {
                throw new firestore_store_1.ApiError(403, 'Completa tu perfil y nombre de usuario antes de crear una sala.', 'PROFILE_INCOMPLETE');
            }
            const room = await store.createRoom(profile, req.body);
            res.status(201).json({ room });
        }
        catch (err) {
            next(err);
        }
    });
    // Get room details (requires participant or public room)
    router.get('/:roomId', requireAuth, (0, validate_middleware_1.validateParams)(room_schemas_1.roomIdParamSchema), async (req, res, next) => {
        try {
            const roomId = String(req.params.roomId);
            const room = await store.getRoomById(roomId);
            if (!room) {
                throw new firestore_store_1.ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
            }
            res.status(200).json({ room });
        }
        catch (err) {
            next(err);
        }
    });
    // US-07: Edit room (strictly host-only)
    router.patch('/:roomId', requireAuth, (0, validate_middleware_1.validateParams)(room_schemas_1.roomIdParamSchema), (0, validate_middleware_1.validateBody)(room_schemas_1.updateRoomSchema), async (req, res, next) => {
        try {
            const roomId = String(req.params.roomId);
            const room = await store.updateRoom(roomId, req.authUser.uid, req.body);
            res.status(200).json({ room });
        }
        catch (err) {
            next(err);
        }
    });
    // US-07: Delete room (strictly host-only)
    router.delete('/:roomId', requireAuth, (0, validate_middleware_1.validateParams)(room_schemas_1.roomIdParamSchema), async (req, res, next) => {
        try {
            const roomId = String(req.params.roomId);
            await store.deleteRoom(roomId, req.authUser.uid);
            res.status(200).json({ message: 'Sala eliminada correctamente.' });
        }
        catch (err) {
            next(err);
        }
    });
    // US-08: Join a study room by ID
    router.post('/:roomId/join', requireAuth, (0, validate_middleware_1.validateParams)(room_schemas_1.roomIdParamSchema), async (req, res, next) => {
        try {
            const roomId = String(req.params.roomId);
            const room = await store.joinRoom(roomId, req.authUser.uid);
            res.status(200).json({ room });
        }
        catch (err) {
            next(err);
        }
    });
    // US-11: Retrieve persisted chat history from Firestore (strictly room participants only!)
    router.get('/:roomId/messages', requireAuth, (0, validate_middleware_1.validateParams)(room_schemas_1.roomIdParamSchema), async (req, res, next) => {
        try {
            const roomId = String(req.params.roomId);
            const room = await store.getRoomById(roomId);
            if (!room) {
                throw new firestore_store_1.ApiError(404, 'La sala solicitada no existe.', 'ROOM_NOT_FOUND');
            }
            if (!room.participants.includes(req.authUser.uid)) {
                throw new firestore_store_1.ApiError(403, 'Debes unirte a la sala antes de consultar su historial de chat.', 'FORBIDDEN_NOT_PARTICIPANT');
            }
            const limit = Number(req.query.limit) || 50;
            const messages = await store.getRoomMessages(roomId, limit);
            res.status(200).json({ messages });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
//# sourceMappingURL=room.routes.js.map